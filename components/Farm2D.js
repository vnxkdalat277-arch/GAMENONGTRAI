'use client';
import { useEffect, useMemo, useRef } from 'react';
import { CROPS, STRUCTURES, ANIMALS, progress, gameClock, getStructureFootprint, getFarmModifiers } from '../lib/game';

// Nông trại pixel-art dễ thương trên mảnh vườn thật.
// Toàn bộ sprite, cây trồng, công trình và chuồng vật nuôi KHÔNG MÁI NHÀ (open-air pens)
// đều được vẽ nguyên bản bằng mã (pixel art pastel ấm áp + viền nâu đậm, cache offscreen mượt 60 FPS).
const ISO_X = 0.8660254;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

const PAL = {
  grassA: '#96d67c', grassB: '#87ca6f', grassLock: '#68a660', grassLockB: '#5c9955',
  soil: '#b77f4e', soilDark: '#8b5932', soilLite: '#cf9562',
  leaf: '#4ea854', leafLite: '#84d476', leafDark: '#34783c',
  trunk: '#8c5a34', trunkDark: '#694022',
  cream: '#fff5dc', outline: '#4a3521',
  wood: '#c88c55', woodDark: '#8c5a34', woodLite: '#e3b27e',
  whiteWood: '#fff6e3', whiteWoodD: '#dfd0b4',
};

// Bộ sprite pixel-art nguyên bản sắc nét (có viền nâu ấm 'o' để nhìn thật dễ thương).
const SPRITES = {
  tree: {
    pal: { o: '#3a4a2a', g: '#54b358', G: '#72cf6e', l: '#aef09f', d: '#3b8c42', r: '#ff6b6b', y: '#ffd24d', t: '#8c5a34', T: '#694022' },
    map: [
      '.....oooooo.....',
      '...ooGGGGGGoo...',
      '..oGllGGGGGGGo..',
      '.oGllGGGGGGrGGo.',
      '.oGGGGGGGGGGGGgo',
      'oGGGGddGGGGGGggo',
      'oGGrGGGGGGyGGGgo',
      'oGGGGGGddGGGGGgo',
      '.oGGrGGGGGGGGgo.',
      '..ooGGGGGGGGoo..',
      '....oooggooo....',
      '......oTto......',
      '......oTto......',
      '......oTto......',
      '.....ooTToo.....',
      '....oottttoo....',
    ],
  },
  pine: {
    pal: { o: '#254734', g: '#2f8252', G: '#42a367', l: '#73cf93', t: '#7a4a2a', T: '#5c351e' },
    map: [
      '.......oo.......',
      '......oGGo......',
      '.....oGllGo.....',
      '....ooGGGGoo....',
      '...oGllGGGGgo...',
      '..ooGGGGGGGGoo..',
      '.oGllGGGGGGGGgo.',
      'ooGGGGGGGGGGGGoo',
      '......oTto......',
      '......oTto......',
      '.....ooTToo.....',
    ],
  },
  bush: {
    pal: { o: '#345e37', g: '#56b359', G: '#7ed978', l: '#b7f2b0', f: '#ffb3d1', y: '#ffe169' },
    map: [
      '...ooo..ooo...',
      '..oGGgoGllGo..',
      '.oGllGfGGGGGo.',
      '.oGGGGGGyGGgo.',
      '..ooGGGGGGoo..',
      '....oooooo....',
    ],
  },
  ga: {
    pal: { o: '#4a3521', w: '#ffffff', W: '#f3e5cc', r: '#ff5252', y: '#ffb338', e: '#2b2219', p: '#ffb8c9' },
    map: [
      '....rr......',
      '...oWwo.....',
      '..oWwweoy...',
      '..oWwpwo....',
      '.oWWwwwwwo..',
      'oWWWWwwwwwo.',
      'oWWWWwwwww..',
      '.oWWWWWWwo..',
      '..ooWWwoo...',
      '...y..y.....',
    ],
  },
  vit: {
    pal: { o: '#4a3521', y: '#ffe066', Y: '#f2c138', l: '#fff3a8', b: '#ff8c38', e: '#2b2219', p: '#ff9eb5' },
    map: [
      '....oooo....',
      '...oYllYo...',
      '..oYyeYobb..',
      '..oYypYo....',
      '.oYYyyyyyo..',
      'oYYYyllyyyo.',
      'oYYYYyyyyyo.',
      '.oYYYYYYyo..',
      '..ooYYyoo...',
      '...b..b.....',
    ],
  },
  bo: {
    pal: { o: '#4a3521', w: '#fffaf0', W: '#ebd9be', b: '#5e4633', p: '#ffafc5', e: '#2b2219', h: '#e6d3a7' },
    map: [
      '..ho........oh..',
      '..oohoooooooho..',
      '.oWwwwbbwwwwWWo.',
      'oWwewwbbwwwwwWWo',
      'opwwwwwwwwbbwWWo',
      'oppwwwbbwwwwwwWo',
      '.oWWWWwwwwwwwWo.',
      '..oWWWWWWWWWWo..',
      '..oWwo....oWwo..',
      '..oWwo....oWwo..',
      '..obbo....obbo..',
    ],
  },
  cuu: {
    pal: { o: '#4a3521', w: '#ffffff', W: '#e9e4db', f: '#5a463a', e: '#2b2219', p: '#ffb7c9' },
    map: [
      '....oooooooo....',
      '..ooWwwwwwwWoo..',
      '.oWwwwwwwwwwwWo.',
      'offoWwwwwwwwwWWo',
      'ofeoWwwwwwwwwWWo',
      'ofpoWwwwwwwwwWWo',
      '.ooWWwwwwwwwwWo.',
      '..oWWWWWWWWWWo..',
      '...offo..offo...',
      '...offo..offo...',
    ],
  },
  de: {
    pal: { o: '#4a3521', c: '#f7efe1', C: '#dfd0b8', h: '#9e8264', e: '#2b2219', b: '#c4b196' },
    map: [
      '..hh............',
      '..oohooo........',
      '.oCccceoo.......',
      'oCcccccbooooooo.',
      '.oobcCccccccCCo.',
      '...oCccccccCCCoo',
      '...oCCCCCCCCCoo.',
      '....oCco..oCco..',
      '....oCco..oCco..',
      '....ohho..ohho..',
    ],
  },
  heo: {
    pal: { o: '#4a3521', p: '#ffb5c8', P: '#f28fa9', l: '#ffd6e1', n: '#ff7b9c', e: '#2b2219' },
    map: [
      '..oo........oo..',
      '.oPpooooooooPpo.',
      '.oPplpppppppPPo.',
      'oPpepppppppppPPo',
      'onnppppppppppPPo',
      'onnPppppppppPPPo',
      '.oPPPppppppPPPo.',
      '..ooPPPPPPPPoo..',
      '...oPpo..oPpo...',
      '...oooo..oooo...',
    ],
  },
  cho: {
    pal: { o: '#4a3521', y: '#f5b85b', Y: '#d99136', l: '#ffe09e', r: '#e5534b', e: '#2b2219' },
    map: [
      '.oo..........o..',
      'oYyo..oooo..oYo.',
      'oYyeooyyyyo.oYo.',
      '.oYllryyyyyyoYo.',
      '..oYyyyyyyyyyo..',
      '..oYYyyyyyyYYo..',
      '...oYyo..oYyo...',
      '...oooo..oooo...',
    ],
  },
  meo: {
    pal: { o: '#4a3521', c: '#ffad60', C: '#db7f32', l: '#ffe2b8', p: '#ff9eb5', e: '#2b2219' },
    map: [
      '.o..o.......oo..',
      'oCooCo.....oCo..',
      'oCceCo.....oCo..',
      'oClpCoooooooCo..',
      '.oCccCccCcccCo..',
      '..oCCcccccCCo...',
      '...oCo...oCo....',
      '...ooo...ooo....',
    ],
  },
  chim: {
    pal: { o: '#4a3521', g: '#38c982', G: '#249960', y: '#ffd24d', r: '#ff5e5b', e: '#2b2219' },
    map: [
      '...oooo...',
      '..oGggGo..',
      '.oGgeggy..',
      '.oGggggGo.',
      'oRGGggGGo.',
      '.ooGGGGoo.',
      '...y..y...',
    ],
  },
};

// Cache sprite offscreen 1:1 pixel giúp render siêu nét & nhẹ CPU.
function buildSpriteCache() {
  const cache = new Map();
  if (typeof document === 'undefined') return cache;
  for (const [key, spr] of Object.entries(SPRITES)) {
    const rows = spr.map;
    const h = rows.length;
    const w = Math.max(...rows.map(r => r.length));
    for (const flip of [false, true]) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      for (let y = 0; y < h; y++) {
        const row = rows[y];
        for (let x = 0; x < row.length; x++) {
          const col = spr.pal[row[x]];
          if (!col) continue;
          g.fillStyle = col;
          g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
        }
      }
      cache.set(`${key}:${flip ? 1 : 0}`, { canvas: c, w, h });
    }
  }
  return cache;
}

const ROLE_COLORS = {
  trong_trot: { shirt: '#52b768', hat: '#ffd94d', band: '#e2604d' },
  chan_nuoi:  { shirt: '#ff8a5c', hat: '#f2c94c', band: '#8c5a34' },
  ban_hang:   { shirt: '#f5b841', hat: '#fff3d6', band: '#2e7d32' },
  xay_dung:   { shirt: '#5b8fd9', hat: '#ffb347', band: '#c24a38' },
};

