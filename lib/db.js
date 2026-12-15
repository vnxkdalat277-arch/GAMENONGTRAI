import { createClient } from '@libsql/client';
import crypto from 'crypto';
import { listStructureInstances } from './game';

const hasTurso = !!(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
let client = null;
if (hasTurso) client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });

// Local test fallback (single process). Production should set Turso env vars.
const mem = globalThis.__rwfMem || (globalThis.__rwfMem = { users: new Map(), states: new Map(), market: [] });
let schemaReady = null;

async function ensureSchema() {
  if (!client) return;
  if (!schemaReady) schemaReady = (async () => {
    await client.batch([
      `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, username TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS game_states (user_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, center_lat REAL, center_lng REAL, updated_at INTEGER NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS market_listings (id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, seller_name TEXT NOT NULL, item_id TEXT NOT NULL, quantity INTEGER NOT NULL, price INTEGER NOT NULL, seller_lat REAL, seller_lng REAL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS idx_states_center ON game_states(center_lat, center_lng)`,
    ], 'write');
  })();
  await schemaReady;
}

export const usingTurso = hasTurso;
export const nowSec = () => Math.floor(Date.now() / 1000);
export const uid = () => crypto.randomUUID();

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(hash, 'hex');
  if (test.length !== target.length) return false;
  return crypto.timingSafeEqual(test, target);
}
const secret = () => process.env.AUTH_SECRET || 'dev-only-change-me';
export function makeSession(userId) {
  const payload = Buffer.from(JSON.stringify({ u: userId, exp: nowSec() + 60 * 60 * 24 * 30 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
export function readSession(req) {
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)rwf_session=([^;]+)/);
  if (!m) return null;
  let decoded;
  try { decoded = decodeURIComponent(m[1]); } catch { return null; }
  const [payload, sig] = decoded.split('.');
  if (!payload || !sig) return null;
  const expect = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > nowSec() ? data.u : null;
  } catch { return null; }
}
export const sessionCookie = (value, maxAge = 60 * 60 * 24 * 30) =>
  `rwf_session=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;

export async function createUser(email, username, password) {
  await ensureSchema();
  const user = { id: uid(), email, username, password_hash: hashPassword(password), created_at: nowSec() };
  if (client) {
    await client.execute({ sql: 'INSERT INTO users (id,email,username,password_hash,created_at) VALUES (?,?,?,?,?)', args: [user.id, email, username, user.password_hash, user.created_at] });
  } else {
    if ([...mem.users.values()].some(u => u.email === email)) throw new Error('EMAIL_EXISTS');
    mem.users.set(user.id, user);
  }
  return user;
}
export async function getUserByEmail(email) {
  await ensureSchema();
  if (client) {
    const r = await client.execute({ sql: 'SELECT * FROM users WHERE email=?', args: [email] });
    return r.rows[0] || null;
  }
  return [...mem.users.values()].find(u => u.email === email) || null;
}
export async function getUserById(id) {
  await ensureSchema();
  if (client) {
    const r = await client.execute({ sql: 'SELECT id,email,username FROM users WHERE id=?', args: [id] });
    return r.rows[0] || null;
  }
  const u = mem.users.get(id);
  return u ? { id: u.id, email: u.email, username: u.username } : null;
}
export async function loadState(userId) {
  await ensureSchema();
  if (client) {
    const r = await client.execute({ sql: 'SELECT state_json FROM game_states WHERE user_id=?', args: [userId] });
    return r.rows[0] ? JSON.parse(r.rows[0].state_json) : null;
  }
  return mem.states.get(userId) || null;
}
export async function saveState(userId, state) {
  await ensureSchema();
  const lat = state.farm?.center?.lat ?? null, lng = state.farm?.center?.lng ?? null;
  if (client) {
    await client.execute({
      sql: `INSERT INTO game_states (user_id,state_json,center_lat,center_lng,updated_at) VALUES (?,?,?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET state_json=excluded.state_json, center_lat=excluded.center_lat, center_lng=excluded.center_lng, updated_at=excluded.updated_at`,
      args: [userId, JSON.stringify(state), lat, lng, nowSec()],
    });
  } else mem.states.set(userId, state);
}

// Tối ưu 1 câu SQL LEFT JOIN thay vì N+1 query.
export async function listNeighbors(userId, lat, lng, radiusKm = 20) {
  await ensureSchema();
  let rows;
  if (client) {
    const r = await client.execute({
      sql: `SELECT g.user_id, g.state_json, g.center_lat, g.center_lng, u.username
            FROM game_states g LEFT JOIN users u ON u.id = g.user_id
            WHERE g.user_id <> ? AND g.center_lat IS NOT NULL LIMIT 200`,
      args: [userId],
    });
    rows = r.rows;
  } else {
    rows = [...mem.states.entries()]
      .filter(([id, s]) => id !== userId && s.farm?.center)
      .map(([id, s]) => ({
        user_id: id,
        state_json: JSON.stringify(s),
        center_lat: s.farm.center.lat,
        center_lng: s.farm.center.lng,
        username: mem.users.get(id)?.username || 'Nông dân',
      }));
  }
  const dist = (a, b, c, d) => {
    const R = 6371, p = Math.PI / 180;
    const h = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  const out = [];
  for (const row of rows) {
    const d = lat == null ? null : dist(lat, lng, Number(row.center_lat), Number(row.center_lng));
    if (d != null && d > radiusKm) continue;
    const s = JSON.parse(row.state_json);
    out.push({
      userId: row.user_id,
      username: row.username || 'Nông dân',
      level: s.profile?.level || 1,
      distanceKm: d == null ? null : Math.round(d * 10) / 10,
      center: s.farm?.center,
      plots: s.plots || {},
    });
  }
  return out.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999)).slice(0, 30);
}

// Bản đồ tổng: mọi người chơi đã khoanh vườn, ghim tại vị trí thật (1 câu JOIN).
export async function listPlayers() {
  await ensureSchema();
  let rows;
  if (client) {
    const r = await client.execute(
      `SELECT g.user_id, g.state_json, g.center_lat, g.center_lng, g.updated_at, u.username
       FROM game_states g LEFT JOIN users u ON u.id = g.user_id
       WHERE g.center_lat IS NOT NULL ORDER BY g.updated_at DESC LIMIT 300`
    );
    rows = r.rows;
  } else {
    rows = [...mem.states.entries()]
      .filter(([, s]) => s.farm?.center)
      .map(([id, s]) => ({
        user_id: id,
        state_json: JSON.stringify(s),
        center_lat: s.farm.center.lat,
        center_lng: s.farm.center.lng,
        updated_at: nowSec(),
        username: mem.users.get(id)?.username || 'Nông dân',
      }));
  }
  const out = [];
  for (const row of rows) {
    const s = JSON.parse(row.state_json);
    const totalAnimals = Object.values(s.animals || {}).reduce((a, b) => a + (b || 0), 0);
    out.push({
      userId: row.user_id,
      username: row.username || 'Nông dân',
      level: s.profile?.level || 1,
      center: { lat: Number(row.center_lat), lng: Number(row.center_lng) },
      polygon: (s.farm?.polygon || []).slice(0, 100),
      areaM2: s.farm?.areaM2 || 0,
      cells: s.farm?.cells?.length || 0,
      unlocked: s.farm?.unlocked || 0,
      planted: Object.keys(s.plots || {}).length,
      structures: listStructureInstances(s).length,
      animals: s.animals || {},
      totalAnimals,
      updatedAt: Number(row.updated_at) || null,
    });
  }
  return out;
}

// Xem vườn người chơi khác (chỉ phần công khai: vườn, cây, công trình, vật nuôi, nông dân, thú cưng).
export async function getPublicFarm(userId) {
  const s = await loadState(userId);
  if (!s?.farm) return null;
  const u = await getUserById(userId);
  return {
    userId,
    username: u?.username || 'Nông dân',
    level: s.profile?.level || 1,
    farm: s.farm,
    plots: s.plots || {},
    structures: s.structures || {},
    structureGroups: s.structureGroups || {},
    buildings: s.buildings || {},
    animals: s.animals || {},
    farmers: (s.farmers || []).map(f => ({ name: f.name, role: f.role, skill: f.skill })),
    pet: s.pet || '',
    upgrades: s.upgrades || {},
  };
}

export async function waterNeighbor(targetId) {
  const s = await loadState(targetId);
  if (!s) return false;
  const now = nowSec();
  for (const p of Object.values(s.plots || {})) {
    if (!p.boostUntil || p.boostUntil <= now) p.boostFrom = now;
    delete p.speedFactor;
    p.boostUntil = Math.max(p.boostUntil || 0, now + 240);
  }
  delete s.weather;
  await saveState(targetId, s);
  return true;
}

export async function listMarket() {
  await ensureSchema();
  if (client) {
    const r = await client.execute("SELECT * FROM market_listings WHERE status='open' ORDER BY created_at DESC LIMIT 100");
    return r.rows;
  }
  return mem.market.filter(x => x.status === 'open');
}
export async function getOpenListing(id) {
  await ensureSchema();
  if (client) {
    const r = await client.execute({ sql: "SELECT * FROM market_listings WHERE id=? AND status='open'", args: [id] });
    return r.rows[0] || null;
  }
  return mem.market.find(x => x.id === id && x.status === 'open') || null;
}
export async function addListing(listing) {
  await ensureSchema();
  if (client) await client.execute({ sql: 'INSERT INTO market_listings (id,seller_id,seller_name,item_id,quantity,price,seller_lat,seller_lng,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', args: [listing.id, listing.seller_id, listing.seller_name, listing.item_id, listing.quantity, listing.price, listing.seller_lat, listing.seller_lng, 'open', listing.created_at] });
  else mem.market.unshift({ ...listing, status: 'open' });
}
export async function buyListing(id, buyerId) {
  await ensureSchema();
  let listing;
  if (client) {
    const r = await client.execute({ sql: "SELECT * FROM market_listings WHERE id=? AND status='open'", args: [id] });
    listing = r.rows[0];
    if (!listing) return null;
    const upd = await client.execute({ sql: "UPDATE market_listings SET status='sold' WHERE id=? AND status='open'", args: [id] });
    if (!upd.rowsAffected) return null;
  } else {
    listing = mem.market.find(x => x.id === id && x.status === 'open');
    if (!listing) return null;
    listing.status = 'sold';
  }
  if (listing.seller_id !== buyerId) {
    const sellerState = await loadState(listing.seller_id);
    if (sellerState) {
      sellerState.profile.coins += Number(listing.price) * Number(listing.quantity);
      await saveState(listing.seller_id, sellerState);
    }
  }
  return listing;
}