export default function Farm2D({
  farm, plots, structures, structureGroups, buildings, animals, farmers, pet, upgrades, soilHealth,
  now, selectedId, selectedCells = [], onCell, readOnly, ownerName, buildTool, moveFrom,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = {
    plots: plots || {},
    structures: structures || {},
    structureGroups: structureGroups || {},
    buildings: buildings || {},
    animals: animals || {},
    farmers: farmers || [{ name: 'Nông dân An', role: 'trong_trot' }],
    pet: pet || '',
    upgrades: upgrades || {},
    soilHealth: soilHealth ?? 85,
    now, selectedId, selectedCells, onCell, readOnly, farm, buildTool, moveFrom,
  };
  const camRef = useRef({ scale: 24, ox: 0, oy: 0, fitted: false });
  const fxRef = useRef([]);
  const actorsRef = useRef(null);
  const hoverRef = useRef(null);
  const spriteCacheRef = useRef(null);

  const layout = useMemo(() => {
    if (!farm?.cells?.length || !farm.center) return null;
    const mLat = 111320, mLng = 111320 * Math.cos(farm.center.lat * Math.PI / 180);
    const cells = farm.cells.map((c, i) => {
      const h = hash(c.id);
      const tufts = Array.from({ length: 4 }, (_, gi) => ({
        ox: (hash(c.id + 'gx' + gi) - 0.5) * 1.25,
        oy: (hash(c.id + 'gy' + gi) - 0.5) * 1.1,
        lite: gi % 2 === 0,
      }));
      return {
        ...c, i, h, tufts,
        x: (c.lng - farm.center.lng) * mLng,
        y: (c.lat - farm.center.lat) * mLat,
      };
    });
    const cellById = new Map(cells.map(c => [c.id, c]));
    const poly = (farm.polygon || []).map(p => ({ x: (p.lng - farm.center.lng) * mLng, y: (p.lat - farm.center.lat) * mLat }));
    const unlocked = cells.slice(0, Math.max(1, farm.unlocked || 64));
    const focus = {
      x: unlocked.reduce((a, c) => a + c.x, 0) / unlocked.length,
      y: unlocked.reduce((a, c) => a + c.y, 0) / unlocked.length,
    };
    const xs = cells.map(c => c.x), ys = cells.map(c => c.y);
    const span = Math.max(24, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const viewSpan = clamp(span * 0.6, 30, 56);
    return { cells, cellById, poly, focus, span, viewSpan, bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
  }, [farm?.cells?.length, farm?.center?.lat, farm?.center?.lng]); // eslint-disable-line

  useEffect(() => {
    if (!layout || !canvasRef.current || !wrapRef.current) return;
    if (!spriteCacheRef.current) spriteCacheRef.current = buildSpriteCache();
    const spriteCache = spriteCacheRef.current;

    const canvas = canvasRef.current, wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');
    const { cells, cellById, poly, focus, viewSpan, bounds } = layout;
    const cam = camRef.current;

    let seed = Math.abs(Math.round((farm.center.lat + farm.center.lng) * 10000)) || 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

    // Rừng thông + cây ăn quả + bụi hoa viền quanh ranh vườn thật (đặt ngoài phạm vi lưới đất).
    const decor = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + rnd() * 0.2;
      const r = Math.max(viewSpan * 0.58, (bounds.maxX - bounds.minX) * 0.56) + rnd() * 14;
      decor.push({ kind: rnd() < 0.45 ? 'pine' : 'tree', x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.9, s: 0.9 + rnd() * 0.65 });
    }
    for (let i = 0; i < 24; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.max(viewSpan * 0.54, (bounds.maxX - bounds.minX) * 0.53) + rnd() * 12;
      decor.push({ kind: rnd() < 0.72 ? 'bush' : 'rock', x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.9, s: 0.75 + rnd() * 0.75 });
    }
    const clouds = Array.from({ length: 7 }, () => ({ x: rnd(), y: 0.04 + rnd() * 0.14, s: 0.8 + rnd() * 1.1, v: 0.003 + rnd() * 0.006 }));
    const stars = Array.from({ length: 80 }, () => ({ x: rnd(), y: rnd() * 0.36, tw: rnd() * 9 }));
    const butterflies = Array.from({ length: 8 }, (_, i) => ({
      x: focus.x + (rnd() - 0.5) * 20, y: focus.y + (rnd() - 0.5) * 20,
      ph: rnd() * 10, col: ['#ffb7d5', '#ffe169', '#a5e8ff', '#fff3d6'][i % 4],
    }));

    const unlockedCells = () => cells.slice(0, Math.max(1, propsRef.current.farm?.unlocked || 64));
    const mkActor = (kind, x, y, speed) => ({ kind, x, y, tx: x, ty: y, wait: rnd() * 1.5, speed, phase: rnd() * 9, dir: 1, moving: false, penId: null });

    actorsRef.current = {
      farmers: Array.from({ length: 10 }, (_, i) => mkActor('farmer', focus.x + (i % 3 - 1) * 3, focus.y + Math.floor(i / 3) * 2, 2.0 + rnd() * 0.6)),
      pet: mkActor('pet', focus.x + 1.5, focus.y + 1.5, 2.5),
      animals: {
        ga:  Array.from({ length: 14 }, () => mkActor('ga',  focus.x, focus.y, 1.05 + rnd() * 0.45)),
        vit: Array.from({ length: 12 }, () => mkActor('vit', focus.x, focus.y, 0.95 + rnd() * 0.4)),
        bo:  Array.from({ length: 8 },  () => mkActor('bo',  focus.x, focus.y, 0.55 + rnd() * 0.25)),
        cuu: Array.from({ length: 8 },  () => mkActor('cuu', focus.x, focus.y, 0.65 + rnd() * 0.25)),
        de:  Array.from({ length: 8 },  () => mkActor('de',  focus.x, focus.y, 0.85 + rnd() * 0.3)),
        heo: Array.from({ length: 8 },  () => mkActor('heo', focus.x, focus.y, 0.72 + rnd() * 0.3)),
      },
    };

    // Gom các ô thành từng công trình đa ô hoàn chỉnh với tọa độ thế giới [xMin..xMax, yMin..yMax].
    const getInstances = (p) => {
      const structs = p.structures || {};
      const groups = p.structureGroups || {};
      const map = new Map();
      for (const [id, type] of Object.entries(structs)) {
        if (!STRUCTURES[type]) continue;
        const cell = cellById.get(id);
        if (!cell) continue;
        const gid = groups[id] || `s:${id}`;
        let inst = map.get(gid);
        if (!inst) {
          inst = { id: gid, type, cells: [], minX: cell.x, maxX: cell.x, minY: cell.y, maxY: cell.y, h: cell.h };
          map.set(gid, inst);
        }
        inst.cells.push(cell);
        if (cell.x < inst.minX) inst.minX = cell.x;
        if (cell.x > inst.maxX) inst.maxX = cell.x;
        if (cell.y < inst.minY) inst.minY = cell.y;
        if (cell.y > inst.maxY) inst.maxY = cell.y;
      }
      for (const inst of map.values()) {
        inst.cx = (inst.minX + inst.maxX) / 2;
        inst.cy = (inst.minY + inst.maxY) / 2;
        inst.spanX = (inst.maxX - inst.minX) + 2; // mét thực
        inst.spanY = (inst.maxY - inst.minY) + 2;
      }
      return [...map.values()];
    };

    const stepActor = (a, dt, pickTarget, boundsBox) => {
      a.phase += dt * (a.moving ? (a.kind === 'farmer' || a.kind === 'pet' ? 8.5 : 6.5) : 2.2);
      if (boundsBox) {
        // Nếu chuồng mới di chuyển hoặc vừa xây, đưa thú vào đúng trong chuồng ngay!
        if (a.x < boundsBox.minX || a.x > boundsBox.maxX || a.y < boundsBox.minY || a.y > boundsBox.maxY) {
          a.x = boundsBox.minX + Math.random() * (boundsBox.maxX - boundsBox.minX);
          a.y = boundsBox.minY + Math.random() * (boundsBox.maxY - boundsBox.minY);
          a.tx = a.x; a.ty = a.y; a.wait = 0.2;
        }
      }
      if (a.wait > 0) { a.wait -= dt; a.moving = false; return; }
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
      if (d < 0.2) { a.moving = false; a.wait = 0.9 + Math.random() * 2.4; pickTarget(a); return; }
      a.moving = true;
      const step = Math.min(d, a.speed * dt);
      a.x += dx / d * step; a.y += dy / d * step;
      const screenDx = dx + dy;
      if (Math.abs(screenDx) > 0.04) a.dir = screenDx > 0 ? 1 : -1;
    };

    let W = 800, H = 520;
    const iso = (x, y) => [(x + y) * ISO_X, (x - y) * 0.5];
    const toScreen = (x, y) => { const [ix, iy] = iso(x, y); return [cam.ox + ix * cam.scale, cam.oy + iy * cam.scale]; };
    const toWorld = (sx, sy) => {
      const u = (sx - cam.ox) / cam.scale / ISO_X;
      const v = (sy - cam.oy) / cam.scale / 0.5;
      return { x: (u + v) / 2, y: (u - v) / 2 };
    };

    function fitView() {
      const pts = unlockedCells().map(c => iso(c.x, c.y));
      pts.push(iso(focus.x - 8, focus.y + 8), iso(focus.x + 8, focus.y - 8), iso(focus.x - 8, focus.y - 8), iso(focus.x + 8, focus.y + 8));
      const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
      const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
      cam.scale = clamp(Math.min(W / Math.max(10, maxX - minX), H / Math.max(10, (maxY - minY) + 8)) * 0.98, 6, 46);
      cam.ox = W / 2 - (minX + maxX) / 2 * cam.scale;
      cam.oy = H / 2 - (minY + maxY) / 2 * cam.scale + cam.scale * 1.6;
      cam.fitted = true;
    }

    const resize = () => {
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      W = wrap.clientWidth || 800; H = wrap.clientHeight || 520;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      if (!cam.fitted) fitView();
    };
    camRef.current.fit = () => { cam.fitted = false; resize(); };
    camRef.current.zoomBy = f => {
      const w0 = toWorld(W / 2, H / 2);
      cam.scale = clamp(cam.scale * f, 5, 64);
      const [ix, iy] = iso(w0.x, w0.y);
      cam.ox = W / 2 - ix * cam.scale; cam.oy = H / 2 - iy * cam.scale;
    };

    // ---- Tương tác chuột & cảm ứng ----
    const pointers = new Map();
    let downAt = null, pinchDist = 0;
    const pickCell = (sx, sy) => {
      const w = toWorld(sx, sy);
      let best = null, bestD = 2.6;
      for (const c of cells) {
        const d = Math.hypot(c.x - w.x, c.y - w.y);
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    };
    const spawnFx = (cell) => {
      const p = propsRef.current;
      const plot = p.plots?.[cell.id];
      const mods = getFarmModifiers(p);
      const ready = plot && progress(plot, p.now, mods.growthSpeed) >= 1;
      const colors = p.buildTool ? ['#ffd94d', '#ffb7d5', '#a5e89b', '#fff3d6']
        : ready ? ['#ffd94d', '#ffb300', '#fff3b0', '#7bc96f']
        : plot ? ['#7ec8e3', '#bfe9ff', '#ffffff'] : ['#c98f5c', '#7bc96f', '#dff0c8'];
      for (let i = 0; i < (ready || p.buildTool ? 18 : 10); i++) {
        fxRef.current.push({
          x: cell.x + (Math.random() - 0.5) * 1.4, y: cell.y + (Math.random() - 0.5) * 1.4,
          vx: (Math.random() - 0.5) * 2.0, vy: 1.5 + Math.random() * 2.0, life: 0, max: 0.85 + Math.random() * 0.4,
          color: colors[i % colors.length], coin: ready && i % 3 === 0,
        });
      }
      if (ready && plot) fxRef.current.push({ text: `+${CROPS[plot.crop]?.sell || 0} xu`, x: cell.x, y: cell.y, vy: 2.4, life: 0, max: 1.2, color: '#ffdf5e' });
      if (p.buildTool && p.buildTool !== 'demolish' && p.buildTool !== 'move' && STRUCTURES[p.buildTool]) {
        fxRef.current.push({ text: STRUCTURES[p.buildTool].icon + ' ' + STRUCTURES[p.buildTool].name, x: cell.x, y: cell.y, vy: 2.2, life: 0, max: 1.1, color: '#fff5dc' });
      }
    };
    const onDown = e => {
      canvas.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); downAt = null; }
    };
    const onMove = e => {
      const prev = pointers.get(e.pointerId);
      if (prev) {
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) {
          if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 12) downAt.moved = true;
          if (downAt?.moved) { cam.ox += dx; cam.oy += dy; }
        } else if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0) camRef.current.zoomBy(d / pinchDist);
          pinchDist = d;
          cam.ox += dx / 2; cam.oy += dy / 2;
        }
      } else if (!propsRef.current.readOnly) {
        const rect = canvas.getBoundingClientRect();
        hoverRef.current = pickCell(e.clientX - rect.left, e.clientY - rect.top);
        canvas.style.cursor = hoverRef.current ? 'pointer' : 'grab';
      }
    };
    const onUp = e => {
      pointers.delete(e.pointerId);
      if (downAt && !downAt.moved && Date.now() - downAt.t < 1200 && !propsRef.current.readOnly) {
        const rect = canvas.getBoundingClientRect();
        const cell = pickCell(e.clientX - rect.left, e.clientY - rect.top);
        if (cell) { spawnFx(cell); propsRef.current.onCell?.(cell, cell.i); }
      }
      if (!pointers.size) downAt = null;
    };
    const onWheel = e => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const w0 = toWorld(sx, sy);
      cam.scale = clamp(cam.scale * Math.exp(-e.deltaY * 0.0012), 5, 64);
      const [ix, iy] = iso(w0.x, w0.y);
      cam.ox = sx - ix * cam.scale; cam.oy = sy - iy * cam.scale;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    resize();
    const ro = new ResizeObserver(resize); ro.observe(wrap);

    // ---- Hàm vẽ pixel cơ bản ----
    const R = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))); };
    const polyShape = (pts, fill, stroke, lw = 2) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };
    const diamondPath = (cx, cy, hw, hh) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
      ctx.closePath();
    };
    const diamond = (cx, cy, hw, hh, fill, stroke, lw) => {
      diamondPath(cx, cy, hw, hh);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
    };
    const drawCachedSprite = (key, cx, baseY, px, flip = false) => {
      const item = spriteCache.get(`${key}:${flip ? 1 : 0}`);
      if (!item) return;
      ctx.imageSmoothingEnabled = false;
      const dw = Math.round(item.w * px), dh = Math.round(item.h * px);
      ctx.drawImage(item.canvas, Math.round(cx - dw / 2), Math.round(baseY - dh), dw, dh);
    };
    const shadow = (cx, cy, w) => {
      ctx.fillStyle = 'rgba(42,68,32,.24)';
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(2, w), Math.max(1.5, w * 0.34), 0, 0, Math.PI * 2); ctx.fill();
    };

    // Vẽ một đoạn hàng rào gỗ đẳng cự giữa 2 điểm màn hình [x1,y1] -> [x2,y2] (có thể chừa cổng ở giữa).
    const drawFenceEdge = (p1, p2, s, opts = {}) => {
      const { postCol = PAL.woodDark, railCol = PAL.wood, railHi = PAL.woodLite, h = 0.72, gate = false, posts = 4 } = opts;
      const px = Math.max(1.8, s / 9);
      const fh = h * s;
      const drawRail = (tA, tB, lift, col) => {
        const ax = p1[0] + (p2[0] - p1[0]) * tA, ay = p1[1] + (p2[1] - p1[1]) * tA - lift;
        const bx = p1[0] + (p2[0] - p1[0]) * tB, by = p1[1] + (p2[1] - p1[1]) * tB - lift;
        ctx.strokeStyle = PAL.outline; ctx.lineWidth = Math.max(2.6, px * 1.45);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.6, px * 0.9);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      };
      if (gate) {
        drawRail(0, 0.34, fh * 0.72, railHi);
        drawRail(0, 0.34, fh * 0.36, railCol);
        drawRail(0.66, 1, fh * 0.72, railHi);
        drawRail(0.66, 1, fh * 0.36, railCol);
        // Cánh cổng nhỏ mở hé dễ thương
        const gx = p1[0] + (p2[0] - p1[0]) * 0.34, gy = p1[1] + (p2[1] - p1[1]) * 0.34;
        const gx2 = p1[0] + (p2[0] - p1[0]) * 0.64, gy2 = p1[1] + (p2[1] - p1[1]) * 0.64 + fh * 0.16;
        ctx.strokeStyle = PAL.outline; ctx.lineWidth = Math.max(2.5, px * 1.3);
        ctx.beginPath(); ctx.moveTo(gx, gy - fh * 0.68); ctx.lineTo(gx2, gy2 - fh * 0.68); ctx.stroke();
        ctx.strokeStyle = '#ffd97d'; ctx.lineWidth = Math.max(1.5, px * 0.8);
        ctx.beginPath(); ctx.moveTo(gx, gy - fh * 0.68); ctx.lineTo(gx2, gy2 - fh * 0.68); ctx.stroke();
      } else {
        drawRail(0, 1, fh * 0.74, railHi);
        drawRail(0, 1, fh * 0.36, railCol);
      }
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        if (gate && t > 0.36 && t < 0.64) continue;
        const x = p1[0] + (p2[0] - p1[0]) * t;
        const y = p1[1] + (p2[1] - p1[1]) * t;
        R(x - px * 0.72, y - fh - px * 0.4, px * 1.44, fh + px * 0.6, PAL.outline);
        R(x - px * 0.48, y - fh - px * 0.15, px * 0.96, fh + px * 0.1, postCol);
        R(x - px * 0.48, y - fh - px * 0.15, px * 0.96, px * 0.45, railHi);
      }
    };

    // ---- Vẽ chuồng vật nuôi KHÔNG MÁI NHÀ (Open-air Pen) theo 2 lớp: nền+rào sau & rào trước ----
    function getPenCorners(inst) {
      const pTop   = toScreen(inst.minX - 1, inst.maxY + 1);
      const pRight = toScreen(inst.maxX + 1, inst.maxY + 1);
      const pBot   = toScreen(inst.maxX + 1, inst.minY - 1);
      const pLeft  = toScreen(inst.minX - 1, inst.minY - 1);
      return { pTop, pRight, pBot, pLeft };
    }

    function drawOpenPenBack(inst, s, t, fishCount = 0) {
      const { pTop, pRight, pBot, pLeft } = getPenCorners(inst);
      const [cx, cy] = toScreen(inst.cx, inst.cy);
      const px = Math.max(1.8, s / 9);
      const kind = inst.type;

      if (kind === 'pond') {
        // Ao cá sen 2×2: bờ cỏ đá + nước xanh trong + gợn sóng + lá/hoa sen + cầu gỗ + cá bơi!
        polyShape([pTop, pRight, pBot, pLeft], '#74b868', '#4f8c47', 2);
        const inset = (p, f) => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f];
        const wPts = [inset(pTop, 0.88), inset(pRight, 0.88), inset(pBot, 0.88), inset(pLeft, 0.88)];
        polyShape(wPts, '#56b7d9', '#3b8fb3', 2);
        polyShape([inset(pTop, 0.72), inset(pRight, 0.72), inset(pBot, 0.72), inset(pLeft, 0.72)], '#7cd0eb');
        // Đá cuội quanh bờ
        for (let i = 0; i < 8; i++) {
          const edge = [pTop, pRight, pBot, pLeft][i % 4];
          const next = [pTop, pRight, pBot, pLeft][(i + 1) % 4];
          const tt = 0.25 + (i > 3 ? 0.5 : 0);
          const rx = edge[0] + (next[0] - edge[0]) * tt, ry = edge[1] + (next[1] - edge[1]) * tt;
          R(rx - px * 1.1, ry - px * 0.7, px * 2.2, px * 1.2, '#b8b1a3');
          R(rx - px * 0.8, ry - px * 0.9, px * 1.4, px * 0.5, '#dcd6c8');
        }
        // Gợn sóng lấp lánh
        for (let i = 0; i < 6; i++) {
          const ph = (t * 0.28 + i * 0.17) % 1;
          const [wx, wy] = toScreen(inst.cx + (hash(inst.id + 'wx' + i) - 0.5) * inst.spanX * 0.55, inst.cy + (hash(inst.id + 'wy' + i) - 0.5) * inst.spanY * 0.55);
          ctx.globalAlpha = 0.7 * (1 - ph);
          R(wx + ph * px * 2.5, wy, px * 2.6, px * 0.65, '#ffffff');
        }
        ctx.globalAlpha = 1;
        // Đàn cá bơi uyển chuyển dưới nước (hiển thị thật theo số cá đã nuôi, tối thiểu 2 cá trang trí)
        const showFish = Math.max(2, Math.min(12, fishCount));
        for (let i = 0; i < showFish; i++) {
          const ang = t * (0.7 + (i % 3) * 0.22) + i * 1.9;
          const rx = Math.cos(ang) * (inst.spanX * 0.28), ry = Math.sin(ang * 0.85) * (inst.spanY * 0.26);
          const [fx, fy] = toScreen(inst.cx + rx, inst.cy + ry);
          const fCol = i % 3 === 0 ? '#ff7b3a' : i % 3 === 1 ? '#ffd24d' : '#ff9eb5';
          R(fx - px * 1.1, fy - px * 0.5, px * 2.1, px * 1.1, fCol);
          R(fx + (Math.cos(ang) > 0 ? -px * 1.7 : px * 0.9), fy - px * 0.35, px * 0.9, px * 0.8, '#ffffff');
        }
        // Lá sen & hoa sen hồng phấn
        const [lx, ly] = toScreen(inst.minX - 0.1, inst.maxY + 0.1);
        R(lx - px * 2, ly - px * 0.9, px * 4, px * 2, '#3d994e');
        R(lx - px * 1.4, ly - px * 1.3, px * 2.8, px * 1.2, '#5cc267');
        R(lx - px * 0.7, ly - px * 2.1, px * 1.5, px * 1.4, '#ff9ec2');
        R(lx - px * 0.3, ly - px * 1.9, px * 0.7, px * 0.7, '#ffe885');
        // Cầu gỗ nhỏ ở góc bờ
        const [px1, py1] = toScreen(inst.maxX + 0.7, inst.minY - 0.2);
        for (let i = 0; i < 4; i++) {
          R(px1 - i * px * 1.5 - px * 2, py1 - i * px * 0.8 - px * 0.5, px * 3.6, px * 1.2, i % 2 ? PAL.wood : PAL.woodLite);
        }
        return;
      }

      if (kind === 'coop') {
        // Sân rào gà vịt 2×2 KHÔNG MÁI: nền đất vàng rơm + 2 ổ rơm có trứng + máng thóc + máng nước
        polyShape([pTop, pRight, pBot, pLeft], '#e8cc92', '#bfa065', 2);
        // Rải sợi rơm nhỏ
        for (let i = 0; i < 12; i++) {
          const [sx, sy] = toScreen(inst.cx + (hash(inst.id + 's' + i) - 0.5) * inst.spanX * 0.72, inst.cy + (hash(inst.id + 't' + i) - 0.5) * inst.spanY * 0.72);
          R(sx, sy, px * 1.8, px * 0.65, i % 2 ? '#f7df94' : '#d6b165');
        }
        // Rào gỗ sau (thấp thoáng để thấy rõ gà vịt)
        drawFenceEdge(pLeft, pTop, s, { h: 0.62, posts: 4 });
        drawFenceEdge(pTop, pRight, s, { h: 0.62, posts: 4 });
        // Ổ rơm có trứng ở góc sau
        const [nx, ny] = toScreen(inst.minX - 0.2, inst.maxY + 0.15);
        R(nx - px * 2.2, ny - px * 1.1, px * 4.4, px * 2.0, '#d9a441');
        R(nx - px * 1.7, ny - px * 1.5, px * 3.4, px * 1.4, '#f5d269');
        R(nx - px * 0.9, ny - px * 1.9, px * 1.0, px * 1.2, '#ffffff');
        R(nx + px * 0.2, ny - px * 1.7, px * 1.0, px * 1.2, '#fff5dc');
        // Máng thóc & máng nước
        const [tx, ty] = toScreen(inst.maxX + 0.1, inst.maxY + 0.1);
        R(tx - px * 2.2, ty - px * 1.2, px * 4.4, px * 1.6, PAL.woodDark);
        R(tx - px * 1.8, ty - px * 1.5, px * 3.6, px * 0.9, '#ffd966');
        const [wx, wy] = toScreen(inst.minX - 0.1, inst.minY + 0.2);
        R(wx - px * 1.6, wy - px * 0.9, px * 3.2, px * 1.4, '#6e8c9e');
        R(wx - px * 1.2, wy - px * 1.0, px * 2.4, px * 0.8, '#8be0ff');
        return;
      }

      if (kind === 'chuong_heo') {
        // Chuồng heo 2×2 KHÔNG MÁI: nền đất ẩm + vũng bùn nâu bóng + máng cám gỗ + rào gỗ chắc chắn
        polyShape([pTop, pRight, pBot, pLeft], '#c9986b', '#9c6e44', 2);
        // Vũng bùn dễ thương ở giữa sân
        ctx.fillStyle = '#7d5233';
        ctx.beginPath(); ctx.ellipse(cx, cy + px * 0.4, s * 1.35, s * 0.68, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#633e24';
        ctx.beginPath(); ctx.ellipse(cx - px * 0.6, cy + px * 0.5, s * 0.9, s * 0.44, 0, 0, Math.PI * 2); ctx.fill();
        R(cx + px * 1.1, cy - px * 0.3, px * 1.4, px * 0.5, '#a87650'); // vệt bóng bùn
        // Rào gỗ dày phía sau
        drawFenceEdge(pLeft, pTop, s, { h: 0.7, postCol: '#734828', railCol: '#a86e42', railHi: '#c98e5d', posts: 4 });
        drawFenceEdge(pTop, pRight, s, { h: 0.7, postCol: '#734828', railCol: '#a86e42', railHi: '#c98e5d', posts: 4 });
        // Máng cám gỗ dài
        const [tx, ty] = toScreen(inst.minX - 0.1, inst.maxY + 0.2);
        R(tx - px * 2.5, ty - px * 1.4, px * 5, px * 1.8, PAL.trunkDark);
        R(tx - px * 2.1, ty - px * 1.6, px * 4.2, px * 0.9, '#ffe299');
        return;
      }

      if (kind === 'barn') {
        // Bãi chăn bò / dê / cừu 3×2 RỘNG RÃI KHÔNG MÁI: nền cỏ xanh pastel + mảng rơm + 2 cuộn cỏ khô + máng nước dài!
        polyShape([pTop, pRight, pBot, pLeft], '#94d177', '#67a652', 2);
        // Mảng đất cỏ giữa bãi
        const inset = (p, f) => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f];
        polyShape([inset(pTop, 0.65), inset(pRight, 0.65), inset(pBot, 0.65), inset(pLeft, 0.65)], '#a5db84');
        // Rào gỗ trắng–kem kiểu nông trại cao nguyên rộng thoáng (phía sau)
        drawFenceEdge(pLeft, pTop, s, { h: 0.8, postCol: PAL.whiteWoodD, railCol: PAL.whiteWood, railHi: '#ffffff', posts: 5 });
        drawFenceEdge(pTop, pRight, s, { h: 0.8, postCol: PAL.whiteWoodD, railCol: PAL.whiteWood, railHi: '#ffffff', posts: 6 });
        // 2 cuộn cỏ khô vàng (hay bales) ở góc sau
        for (const [hxOff, hyOff] of [[inst.minX + 0.2, inst.maxY + 0.15], [inst.minX + 1.5, inst.maxY + 0.25]]) {
          const [hx, hy] = toScreen(hxOff, hyOff);
          shadow(hx, hy + px * 0.4, px * 2.8);
          R(hx - px * 2.4, hy - px * 2.6, px * 4.8, px * 2.8, PAL.outline);
          R(hx - px * 2.0, hy - px * 2.3, px * 4.0, px * 2.2, '#e6b84c');
          R(hx - px * 2.0, hy - px * 2.3, px * 4.0, px * 0.8, '#fae078');
          R(hx - px * 0.4, hy - px * 2.3, px * 0.7, px * 2.2, '#b07a32');
        }
        // Máng nước xanh dài
        const [wx, wy] = toScreen(inst.maxX - 0.1, inst.maxY + 0.15);
        R(wx - px * 3.0, wy - px * 1.4, px * 6.0, px * 2.0, PAL.woodDark);
        R(wx - px * 2.6, wy - px * 1.6, px * 5.2, px * 1.1, '#79d7f5');
        R(wx - px * 1.8, wy - px * 1.4, px * 1.8, px * 0.4, '#d9f7ff');
        return;
      }

      if (kind === 'khu_chan_nuoi') {
        // Bãi cỏ thả rông 2×2 KHÔNG MÁI
        polyShape([pTop, pRight, pBot, pLeft], '#9be082', '#6db357', 2);
        drawFenceEdge(pLeft, pTop, s, { h: 0.62, posts: 3 });
        drawFenceEdge(pTop, pRight, s, { h: 0.62, posts: 3 });
        const [hx, hy] = toScreen(inst.minX + 0.2, inst.maxY + 0.1);
        R(hx - px * 1.8, hy - px * 1.6, px * 3.6, px * 1.8, '#f0c75e');
        R(hx - px * 1.4, hy - px * 1.9, px * 2.8, px * 0.8, '#ffe68a');
      }
    }

    function drawOpenPenFront(inst, s) {
      if (inst.type === 'pond') return;
      const { pRight, pBot, pLeft } = getPenCorners(inst);
      if (inst.type === 'barn') {
        drawFenceEdge(pLeft, pBot, s, { h: 0.8, postCol: PAL.whiteWoodD, railCol: PAL.whiteWood, railHi: '#ffffff', posts: 6, gate: true });
        drawFenceEdge(pBot, pRight, s, { h: 0.8, postCol: PAL.whiteWoodD, railCol: PAL.whiteWood, railHi: '#ffffff', posts: 5 });
      } else if (inst.type === 'chuong_heo') {
        drawFenceEdge(pLeft, pBot, s, { h: 0.7, postCol: '#734828', railCol: '#a86e42', railHi: '#c98e5d', posts: 4, gate: true });
        drawFenceEdge(pBot, pRight, s, { h: 0.7, postCol: '#734828', railCol: '#a86e42', railHi: '#c98e5d', posts: 4 });
      } else {
        drawFenceEdge(pLeft, pBot, s, { h: 0.62, posts: 4, gate: true });
        drawFenceEdge(pBot, pRight, s, { h: 0.62, posts: 4 });
      }
    }

    // ---- Công trình có kiến trúc đặc trưng (nhà, xưởng, chợ, nhà kính, trường, trạm y tế, công viên) ----
    function drawBuilding(inst, s, t, isNight) {
      const { pTop, pRight, pBot, pLeft } = getPenCorners(inst);
      const [cx, cy] = toScreen(inst.cx, inst.cy);
      const kind = inst.type;
      const px = Math.max(2, Math.round(s / 7));
      const scaleW = Math.min(1.55, Math.max(0.85, inst.spanX / 4));
      const baseY = cy + s * 0.65 * scaleW;
      const winCol = isNight ? '#ffe37a' : '#bfeaff';

      // Nền sân lát nhẹ dưới công trình đa ô để gắn kết gọn gàng với đất
      polyShape([pTop, pRight, pBot, pLeft], kind === 'cong_vien' ? '#9de386' : '#e6d6b3', '#bfa67a', 1.5);

      if (kind === 'cong_vien') {
        // Công viên làng: lối đi chữ thập + bồn hoa trung tâm + 2 ghế gỗ + 2 cây + xích đu!
        const inset = (p, f) => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f];
        polyShape([inset(pTop, 0.36), inset(pRight, 0.36), inset(pBot, 0.36), inset(pLeft, 0.36)], '#f0e2c2', '#cbb48a', 1.5);
        // Bồn hoa tròn ở giữa
        ctx.fillStyle = '#5cb85e';
        ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.9, s * 0.48, 0, 0, Math.PI * 2); ctx.fill();
        const cols = ['#ffb7d5', '#ffe169', '#ff8a5c', '#ffffff'];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          R(cx + Math.cos(a) * s * 0.55 - px * 0.5, cy + Math.sin(a) * s * 0.28 - px * 0.6, px * 1.1, px * 1.1, cols[i % cols.length]);
        }
        // Ghế gỗ công viên
        const [bx, by] = toScreen(inst.cx + 0.6, inst.cy - 0.5);
        R(bx - px * 2, by - px * 1.2, px * 4, px * 0.8, PAL.wood);
        R(bx - px * 2, by - px * 2.1, px * 4, px * 0.7, PAL.woodLite);
        R(bx - px * 1.8, by - px * 0.6, px * 0.6, px * 0.9, PAL.trunkDark);
        R(bx + px * 1.2, by - px * 0.6, px * 0.6, px * 0.9, PAL.trunkDark);
        // Xích đu gỗ nhỏ
        const [sx, sy] = toScreen(inst.minX + 0.3, inst.maxY - 0.1);
        R(sx - px * 2, sy - px * 5, px * 0.7, px * 5, PAL.trunkDark);
        R(sx + px * 1.5, sy - px * 5, px * 0.7, px * 5, PAL.trunkDark);
        R(sx - px * 2.2, sy - px * 5.4, px * 4.6, px * 0.8, PAL.wood);
        const sw = Math.sin(t * 2.4) * px * 0.8;
        R(sx - px * 0.6 + sw, sy - px * 2.2, px * 1.6, px * 0.6, '#ff8a5c');
        // Cây xanh góc công viên
        const [tx, ty] = toScreen(inst.maxX - 0.1, inst.maxY + 0.1);
        drawCachedSprite('tree', tx, ty + s * 0.2, Math.max(1.8, s * 0.18), false);
        // Đèn công viên
        if (isNight) {
          ctx.fillStyle = 'rgba(255,226,120,0.34)';
          ctx.beginPath(); ctx.arc(cx, cy - px * 2, s * 1.8, 0, Math.PI * 2); ctx.fill();
        }
        return;
      }

      if (kind === 'nha_kinh') {
        // Nhà kính vòm thủy tinh xanh trong suốt nhìn thấy luống cây bên trong!
        const bw = 3.8 * s * scaleW, bh = 2.0 * s * scaleW;
        const x0 = cx - bw / 2, yTop = baseY - bh;
        shadow(cx, baseY + s * 0.08, bw * 0.54);
        // Luống rau xanh thấp bên trong
        for (let i = 0; i < 4; i++) {
          R(x0 + px * 2 + i * (bw - px * 4) / 4, baseY - px * 2.8, (bw - px * 6) / 4.5, px * 2.1, '#4ea854');
          R(x0 + px * 2.4 + i * (bw - px * 4) / 4, baseY - px * 3.3, (bw - px * 8) / 4.8, px * 0.9, '#8ee884');
        }
        // Kính mờ xanh sáng
        ctx.globalAlpha = 0.62;
        R(x0, yTop, bw, bh, '#b8f2e6');
        ctx.globalAlpha = 0.78;
        R(x0 + px * 2, yTop - bh * 0.35, bw - px * 4, bh * 0.38, '#d4faf3');
        ctx.globalAlpha = 1;
        // Khung sườn trắng + viền
        R(x0, yTop, bw, px, '#2b6e58');
        R(x0, baseY - px, bw, px, '#2b6e58');
        for (let i = 0; i <= 4; i++) R(x0 + i * (bw - px) / 4, yTop, px, bh, '#ffffff');
        R(x0 + px * 2, yTop - bh * 0.35, bw - px * 4, px, '#2b6e58');
        // Vệt phản chiếu kính
        ctx.globalAlpha = 0.55;
        R(x0 + bw * 0.16, yTop + px * 1.5, px * 1.4, bh * 0.6, '#ffffff');
        R(x0 + bw * 0.68, yTop + px * 1.5, px * 1.2, bh * 0.5, '#ffffff');
        ctx.globalAlpha = 1;
        return;
      }

      if (kind === 'cho') {
        // Chợ nông sản 3×2: sạp gỗ mái bạt sọc đỏ–trắng + giỏ rau củ đầy màu sắc!
        const bw = 4.2 * s * scaleW, bh = 1.9 * s * scaleW, rh = 1.15 * s * scaleW;
        const x0 = cx - bw / 2, yTop = baseY - bh;
        shadow(cx, baseY + s * 0.1, bw * 0.54);
        // Cột gỗ + quầy bán
        R(x0 + px, yTop, px * 1.2, bh, PAL.trunkDark);
        R(x0 + bw - px * 2.2, yTop, px * 1.2, bh, PAL.trunkDark);
        R(x0 + px, baseY - bh * 0.52, bw - px * 2, bh * 0.52, PAL.wood);
        R(x0 + px, baseY - bh * 0.52, bw - px * 2, px, PAL.outline);
        // Giỏ nông sản tươi bày trên quầy
        const crateCols = ['#58b368', '#ff5a4d', '#ffd24d', '#b565d8', '#ff8c38'];
        for (let i = 0; i < 5; i++) {
          const kx = x0 + px * 2.5 + i * (bw - px * 6) / 5;
          R(kx, baseY - bh * 0.72, px * 2.6, px * 1.6, crateCols[i]);
          R(kx - px * 0.2, baseY - bh * 0.52, px * 3, px * 0.8, PAL.woodDark);
        }
        // Mái bạt sọc đỏ – trắng kem cực dễ thương
        const stripes = 8;
        const sw = (bw + px * 2) / stripes;
        for (let i = 0; i < stripes; i++) {
          R(x0 - px + i * sw, yTop - rh * 0.75, sw + 0.5, rh, i % 2 ? '#fff6e3' : '#e85545');
          R(x0 - px + i * sw, yTop + rh * 0.25, sw + 0.5, px * 1.1, i % 2 ? '#e6d6b8' : '#c43e31');
        }
        R(x0 - px, yTop - rh * 0.75, bw + px * 2, px, PAL.outline);
        return;
      }

      // Nhà ở, xưởng chế biến, trường học, trạm y tế — vẽ sắc nét theo đúng tỉ lệ footprint!
      const conf = {
        house:      { w: 3.4, h: 1.9, roof: 1.4, wall: '#fff5dc', wallD: '#ebd8b0', roofC: '#e86452', roofD: '#c74c3c', door: '#8c5a34', sign: '#ffd94d', chimney: true },
        nha_dan:    { w: 4.1, h: 2.0, roof: 1.35, wall: '#fff0cc', wallD: '#ebd49d', roofC: '#3bb2a5', roofD: '#2a8f84', door: '#8c5a34', sign: '#ffd94d', chimney: true, twin: true },
        chung_cu:   { w: 3.9, h: 3.1, roof: 0.75, wall: '#e3f0ff', wallD: '#c7ddf7', roofC: '#647a94', roofD: '#4a5e75', door: '#3c4c61', sign: '#ffd94d', floors: 2 },
        warehouse:  { w: 3.7, h: 2.1, roof: 1.15, wall: '#deb887', wallD: '#bf9765', roofC: '#7b8e9e', roofD: '#5d7080', door: '#6e4525', sign: '#ffd94d', crates: true },
        may_xay:    { w: 2.5, h: 2.8, roof: 1.15, wall: '#f5e7ce', wallD: '#dbc7a4', roofC: '#7e8f9e', roofD: '#5f7080', door: '#8c5a34', sign: '#ffd94d', mill: true },
        bep:        { w: 3.3, h: 1.95, roof: 1.25, wall: '#fffdf5', wallD: '#e8dfc9', roofC: '#45b39d', roofD: '#2f8f7c', door: '#8c5a34', sign: '#ffaa33', chimney: true },
        xuong_rang: { w: 3.4, h: 2.05, roof: 1.25, wall: '#cc915e', wallD: '#ab7446', roofC: '#6e4525', roofD: '#523219', door: '#4a2d16', sign: '#ffe066', chimney: true },
        truong:     { w: 4.1, h: 2.2, roof: 1.2, wall: '#fff5e6', wallD: '#f5d9b3', roofC: '#d94848', roofD: '#b33434', door: '#7a3519', sign: '#ffe066', school: true },
        tram_y_te:  { w: 3.4, h: 2.0, roof: 1.0, wall: '#ffffff', wallD: '#e1ebf5', roofC: '#42b6f5', roofD: '#1d92d4', door: '#1b6d9e', sign: '#ff4d4d', clinic: true },
      }[kind] || { w: 3.2, h: 1.9, roof: 1.2, wall: '#fff5dc', wallD: '#ebd8b0', roofC: '#e86452', roofD: '#c74c3c', door: '#8c5a34', sign: '#ffd94d' };

      const bw = conf.w * s * scaleW, bh = conf.h * s * scaleW, rh = conf.roof * s * scaleW;
      const x0 = cx - bw / 2, yTop = baseY - bh;
      shadow(cx, baseY + s * 0.08, bw * 0.56);

      // Thân tường + viền + ván ngang
      R(x0, yTop, bw, bh, conf.wall);
      R(x0, yTop, px, bh, PAL.outline); R(x0 + bw - px, yTop, px, bh, PAL.outline);
      R(x0, baseY - px, bw, px, PAL.outline);
      for (let i = 1; i < 4; i++) R(x0 + px, yTop + bh * i / 4, bw - px * 2, Math.max(1, px * 0.45), conf.wallD);

      // Mái ngói bậc thang pixel
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const k = i / steps;
        const rw = bw * (1.14 - k * 0.58);
        R(cx - rw / 2, yTop - rh + (rh / steps) * i, rw, rh / steps + 1, i % 2 ? conf.roofD : conf.roofC);
      }
      R(cx - bw * 0.3, yTop - rh - px, bw * 0.6, px, conf.roofD);

      // Ống khói + khói tròn dễ thương
      if (conf.chimney) {
        const chx = cx + bw * 0.28, chy = yTop - rh * 0.74;
        R(chx, chy, px * 2.1, rh * 0.52, '#a89a86');
        R(chx - px * 0.4, chy - px * 0.8, px * 2.9, px * 0.9, '#857766');
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.32 + i / 3) % 1;
          ctx.globalAlpha = 0.72 * (1 - ph);
          const sz = px * (1.5 + ph * 2.2);
          R(chx + px + Math.sin(t * 1.4 + i * 2) * px - sz / 2, chy - px * 1.8 - ph * s * 1.1, sz, sz * 0.85, '#ffffff');
        }
        ctx.globalAlpha = 1;
      }

      // Cửa chính
      const dw = bw * 0.22, dh = bh * 0.52;
      R(cx - dw / 2, baseY - dh, dw, dh, conf.door);
      R(cx - dw / 2, baseY - dh, dw, px, PAL.outline);
      R(cx + dw * 0.22, baseY - dh * 0.48, px * 0.9, px * 0.9, '#ffd94d');

      // Cửa sổ (sáng vàng ban đêm!) + bồn hoa nhỏ dưới cửa sổ
      const winRows = conf.floors === 2 ? [0.16, 0.54] : [0.24];
      for (const wr of winRows) {
        for (const sx of [-1, 1]) {
          const wx = cx + sx * bw * 0.31 - bw * 0.085, wy = yTop + bh * wr, ww = bw * 0.17;
          R(wx, wy, ww, ww, winCol);
          R(wx, wy, ww, px * 0.8, PAL.outline); R(wx, wy + ww - px * 0.8, ww, px * 0.8, PAL.outline);
          R(wx + ww / 2 - px * 0.4, wy, px * 0.8, ww, PAL.outline);
          R(wx, wy + ww / 2 - px * 0.4, ww, px * 0.8, PAL.outline);
          if (kind === 'house' || kind === 'nha_dan') {
            R(wx - px * 0.3, wy + ww, ww + px * 0.6, px * 0.9, '#8c5a34');
            R(wx + px * 0.4, wy + ww - px * 0.7, px * 0.9, px * 0.9, '#ff85b3');
            R(wx + ww - px * 1.3, wy + ww - px * 0.7, px * 0.9, px * 0.9, '#ffe066');
          }
        }
      }

      // Chi tiết đặc trưng cho từng công trình
      if (conf.clinic) {
        // Chữ thập đỏ trạm y tế
        R(cx - px * 2, yTop - rh * 0.55, px * 4, px * 4, '#ffffff');
        R(cx - px * 0.55, yTop - rh * 0.55 + px * 0.6, px * 1.1, px * 2.8, '#e63946');
        R(cx - px * 1.4, yTop - rh * 0.55 + px * 1.45, px * 2.8, px * 1.1, '#e63946');
      } else if (conf.school) {
        // Đồng hồ tròn trên mái + cột cờ đỏ sao vàng bay phấp phới
        R(cx - px * 1.5, yTop - rh * 0.65, px * 3, px * 3, '#fffdf5');
        R(cx - px * 0.3, yTop - rh * 0.65 + px * 0.6, px * 0.6, px * 1.2, PAL.outline);
        R(cx - px * 0.3, yTop - rh * 0.65 + px * 1.4, px * 1.1, px * 0.5, PAL.outline);
        const fx = x0 + bw + px * 1.4;
        R(fx, baseY - bh * 1.45, px * 0.6, bh * 1.45, '#7a7a7a');
        const wave = Math.sin(t * 4) * px * 0.4;
        R(fx + px * 0.6, baseY - bh * 1.42 + wave * 0.4, px * 3.2, px * 2.1, '#e53935');
        R(fx + px * 1.7, baseY - bh * 1.32 + wave * 0.4, px * 0.9, px * 0.9, '#ffd94d');
      } else if (conf.mill) {
        // Cánh quạt cối xay gió quay đều
        const hx = cx, hy = yTop - rh * 0.25, bl = s * 1.65 * scaleW;
        for (let i = 0; i < 4; i++) {
          const a = t * 0.85 + i * Math.PI / 2;
          for (let j = 1; j <= 5; j++) {
            const bx = hx + Math.cos(a) * bl * j / 5, by = hy + Math.sin(a) * bl * j / 5;
            R(bx - px * 0.85, by - px * 0.85, px * 1.7, px * 1.7, j === 5 ? '#e86452' : '#fff5dc');
          }
        }
        R(hx - px, hy - px, px * 2, px * 2, PAL.woodDark);
      } else if (conf.crates) {
        // Thùng gỗ & bao tải nông sản trước kho
        R(x0 - px * 2, baseY - px * 2.4, px * 2.2, px * 2.4, PAL.wood);
        R(x0 + bw + px * 0.2, baseY - px * 2.0, px * 2.0, px * 2.0, '#f2dfb8');
      }
    }

    // ---- Nông dân pixel dễ thương theo vai trò ----
    function drawFarmer(cx, baseY, s, a, roleKey, t, showTag, name) {
      const px = Math.max(1.8, Math.round(s / 8.5));
      const rc = ROLE_COLORS[roleKey] || ROLE_COLORS.trong_trot;
      const bob = a.moving ? Math.abs(Math.sin(a.phase)) * px * 0.85 : Math.sin(t * 2.2 + a.phase) * px * 0.2;
      const y = baseY - bob;
      shadow(cx, baseY + px * 0.35, px * 3.8);
      const legSwing = a.moving ? Math.sin(a.phase) : 0;
      // Chân + giày
      R(cx - px * 1.8 + legSwing * px, y - px * 3.2, px * 1.5, px * 3, '#4a6fa5');
      R(cx + px * 0.4 - legSwing * px, y - px * 3.2, px * 1.5, px * 3, '#3b5d8f');
      R(cx - px * 2.1 + legSwing * px, y - px * 0.9, px * 2.0, px * 0.9, PAL.trunkDark);
      R(cx + px * 0.2 - legSwing * px, y - px * 0.9, px * 2.0, px * 0.9, PAL.trunkDark);
      // Thân áo theo vai trò + yếm
      R(cx - px * 2.4, y - px * 7.8, px * 4.8, px * 4.8, rc.shirt);
      R(cx - px * 1.8, y - px * 6.0, px * 3.6, px * 3.0, '#4a6fa5');
      R(cx - px * 0.4, y - px * 5.2, px * 0.8, px * 0.8, '#ffd94d');
      // Tay
      const arm = a.moving ? Math.sin(a.phase) * px : 0;
      R(cx - px * 3.5, y - px * 7.5 + arm, px * 1.3, px * 3.6, rc.shirt);
      R(cx + px * 2.2, y - px * 7.5 - arm, px * 1.3, px * 3.6, rc.shirt);
      R(cx - px * 3.5, y - px * 4.2 + arm, px * 1.3, px * 1.2, '#ffd9b3');
      R(cx + px * 2.2, y - px * 4.2 - arm, px * 1.3, px * 1.2, '#ffd9b3');
      // Đầu + má hồng + mắt + mũ rơm
      R(cx - px * 2.3, y - px * 11.8, px * 4.6, px * 4.2, '#ffd9b3');
      R(cx - px * 2.3, y - px * 11.8, px * 4.6, px * 1.0, '#7a4d2b');
      const look = a.dir * px * 0.45;
      R(cx - px * 1.4 + look, y - px * 10.0, px * 0.85, px * 1.1, '#2b2219');
      R(cx + px * 0.7 + look, y - px * 10.0, px * 0.85, px * 1.1, '#2b2219');
      R(cx - px * 2.1, y - px * 8.9, px * 1.2, px * 0.8, '#ffb3c6');
      R(cx + px * 1.0, y - px * 8.9, px * 1.2, px * 0.8, '#ffb3c6');
      R(cx - px * 4.0, y - px * 12.6, px * 8.0, px * 1.1, rc.hat);
      R(cx - px * 2.4, y - px * 14.1, px * 4.8, px * 1.6, rc.hat);
      R(cx - px * 2.4, y - px * 12.8, px * 4.8, px * 0.7, rc.band);
      if (showTag && name && s >= 22) {
        ctx.font = `700 ${clamp(s * 0.36, 9, 12)}px ui-monospace, monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(38,53,31,.78)';
        const short = name.replace(/^Nông dân\s+/, '');
        const tw = ctx.measureText(short).width + 8;
        R(cx - tw / 2, y - px * 16.5, tw, 13, 'rgba(255,250,235,.85)');
        ctx.fillText(short, cx, y - px * 16.5 + 11.5);
      }
    }

    // ---- Đủ 12 loại cây trồng pixel với 3 giai đoạn rõ ràng & dễ thương ----
    function drawCrop(cx, baseY, s, cropKey, pr, h, t) {
      const px = Math.max(1.5, s / 9.2);
      const sway = Math.sin(t * 2.1 + h * 20) * px * 0.6;
      const stage = pr < 0.28 ? 0 : pr < 0.76 ? 1 : 2;
      const grow = 0.45 + pr * 0.7;
      const spots = (cropKey === 'bi_do' || cropKey === 'dua_hau')
        ? [[-0.28, 0.14], [0.28, 0.14], [0, -0.14]]
        : [[-0.4, 0.08], [0, -0.16], [0.4, 0.08], [-0.18, 0.32], [0.2, 0.32]];

      for (const [ox, oy] of spots) {
        const x = cx + ox * s * 1.32 + sway * pr;
        const y = baseY + oy * s * 0.58;
        if (stage === 0) {
          R(x - px * 0.4, y - px * 2.2 * grow, px * 0.8, px * 2.2 * grow, PAL.leafDark);
          R(x - px * 1.6, y - px * 3.0 * grow, px * 1.5, px, PAL.leafLite);
          R(x + px * 0.2, y - px * 3.3 * grow, px * 1.5, px, PAL.leaf);
          continue;
        }
        if (cropKey === 'rau') {
          const r = px * 2.4 * grow;
          R(x - r, y - r * 1.1, r * 2, r * 1.25, '#429e4c');
          R(x - r * 0.72, y - r * 1.5, r * 1.44, r * 0.9, '#7de075');
          R(x - px * 0.45, y - r * 1.65, px * 0.9, px * 0.9, '#d8fad0');
        } else if (cropKey === 'lua') {
          const hh = px * 6.5 * grow;
          for (let i = -1; i <= 1; i++) {
            R(x + i * px * 1.05 - px * 0.3, y - hh, px * 0.65, hh, stage === 2 ? '#d9a83a' : PAL.leaf);
            if (stage === 2) {
              R(x + i * px * 1.05 - px * 0.8, y - hh - px * 1.7, px * 1.7, px * 2.0, '#f7d560');
              R(x + i * px * 1.05 - px * 0.3, y - hh - px * 2.4, px * 0.7, px * 0.9, '#fff0a6');
            }
          }
        } else if (cropKey === 'khoai') {
          R(x - px * 2.2 * grow, y - px * 2.4 * grow, px * 4.4 * grow, px * 1.8 * grow, '#5cb85c');
          R(x - px * 1.4 * grow, y - px * 3.0 * grow, px * 2.8 * grow, px * 1.0 * grow, '#8ee37d');
          if (stage === 2) {
            R(x - px * 1.2, y - px * 1.3, px * 2.4, px * 1.4, '#a64ac9');
            R(x - px * 0.6, y - px * 1.5, px * 1.2, px * 0.6, '#d48cf0');
          }
        } else if (cropKey === 'ca_rot') {
          R(x - px * 1.4 * grow, y - px * 3.6 * grow, px * 2.8 * grow, px * 2.2 * grow, '#58c456');
          if (stage === 2) {
            R(x - px * 0.9, y - px * 1.6, px * 1.8, px * 1.7, '#ff7f2a');
            R(x - px * 0.5, y - px * 1.5, px * 0.8, px * 0.6, '#ffba69');
          }
        } else if (cropKey === 'ngo') {
          const hh = px * 7.2 * grow;
          R(x - px * 0.45, y - hh, px * 0.9, hh, '#5eb349');
          R(x - px * 1.9, y - hh * 0.65, px * 3.8, px * 1.1, '#85d665');
          if (stage === 2) {
            R(x + px * 0.3, y - hh * 0.72, px * 1.5, px * 2.6, '#ffd43b');
            R(x + px * 0.6, y - hh * 0.72, px * 0.5, px * 2.2, '#fff099');
          }
        } else if (cropKey === 'huong_duong') {
          const hh = px * 7.0 * grow;
          R(x - px * 0.4, y - hh, px * 0.8, hh, '#489e47');
          R(x - px * 1.6, y - hh * 0.5, px * 3.2, px * 0.9, '#72c967');
          if (stage === 2) {
            R(x - px * 1.9, y - hh - px * 1.9, px * 3.8, px * 3.8, '#ffd43b');
            R(x - px * 1.0, y - hh - px * 1.0, px * 2.0, px * 2.0, '#6e4525');
          } else {
            R(x - px * 1.0, y - hh - px * 1.0, px * 2.0, px * 2.0, '#ffe885');
          }
        } else if (cropKey === 'bi_do') {
          R(x - px * 2.4 * grow, y - px * 1.8 * grow, px * 4.8 * grow, px * 1.4 * grow, '#479c4c');
          if (stage === 2) {
            R(x - px * 2.0, y - px * 3.0, px * 4.0, px * 2.9, '#f27824');
            R(x - px * 1.0, y - px * 3.0, px * 2.0, px * 2.9, '#ff993b');
            R(x - px * 0.4, y - px * 3.8, px * 0.8, px * 1.0, '#3e7d3c');
          }
        } else if (cropKey === 'dua_hau') {
          R(x - px * 2.4 * grow, y - px * 1.7 * grow, px * 4.8 * grow, px * 1.3 * grow, '#479c4c');
          if (stage === 2) {
            R(x - px * 2.1, y - px * 2.9, px * 4.2, px * 2.8, '#268c44');
            R(x - px * 1.2, y - px * 2.9, px * 0.6, px * 2.8, '#66cc78');
            R(x + px * 0.5, y - px * 2.9, px * 0.6, px * 2.8, '#66cc78');
          }
        } else {
          // Cà chua, dâu tây, ớt đỏ, cà phê: bụi xanh + quả màu đặc trưng
          const fruit = { ca_chua: '#ff5247', dau: '#ff5c93', ot: '#e62e2e', ca_phe: '#c7362e' }[cropKey] || '#ff5247';
          const bushH = (cropKey === 'ca_phe' ? px * 7.6 : cropKey === 'dau' ? px * 4.2 : px * 5.8) * grow;
          R(x - px * 0.4, y - bushH * 0.55, px * 0.8, bushH * 0.55, PAL.trunkDark);
          R(x - px * 2.3 * grow, y - bushH, px * 4.6 * grow, bushH * 0.64, cropKey === 'ca_phe' ? '#2c7849' : PAL.leaf);
          R(x - px * 1.7 * grow, y - bushH - px * 0.9 * grow, px * 3.4 * grow, px * 1.4 * grow, PAL.leafLite);
          if (stage === 2) {
            for (const [fx, fy] of [[-1.3, 0.32], [0.4, 0.16], [1.2, 0.48], [-0.3, 0.58]]) {
              R(x + fx * px * grow - px * 0.55, y - bushH + fy * bushH * 0.6, px * 1.15, px * 1.15, fruit);
            }
          } else {
            R(x - px * 1.2, y - bushH * 0.78, px * 0.9, px * 0.9, '#ffffff');
            R(x + px * 0.7, y - bushH * 0.62, px * 0.9, px * 0.9, '#fff3b0');
          }
        }
      }
      if (pr >= 1) {
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.9 + h + i / 3) % 1;
          ctx.globalAlpha = Math.sin(ph * Math.PI);
          const sx = cx + (hash(h + '' + i) - 0.5) * s * 1.5, sy = baseY - s * (0.65 + ph * 0.75);
          R(sx - px, sy, px * 2, px * 0.65, '#ffd94d');
          R(sx - px * 0.35, sy - px * 0.65, px * 0.7, px * 2, '#fff5b8');
        }
        ctx.globalAlpha = 1;
      }
    }

    // Ô phẳng 1×1: khu ruộng, đường mòn, luống hoa, hàng rào lẻ.
    function drawFlatCell(cx, cy, s, kind, cell, t, hasLantern, isNight) {
      const hw = s * ISO_X * 1.92, hh = s * 0.96;
      const px = Math.max(1.5, s / 9.2);
      if (kind === 'field') {
        diamond(cx, cy, hw, hh, PAL.soil, PAL.soilDark, 2);
        ctx.save(); diamondPath(cx, cy, hw, hh); ctx.clip();
        for (let i = -3; i <= 3; i++) {
          ctx.strokeStyle = i % 2 ? PAL.soilDark : PAL.soilLite; ctx.lineWidth = px * 1.05;
          ctx.beginPath(); ctx.moveTo(cx - hw, cy + i * hh / 3.2 + hh * 0.5); ctx.lineTo(cx + hw, cy + i * hh / 3.2 - hh * 0.5); ctx.stroke();
        }
        ctx.restore();
        for (const [ox, oy] of [[0, -hh], [hw, 0], [0, hh], [-hw, 0]]) R(cx + ox - px * 0.45, cy + oy - px * 1.4, px * 0.9, px * 1.6, PAL.trunkDark);
      } else if (kind === 'path') {
        diamond(cx, cy, hw, hh, '#eadbb5', '#cbb486', 2);
        for (let i = 0; i < 6; i++) {
          const a = hash(cell.id + 'p' + i), b = hash(cell.id + 'q' + i);
          R(cx + (a - 0.5) * hw * 1.2, cy + (b - 0.5) * hh * 1.05, px * 1.6, px * 1.0, i % 2 ? '#d9c398' : '#f5e9cc');
        }
        // Đèn lồng đường làng khi đã mua nâng cấp den_duong!
        if (hasLantern && cell.h > 0.74) {
          R(cx + hw * 0.55, cy - px * 5.2, px * 0.7, px * 5.2, PAL.trunkDark);
          R(cx + hw * 0.55 - px * 0.6, cy - px * 6.5, px * 1.9, px * 1.6, isNight ? '#ffe26a' : '#fff3d6');
          if (isNight) {
            ctx.fillStyle = 'rgba(255,224,115,0.28)';
            ctx.beginPath(); ctx.arc(cx + hw * 0.55 + px * 0.3, cy - px * 5.7, s * 1.4, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else if (kind === 'flower') {
        const cols = ['#ffb3d1', '#ffe066', '#ff8c61', '#c79ef2', '#ffffff'];
        for (let i = 0; i < 10; i++) {
          const a = hash(cell.id + 'f' + i), b = hash(cell.id + 'g' + i);
          const x = cx + (a - 0.5) * hw * 1.4, y = cy + (b - 0.5) * hh * 1.2;
          R(x - px * 0.25, y - px * 1.6, px * 0.5, px * 1.6, PAL.leafDark);
          R(x - px * 0.8, y - px * 2.9, px * 1.6, px * 1.6, cols[i % cols.length]);
          R(x - px * 0.3, y - px * 2.4, px * 0.6, px * 0.6, '#fff5b8');
        }
      } else if (kind === 'fence') {
        const y = cy + hh * 0.25;
        R(cx - hw * 0.82, y - px * 3.3, hw * 1.64, px * 0.85, PAL.woodLite);
        R(cx - hw * 0.82, y - px * 1.7, hw * 1.64, px * 0.85, PAL.wood);
        for (let i = 0; i < 5; i++) {
          const x = cx - hw * 0.82 + i * hw * 0.41;
          R(x - px * 0.5, y - px * 4.4, px * 1.0, px * 4.6, PAL.trunk);
          R(x - px * 0.5, y - px * 5.0, px * 1.0, px * 0.7, PAL.trunkDark);
        }
      }
    }

    let raf = 0, last = performance.now();
    const frame = (ms) => {
      const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
      const t = ms / 1000;
      const p = propsRef.current;
      const s = cam.scale;
      const nowSec = p.now + (Date.now() % 1000) / 1000;
      const clock = gameClock(Math.floor(nowSec));
      const phase = clock.phase;
      const dusk = phase > 0.76 && phase < 0.92 ? Math.sin((phase - 0.76) / 0.16 * Math.PI) : 0;
      const night = phase >= 0.9 || phase < 0.05 ? 1 : phase < 0.14 ? 1 - (phase - 0.05) / 0.09 : 0;
      const isNight = night > 0.3 || dusk > 0.45;
      const mods = getFarmModifiers(p);

      // 1. Bầu trời pastel + sao + mặt trời/trăng + mây + đồi cao nguyên.
      const skyCols = night > 0.5 ? ['#283663', '#34467a', '#435891'] : dusk > 0.4 ? ['#ffd49c', '#ffbea3', '#ffe8c9'] : ['#9cd9f2', '#bce8ff', '#e0f7ff'];
      skyCols.forEach((c, i) => R(0, H * i / 3, W, H / 3 + 1, c));
      if (night > 0.1) for (const st of stars) {
        ctx.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + st.tw)));
        R(st.x * W, st.y * H, 3, 3, '#fff5ba');
      }
      ctx.globalAlpha = 1;
      const sunA = Math.PI * clamp(phase / 0.9, 0, 1);
      const sunX = W * (0.12 + 0.76 * clamp(phase / 0.9, 0, 1)), sunY = H * 0.29 - Math.sin(sunA) * H * 0.19;
      const pxSky = Math.max(3, Math.round(s / 6));
      if (night < 0.6) {
        R(sunX - pxSky * 2.3, sunY - pxSky * 2.3, pxSky * 4.6, pxSky * 4.6, '#ffd94d');
        R(sunX - pxSky * 1.6, sunY - pxSky * 1.6, pxSky * 3.2, pxSky * 3.2, '#ffec9e');
      } else {
        R(W * 0.82 - pxSky * 2, H * 0.12 - pxSky * 2, pxSky * 4, pxSky * 4, '#fff5dc');
        R(W * 0.82 - pxSky * 0.4, H * 0.12 - pxSky * 2.2, pxSky * 2.6, pxSky * 4.4, skyCols[0]);
      }
      for (const cl of clouds) {
        const cx = ((cl.x + t * cl.v) % 1.25 - 0.12) * W, cy = cl.y * H, u = pxSky * cl.s;
        ctx.globalAlpha = 0.9 - night * 0.45;
        R(cx, cy, u * 7, u * 1.6, '#ffffff');
        R(cx + u * 1.4, cy - u * 1.1, u * 4, u * 1.3, '#ffffff');
        R(cx + u * 0.6, cy + u * 1.4, u * 5.6, u * 0.7, '#e6f4ff');
      }
      ctx.globalAlpha = 1;

      // Đồi xa cao nguyên
      ctx.fillStyle = night > 0.5 ? '#2d5c43' : '#7bc46b';
      ctx.beginPath(); ctx.moveTo(0, H * 0.42);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, H * 0.42 - Math.abs(Math.sin(x * 0.008 + 2)) * H * 0.12);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

      // Mặt đất lớn quanh vườn
      const pad = viewSpan * 0.9;
      polyShape([
        toScreen(bounds.minX - pad, bounds.maxY + pad),
        toScreen(bounds.maxX + pad, bounds.maxY + pad),
        toScreen(bounds.maxX + pad, bounds.minY - pad),
        toScreen(bounds.minX - pad, bounds.minY - pad),
      ], '#7bc268');

      const unlockedN = Math.max(1, p.farm?.unlocked || 64);
      const instances = getInstances(p);
      const hasLantern = !!p.upgrades?.den_duong;

      // 2. Vẽ các ô đất cơ bản (chưa mở / cỏ xanh / ruộng / đường mòn).
      const hw = s * ISO_X * 1.92, hh = s * 0.96;
      for (const c of cells) {
        const [cx, cy] = toScreen(c.x, c.y);
        if (cx < -s * 3 || cx > W + s * 3 || cy < -s * 3 || cy > H + s * 3) continue;
        const unlocked = c.i < unlockedN;
        const plot = p.plots?.[c.id];
        const st = p.structures?.[c.id];
        if (!unlocked) {
          diamond(cx, cy, hw, hh, c.h > 0.5 ? PAL.grassLock : PAL.grassLockB, 'rgba(255,255,255,.12)', 1);
          if (c.h > 0.78) {
            const u = Math.max(1.5, s / 10);
            R(cx - u, cy - u * 2.2, u * 0.65, u * 2.2, PAL.leafDark);
            R(cx + u * 0.4, cy - u * 2.8, u * 0.65, u * 2.8, PAL.leaf);
          }
          continue;
        }
        const checker = (Math.round(c.x / 2) + Math.round(c.y / 2)) % 2 === 0;
        diamond(cx, cy, hw, hh, plot ? PAL.soil : checker ? PAL.grassA : PAL.grassB, 'rgba(255,255,255,.28)', 1);
        if (plot && st !== 'field') {
          ctx.save(); diamondPath(cx, cy, hw, hh); ctx.clip();
          ctx.strokeStyle = PAL.soilDark; ctx.lineWidth = Math.max(1.5, s / 9.5);
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath(); ctx.moveTo(cx - hw, cy + i * hh / 2.4 + hh * 0.5); ctx.lineTo(cx + hw, cy + i * hh / 2.4 - hh * 0.5); ctx.stroke();
          }
          ctx.restore();
        }
        if (!plot && !st) {
          const u = Math.max(1.2, s / 15);
          for (const tf of c.tufts) {
            R(cx + tf.ox * hw, cy + tf.oy * hh - u * 1.9, u * 0.75, u * 1.9, tf.lite ? PAL.leafLite : PAL.leaf);
          }
          if (c.h > 0.84) {
            R(cx + (c.h - 0.9) * s * 3.5, cy - u * 1.5, u * 1.4, u * 1.4, c.h > 0.92 ? '#ffb3d1' : '#fff3a8');
          }
        }
        if (st === 'field' || st === 'path') drawFlatCell(cx, cy, s, st, c, t, hasLantern, isNight);
      }

      // 3. Ranh vườn thật: nét đứt kem + cờ góc nhỏ.
      if (poly.length > 2) {
        ctx.beginPath();
        poly.forEach((pt, i) => { const [x, y] = toScreen(pt.x, pt.y); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(74,53,33,.48)'; ctx.lineWidth = 4.5; ctx.setLineDash([10, 7]); ctx.stroke();
        ctx.strokeStyle = '#fff5dc'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.setLineDash([]);
        const u = Math.max(1.8, s / 8.5);
        for (const pt of poly) {
          const [x, y] = toScreen(pt.x, pt.y);
          R(x - u * 0.35, y - u * 4.2, u * 0.7, u * 4.2, PAL.trunkDark);
          R(x + u * 0.35, y - u * 4.2, u * 2.4, u * 1.5, '#ff6b6b');
        }
      }

      // 4. Phân loại chuồng mở theo từng loại để vật nuôi đi lại ĐÚNG BÊN TRONG CHUỒNG của mình!
      const pensByHome = { coop: [], barn: [], chuong_heo: [], pond: [], khu_chan_nuoi: [] };
      for (const inst of instances) {
        if (inst.type in pensByHome) pensByHome[inst.type].push(inst);
      }
      const getPenBox = (inst) => ({
        minX: inst.minX - 0.52, maxX: inst.maxX + 0.52,
        minY: inst.minY - 0.52, maxY: inst.maxY + 0.52,
      });

      // Cập nhật vị trí Nông dân, Thú cưng & Đàn vật nuôi.
      const actors = actorsRef.current;
      const activeFarmers = (p.farmers && p.farmers.length ? p.farmers : [{ name: 'Nông dân An', role: 'trong_trot' }]).slice(0, 10);
      const uCells = unlockedCells();
      const fieldCells = uCells.filter(c => p.structures?.[c.id] === 'field' || p.plots?.[c.id]);
      const pathCells = uCells.filter(c => p.structures?.[c.id] === 'path');
      const allPens = [...pensByHome.coop, ...pensByHome.barn, ...pensByHome.chuong_heo, ...pensByHome.khu_chan_nuoi];

      activeFarmers.forEach((f, idx) => {
        const a = actors.farmers[idx];
        stepActor(a, dt, (act) => {
          let pool = uCells;
          if (f.role === 'trong_trot' && fieldCells.length && Math.random() < 0.72) pool = fieldCells;
          else if (f.role === 'chan_nuoi' && allPens.length && Math.random() < 0.72) {
            const pen = allPens[Math.floor(Math.random() * allPens.length)];
            act.tx = pen.cx + (Math.random() - 0.5) * pen.spanX * 0.8;
            act.ty = pen.cy + (Math.random() - 0.5) * pen.spanY * 0.8;
            return;
          } else if (pathCells.length && Math.random() < 0.55) pool = pathCells;
          const c = pool[Math.floor(Math.random() * pool.length)];
          if (c) { act.tx = c.x + (Math.random() - 0.5); act.ty = c.y + (Math.random() - 0.5); }
        });
      });

      if (p.pet) {
        stepActor(actors.pet, dt, (act) => {
          const lead = actors.farmers[0];
          act.tx = lead.x + (Math.random() - 0.5) * 6;
          act.ty = lead.y + (Math.random() - 0.5) * 6;
        });
      }

      // Di chuyển từng loài vật nuôi ĐÚNG TRONG CHUỒNG MỞ tương ứng (nếu có xây chuồng)
      const landAnimals = ['ga', 'vit', 'bo', 'cuu', 'de', 'heo'];
      for (const species of landAnimals) {
        const count = Math.min(p.animals?.[species] || 0, actors.animals[species].length);
        const homeType = ANIMALS[species]?.home;
        const primaryPens = pensByHome[homeType] || [];
        const fallbackPens = (homeType === 'coop' || homeType === 'barn') ? pensByHome.khu_chan_nuoi : [];
        const targetPens = primaryPens.length ? [...primaryPens, ...fallbackPens] : fallbackPens;
        for (let i = 0; i < count; i++) {
          const a = actors.animals[species][i];
          const assignedPen = targetPens.length ? targetPens[i % targetPens.length] : null;
          const box = assignedPen ? getPenBox(assignedPen) : null;
          stepActor(a, dt, (act) => {
            if (box) {
              act.tx = box.minX + Math.random() * (box.maxX - box.minX);
              act.ty = box.minY + Math.random() * (box.maxY - box.minY);
            } else {
              act.tx = focus.x + (Math.random() - 0.5) * 8;
              act.ty = focus.y + (Math.random() - 0.5) * 8;
            }
          }, box);
        }
      }

      // 5. Xếp lớp chiều sâu đẳng cự (depth sorting chuẩn 2.5D!).
      const ents = [];

      // Cây trang trí ngoài ranh
      for (const d of decor) {
        ents.push({
          depth: d.x - d.y,
          draw: () => {
            const [cx, cy] = toScreen(d.x, d.y);
            if (cx < -s * 5 || cx > W + s * 5 || cy < -s * 6 || cy > H + s * 3) return;
            if (d.kind === 'rock') {
              const u = Math.max(2, s / 7.5) * d.s;
              R(cx - u * 2.2, cy - u * 1.6, u * 4.4, u * 1.6, '#9e927f');
              R(cx - u * 1.5, cy - u * 2.5, u * 2.8, u * 1.0, '#c7bca8');
            } else {
              shadow(cx, cy + s * 0.06, s * 0.8 * d.s);
              drawCachedSprite(d.kind, cx, cy + s * 0.12, Math.max(2, s * 0.21 * d.s), false);
            }
          },
        });
      }

      // Công trình đa ô & Chuồng mở 2 lớp (rào sau ở depth sau, rào trước ở depth trước -> vật nuôi đi GIỮA hai hàng rào!)
      const totalFish = p.animals?.ca || 0;
      const pondCount = Math.max(1, pensByHome.pond.length);
      for (const inst of instances) {
        if (inst.type === 'field' || inst.type === 'path') continue;
        if (inst.type === 'tree') {
          const c = inst.cells[0];
          ents.push({
            depth: c.x - c.y,
            draw: () => {
              const [cx, cy] = toScreen(c.x, c.y);
              if (cx < -s * 4 || cx > W + s * 4 || cy < -s * 6 || cy > H + s * 3) return;
              shadow(cx, cy + s * 0.28, s * 0.9);
              drawCachedSprite('tree', cx, cy + s * 0.42, Math.max(2, s * 0.23), c.h > 0.5);
            },
          });
        } else if (inst.type === 'flower' || inst.type === 'fence') {
          const c = inst.cells[0];
          ents.push({
            depth: c.x - c.y,
            draw: () => {
              const [cx, cy] = toScreen(c.x, c.y);
              if (cx < -s * 4 || cx > W + s * 4 || cy < -s * 4 || cy > H + s * 3) return;
              drawFlatCell(cx, cy, s, inst.type, c, t, hasLantern, isNight);
            },
          });
        } else if (STRUCTURES[inst.type]?.openAir) {
          // Lớp sau: nền chuồng + rào sau + máng ăn/vũng bùn/cỏ khô
          ents.push({
            depth: (inst.minX - 1) - (inst.maxY + 1) + 0.15,
            draw: () => drawOpenPenBack(inst, s, t, Math.ceil(totalFish / pondCount)),
          });
          // Lớp trước: hàng rào mặt trước + cổng gỗ (vẽ đè lên chân vật nuôi khi đi gần rào trước!)
          if (inst.type !== 'pond') {
            ents.push({
              depth: (inst.maxX + 1) - (inst.minY - 1) + 0.35,
              draw: () => drawOpenPenFront(inst, s),
            });
          }
        } else {
          // Nhà ở, xưởng chế biến, nhà kính, chợ, trường, trạm y tế, công viên
          ents.push({
            depth: inst.cx - inst.cy + 0.3,
            draw: () => {
              const [cx, cy] = toScreen(inst.cx, inst.cy);
              if (cx < -s * 8 || cx > W + s * 8 || cy < -s * 9 || cy > H + s * 4) return;
              drawBuilding(inst, s, t + inst.h * 5, isNight);
            },
          });
        }
      }

      // Cây trồng trên từng ô
      for (const c of cells) {
        if (c.i >= unlockedN) continue;
        const plot = p.plots?.[c.id];
        if (!plot) continue;
        ents.push({
          depth: c.x - c.y + 0.08,
          draw: () => {
            const [cx, cy] = toScreen(c.x, c.y);
            if (cx < -s * 4 || cx > W + s * 4 || cy < -s * 5 || cy > H + s * 3) return;
            drawCrop(cx, cy + s * 0.34, s, plot.crop, progress(plot, nowSec, mods.growthSpeed), c.h, t);
          },
        });
      }

      // Vật nuôi (đủ 6 loài trên cạn + cá trong ao!)
      const animalScale = { ga: 0.125, vit: 0.125, heo: 0.145, cuu: 0.15, de: 0.15, bo: 0.17 };
      const animalShadow = { ga: 0.35, vit: 0.35, heo: 0.58, cuu: 0.62, de: 0.56, bo: 0.78 };
      for (const species of landAnimals) {
        const count = Math.min(p.animals?.[species] || 0, actors.animals[species].length);
        for (let i = 0; i < count; i++) {
          const a = actors.animals[species][i];
          ents.push({
            depth: a.x - a.y + 0.12,
            draw: () => {
              const [cx, cy] = toScreen(a.x, a.y);
              if (cx < -s * 4 || cx > W + s * 4 || cy < -s * 4 || cy > H + s * 3) return;
              const hop = a.moving ? Math.abs(Math.sin(a.phase)) * s * 0.08 : (!a.moving && Math.sin(a.phase * 2) > 0.6 ? s * 0.05 : 0);
              shadow(cx, cy + s * 0.06, s * animalShadow[species]);
              drawCachedSprite(species, cx, cy + s * 0.14 - hop, Math.max(1.8, s * animalScale[species]), a.dir < 0);
            },
          });
        }
      }

      // Thú cưng
      if (p.pet && SPRITES[p.pet]) {
        const a = actors.pet;
        ents.push({
          depth: a.x - a.y + 0.14,
          draw: () => {
            const [cx, cy] = toScreen(a.x, a.y);
            const hop = Math.abs(Math.sin(a.phase * 1.2)) * s * (p.pet === 'chim' ? 0.22 : 0.1);
            shadow(cx, cy + s * 0.06, s * 0.36);
            drawCachedSprite(p.pet, cx, cy + s * 0.14 - hop, Math.max(1.8, s * 0.135), a.dir < 0);
          },
        });
      }

      // Đội nông dân pixel
      activeFarmers.forEach((f, idx) => {
        const a = actors.farmers[idx];
        ents.push({
          depth: a.x - a.y + 0.15,
          draw: () => {
            const [cx, cy] = toScreen(a.x, a.y);
            drawFarmer(cx, cy + s * 0.28, s, a, f.role, t, activeFarmers.length <= 6, f.name);
          },
        });
      });

      ents.sort((a, b) => a.depth - b.depth).forEach(e => e.draw());

      // Bướm pastel ban ngày / đom đóm đêm ngắn
      for (const b of butterflies) {
        const bx = b.x + Math.sin(t * 0.7 + b.ph) * 4, by = b.y + Math.cos(t * 0.55 + b.ph) * 3.5;
        const [sx, sy] = toScreen(bx, by);
        const u = Math.max(1.8, s * 0.12);
        if (isNight) {
          ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + b.ph));
          R(sx, sy - s * 0.8 + Math.sin(t * 2 + b.ph) * u * 2, u * 1.4, u * 1.4, '#ffe97a');
        } else {
          const wing = Math.abs(Math.sin(t * 10 + b.ph)) * u;
          ctx.globalAlpha = 0.85;
          R(sx - wing, sy - s * 0.9, wing + u * 0.6, u, b.col);
          R(sx + u * 0.3, sy - s * 0.9, wing + u * 0.6, u, b.col);
        }
      }
      ctx.globalAlpha = 1;

      // Bảng tên nông trại pixel
      if (ownerName) {
        const [sx, sy] = toScreen(focus.x + viewSpan * 0.14, focus.y - viewSpan * 0.28);
        const label = '🏡 ' + ownerName;
        ctx.font = `900 ${clamp(s * 0.58, 12, 22)}px ui-monospace, monospace`;
        const tw = ctx.measureText(label).width + 22, th = clamp(s * 0.9, 24, 36);
        const u = Math.max(2, s / 8.5);
        R(sx - tw * 0.34, sy, u * 1.1, s * 1.05, PAL.trunkDark);
        R(sx + tw * 0.34 - u * 1.1, sy, u * 1.1, s * 1.05, PAL.trunkDark);
        R(sx - tw / 2, sy - th, tw, th, '#a87347');
        R(sx - tw / 2, sy - th, tw, u, '#cfa06d');
        R(sx - tw / 2, sy - u, tw, u, PAL.trunkDark);
        ctx.fillStyle = '#fff8e3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, sx, sy - th / 2 + 1);
      }

      // 6. Highlight chọn hàng loạt + chọn đơn + bóng ma đa ô (2×2 / 3×2) cực trực quan!
      for (const id of (p.selectedCells || [])) {
        const c = cellById.get(id); if (!c) continue;
        const [cx, cy] = toScreen(c.x, c.y);
        diamond(cx, cy, hw, hh, 'rgba(255,183,77,.72)', '#ff8c1a', 2.5);
        ctx.fillStyle = '#7a3b00'; ctx.font = `900 ${Math.max(12, s * 0.5)}px ui-monospace, monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', cx, cy);
      }
      if (p.selectedId && cellById.has(p.selectedId)) {
        const gid = p.structureGroups?.[p.selectedId];
        const selIds = gid ? Object.keys(p.structureGroups).filter(id => p.structureGroups[id] === gid) : [p.selectedId];
        for (const id of selIds) {
          const c = cellById.get(id); if (!c) continue;
          const [cx, cy] = toScreen(c.x, c.y);
          diamond(cx, cy, hw, hh, 'rgba(255,217,77,.24)', '#ffd94d', 2.8);
        }
      }

      const hover = hoverRef.current;
      if (hover && !p.readOnly) {
        if (p.buildTool && p.buildTool !== 'demolish' && p.buildTool !== 'move' && STRUCTURES[p.buildTool]) {
          const fpIds = getStructureFootprint(hover.id, p.buildTool);
          const allOk = fpIds.every(id => {
            const cell = cellById.get(id);
            if (!cell || cell.i >= unlockedN) return false;
            if (p.structures?.[id]) return false;
            if (p.buildTool !== 'field' && p.plots?.[id]) return false;
            return true;
          });
          for (const id of fpIds) {
            const cell = cellById.get(id);
            if (!cell) continue;
            const [cx, cy] = toScreen(cell.x, cell.y);
            diamond(cx, cy, hw, hh, allOk ? 'rgba(116,214,110,.45)' : 'rgba(255,90,77,.42)', allOk ? '#ffffff' : '#ff5247', 2.5);
          }
        } else if (p.buildTool === 'move') {
          const movingType = p.moveFrom ? p.structures?.[p.moveFrom] : null;
          if (movingType) {
            const fpIds = getStructureFootprint(hover.id, movingType);
            const srcGid = p.structureGroups?.[p.moveFrom];
            const ownSet = new Set(srcGid ? Object.keys(p.structureGroups).filter(id => p.structureGroups[id] === srcGid) : [p.moveFrom]);
            const ok = fpIds.every(id => {
              const cell = cellById.get(id);
              return cell && cell.i < unlockedN && (ownSet.has(id) || !p.structures?.[id]) && (movingType === 'field' || !p.plots?.[id]);
            });
            for (const id of fpIds) {
              const cell = cellById.get(id); if (!cell) continue;
              const [cx, cy] = toScreen(cell.x, cell.y);
              diamond(cx, cy, hw, hh, ok ? 'rgba(92,188,245,.45)' : 'rgba(255,90,77,.42)', ok ? '#ffffff' : '#ff5247', 2.5);
            }
          } else {
            const [cx, cy] = toScreen(hover.x, hover.y);
            const hasSt = !!p.structures?.[hover.id];
            diamond(cx, cy, hw, hh, hasSt ? 'rgba(92,188,245,.4)' : 'rgba(255,255,255,.18)', hasSt ? '#ffffff' : '#dddddd', 2.5);
          }
        } else {
          const [cx, cy] = toScreen(hover.x, hover.y);
          const ok = p.buildTool === 'demolish' ? !!p.structures?.[hover.id] : hover.i < unlockedN;
          diamond(cx, cy, hw, hh, ok ? 'rgba(124,201,111,.36)' : 'rgba(255,90,77,.36)', ok ? '#ffffff' : '#ff5247', 2.5);
        }
      }

      // 7. Hiệu ứng hạt pixel & chữ bay.
      fxRef.current = fxRef.current.filter(f => (f.life += dt) < f.max);
      for (const f of fxRef.current) {
        const k = f.life / f.max;
        const [sx, sy] = toScreen(f.x, f.y);
        const rise = (f.vy || 2) * f.life * s;
        ctx.globalAlpha = 1 - k * k;
        if (f.text) {
          ctx.font = `900 ${Math.max(13, s * 0.6)}px ui-monospace, monospace`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(74,53,33,.82)';
          ctx.strokeText(f.text, sx, sy - s * 1.2 - rise);
          ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy - s * 1.2 - rise);
        } else {
          const u = Math.max(2.4, s * 0.12) * (1 - k * 0.4);
          R(sx + (f.vx || 0) * f.life * s - u / 2, sy - s * 0.45 - rise, u, u, f.coin ? '#ffd94d' : f.color);
        }
      }
      ctx.globalAlpha = 1;

      // Phủ màu hoàng hôn / đêm ngắn nhẹ dịu
      if (dusk > 0.03) { ctx.fillStyle = `rgba(255,152,82,${dusk * 0.11})`; ctx.fillRect(0, 0, W, H); }
      if (night > 0.03) { ctx.fillStyle = `rgba(32,46,98,${night * 0.18})`; ctx.fillRect(0, 0, W, H); }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!layout) return null;
  return (
    <div ref={wrapRef} className="farm2d" aria-label="Nông trại pixel trên mảnh vườn thật">
      <canvas ref={canvasRef} />
      <div className="farm2d-controls">
        <button type="button" aria-label="Phóng to" onClick={() => camRef.current.zoomBy?.(1.25)}>＋</button>
        <button type="button" aria-label="Thu nhỏ" onClick={() => camRef.current.zoomBy?.(0.8)}>－</button>
        <button type="button" aria-label="Về giữa vườn" onClick={() => camRef.current.fit?.()}>⌂</button>
      </div>
    </div>
  );
}
