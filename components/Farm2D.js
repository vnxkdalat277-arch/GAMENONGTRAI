'use client';
import { useEffect, useMemo, useRef } from 'react';
import { CROPS, STRUCTURES, progress, gameClock } from '../lib/game';

// Nông trại pixel-art dễ thương trên đúng mảnh vườn thật của người chơi.
// Lấy cảm hứng chung từ phong cách pixel pastel của các game nông trại mã
// nguồn mở, nhưng TOÀN BỘ sprite ở đây tự vẽ nguyên bản bằng mã (hình chữ
// nhật pixel + bảng màu riêng), không sao chép mã hay asset của dự án nào.
// Bố cục vẫn theo ranh vườn thật, ô 2m × 2m; công trình/vùng (zoning) do
// người chơi đặt lên từng ô, vẽ xếp lớp theo chiều sâu đẳng cự.
const ISO_X = 0.8660254; // cos(30°)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

// Bảng màu pastel nguyên bản của game.
const PAL = {
  grassA: '#8fd07a', grassB: '#7fc46c', grassLock: '#5f9e57', grassLockB: '#54914e',
  soil: '#b07a4a', soilDark: '#8a5a33', soilLite: '#c98f5c',
  leaf: '#4da653', leafLite: '#7cc96f', leafDark: '#357a3e', trunk: '#8a5a33', trunkDark: '#6e4525',
  cream: '#fff3d6', outline: '#4a3521',
};

// Sprite pixel vẽ bằng chuỗi ký tự (tự thiết kế cho game này).
const SPRITES = {
  tree: {
    pal: { g: '#5cb85e', G: '#74cf72', l: '#a5e89b', d: '#3e8f47', r: '#ff6b6b', t: '#8a5a33', T: '#6e4525' },
    map: [
      '.....gggggg.....',
      '...ggGGGGGGgg...',
      '..gGllGGGGGGGGg.',
      '.gGllGGGGGGGrdg.',
      '.gGGGGGGGGGGGGg.',
      'ggGGGGGddGGGGggr',
      'gGGrGGGGGGGGGGGg',
      'gGGGGGGddGGGGGGg',
      '.gGGrGGGGGGGGGg.',
      '..ggGGGGGGGGgg..',
      '....gggggggg....',
      '.......tt.......',
      '......tttt......',
      '......tTTt......',
      '......tTTt......',
      '.....ttTTtt.....',
      '....tttttttt....',
    ],
  },
  pine: {
    pal: { g: '#2f7d4f', G: '#3f9e63', l: '#63c184', t: '#7a4a2a', T: '#5e3820' },
    map: [
      '.......gg.......',
      '......gGGg......',
      '.....gGllGg.....',
      '....ggGGGGgg....',
      '...gGllGGGGg....',
      '..ggGGGGGGGGgg..',
      '.gGGGGGGGGGGGGg.',
      'ggGGGGGGGGGGGGgg',
      '.......tt.......',
      '......tttt......',
      '......tTTt......',
      '.....ttTTtt.....',
    ],
  },
  bush: {
    pal: { g: '#5cb85e', G: '#7fd67c', l: '#b5efb0', f: '#ffb7d5' },
    map: [
      '..ggg..ggg..',
      '.gGGg.gGGlg.',
      'gGllGfGGGGg.',
      'gGGGGGGfGGg.',
      '.ggGGGGGGg..',
      '..ggggggg...',
    ],
  },
  chicken: {
    pal: { w: '#ffffff', W: '#f2e3c9', r: '#ff5a5a', o: '#ffb03a', e: '#333333', l: '#e08a2e' },
    map: [
      '....rr......',
      '...rwwr.....',
      '..wwwewo....',
      '.wwwwww.....',
      'wWWwwwwww...',
      'wWWWWwwwww..',
      '.wwwwwwww...',
      '..wwwwww....',
      '...l..l.....',
      '...l..l.....',
    ],
  },
  cow: {
    pal: { w: '#fffaf0', W: '#f2e3c9', b: '#5a4632', p: '#ffb7c9', e: '#333333', h: '#e8d9b0' },
    map: [
      'h..............h',
      '.hh..........hh.',
      '..wwwwwwwwwwww..',
      '.wwwwbbwwwwwwww.',
      '.wewwwwwwwbbwww.',
      'pwwwwwwwwwwwwww.',
      'ppwwwwbbwwwwww..',
      '.wwwwwwwwwwww...',
      '..ww..ww..ww....',
      '..ww..ww..ww....',
      '..bb..bb..bb....',
    ],
  },
};

export default function Farm2D({ farm, plots, structures, buildings, animals, now, selectedId, selectedCells = [], onCell, readOnly, ownerName, buildTool }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { plots, structures: structures || {}, buildings, animals, now, selectedId, selectedCells, onCell, readOnly, farm, buildTool };
  const camRef = useRef({ scale: 24, ox: 0, oy: 0, fitted: false });
  const fxRef = useRef([]);
  const actorsRef = useRef(null);
  const hoverRef = useRef(null);

  const layout = useMemo(() => {
    if (!farm?.cells?.length || !farm.center) return null;
    const mLat = 111320, mLng = 111320 * Math.cos(farm.center.lat * Math.PI / 180);
    const cells = farm.cells.map((c, i) => ({
      ...c, i,
      x: (c.lng - farm.center.lng) * mLng,
      y: (c.lat - farm.center.lat) * mLat,
      h: hash(c.id),
    }));
    const poly = (farm.polygon || []).map(p => ({ x: (p.lng - farm.center.lng) * mLng, y: (p.lat - farm.center.lat) * mLat }));
    const unlocked = cells.slice(0, Math.max(1, farm.unlocked || 50));
    const focus = {
      x: unlocked.reduce((a, c) => a + c.x, 0) / unlocked.length,
      y: unlocked.reduce((a, c) => a + c.y, 0) / unlocked.length,
    };
    const xs = cells.map(c => c.x), ys = cells.map(c => c.y);
    const span = Math.max(24, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const viewSpan = clamp(span * 0.6, 32, 58);
    return { cells, poly, focus, span, viewSpan, bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
  }, [farm?.cells?.length, farm?.center?.lat, farm?.center?.lng]); // eslint-disable-line

  useEffect(() => {
    if (!layout || !canvasRef.current || !wrapRef.current) return;
    const canvas = canvasRef.current, wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');
    const { cells, poly, focus, viewSpan, bounds } = layout;
    const cam = camRef.current;
    // Giữ nguyên camera khi dữ liệu cập nhật âm thầm, không nhảy màn hình.

    let seed = Math.abs(Math.round((farm.center.lat + farm.center.lng) * 10000)) || 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

    // Cây/bụi/đá trang trí quanh ranh vườn thật.
    const decor = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + rnd() * 0.25;
      const r = viewSpan * (0.34 + rnd() * 0.5);
      decor.push({ kind: rnd() < 0.3 ? 'pine' : 'tree', x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.82, s: 0.85 + rnd() * 0.8 });
    }
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, r = viewSpan * (0.3 + rnd() * 0.5);
      decor.push({ kind: rnd() < 0.7 ? 'bush' : 'rock', x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.82, s: 0.7 + rnd() * 0.9 });
    }
    const clouds = Array.from({ length: 7 }, () => ({ x: rnd(), y: 0.04 + rnd() * 0.16, s: 0.8 + rnd() * 1.2, v: 0.004 + rnd() * 0.007 }));
    const stars = Array.from({ length: 90 }, () => ({ x: rnd(), y: rnd() * 0.38, tw: rnd() * 9 }));

    // Nhân vật: nông dân pixel đi dạo + gà/bò pixel quanh sân.
    const unlockedCells = () => cells.slice(0, Math.max(1, propsRef.current.farm?.unlocked || 50));
    const mkActor = (kind, x, y, speed) => ({ kind, x, y, tx: x, ty: y, wait: rnd() * 2, speed, phase: rnd() * 9, dir: 1, moving: false });
    actorsRef.current = {
      farmer: mkActor('farmer', focus.x, focus.y, 2.3),
      flock: [
        ...Array.from({ length: 10 }, () => mkActor('ga', focus.x + (rnd() - 0.5) * 10, focus.y - 4 + (rnd() - 0.5) * 8, 1.15 + rnd() * 0.7)),
        ...Array.from({ length: 5 }, () => mkActor('bo', focus.x - 8 + (rnd() - 0.5) * 9, focus.y + 5 + (rnd() - 0.5) * 7, 0.55 + rnd() * 0.3)),
      ],
    };
    const stepActor = (a, dt, pickTarget) => {
      a.phase += dt * (a.moving ? (a.kind === 'farmer' ? 9 : 7) : 2);
      if (a.wait > 0) { a.wait -= dt; a.moving = false; return; }
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
      if (d < 0.25) { a.moving = false; a.wait = 0.8 + Math.random() * 2.6; pickTarget(a); return; }
      a.moving = true;
      const step = Math.min(d, a.speed * dt);
      a.x += dx / d * step; a.y += dy / d * step;
      const screenDx = (dx + dy); // hướng ngang trên màn hình đẳng cự
      if (Math.abs(screenDx) > 0.05) a.dir = screenDx > 0 ? 1 : -1;
    };
    const farmerTarget = (a) => {
      const p = propsRef.current;
      const paths = unlockedCells().filter(c => p.structures?.[c.id] === 'path');
      const pool = paths.length && Math.random() < 0.65 ? paths : unlockedCells();
      const c = pool[Math.floor(Math.random() * pool.length)];
      if (c) { a.tx = c.x + (Math.random() - 0.5); a.ty = c.y + (Math.random() - 0.5); }
    };
    const animalTarget = (a) => {
      const p = propsRef.current;
      const homeType = a.kind === 'ga' ? 'coop' : 'barn';
      const homeId = Object.keys(p.structures || {}).find(id => p.structures[id] === homeType);
      const home = homeId ? cells.find(c => c.id === homeId) : null;
      const cx = home ? home.x : focus.x + (a.kind === 'ga' ? 4 : -8);
      const cy = home ? home.y : focus.y + (a.kind === 'ga' ? -4 : 5);
      a.tx = cx + (Math.random() - 0.5) * 9;
      a.ty = cy + (Math.random() - 0.5) * 7;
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
      pts.push(iso(focus.x - 10, focus.y + 10));
      pts.push(iso(focus.x + 10, focus.y - 10));
      pts.push(iso(focus.x - 10, focus.y - 10));
      pts.push(iso(focus.x + 10, focus.y + 10));
      const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
      const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
      cam.scale = clamp(Math.min(W / Math.max(10, maxX - minX), H / Math.max(10, (maxY - minY) + 9)) * 1.05, 5, 48);
      cam.ox = W / 2 - (minX + maxX) / 2 * cam.scale;
      cam.oy = H / 2 - (minY + maxY) / 2 * cam.scale + cam.scale * 2.1;
      cam.fitted = true;
    }
    const resize = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1); // pixel mịn nét trên điện thoại
      W = wrap.clientWidth || 800; H = wrap.clientHeight || 520;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false; // pixel sắc nét, không mờ
      if (!cam.fitted) fitView();
    };
    camRef.current.fit = () => { cam.fitted = false; resize(); };
    camRef.current.zoomBy = f => {
      const w0 = toWorld(W / 2, H / 2);
      cam.scale = clamp(cam.scale * f, 4, 64);
      const [ix, iy] = iso(w0.x, w0.y);
      cam.ox = W / 2 - ix * cam.scale; cam.oy = H / 2 - iy * cam.scale;
    };

    // ---- Tương tác: kéo, phóng, chụm, bấm ô ----
    const pointers = new Map();
    let downAt = null, pinchDist = 0;
    const pickCell = (sx, sy) => {
      const w = toWorld(sx, sy);
      let best = null, bestD = 3.2;
      for (const c of cells) {
        const d = Math.hypot(c.x - w.x, c.y - w.y);
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    };
    const spawnFx = (cell) => {
      const p = propsRef.current;
      const plot = p.plots?.[cell.id];
      const ready = plot && progress(plot, p.now) >= 1;
      const colors = p.buildTool ? ['#ffd94d', '#ffb7d5', '#a5e89b', '#fff3d6']
        : ready ? ['#ffd94d', '#ffb300', '#fff3b0', '#7bc96f']
        : plot ? ['#7ec8e3', '#bfe9ff', '#ffffff'] : ['#a67c52', '#7bc96f', '#dff0c8'];
      for (let i = 0; i < (ready || p.buildTool ? 24 : 13); i++) {
        fxRef.current.push({
          x: cell.x + (Math.random() - 0.5) * 1.5, y: cell.y + (Math.random() - 0.5) * 1.5,
          vx: (Math.random() - 0.5) * 2.2, vy: 1.6 + Math.random() * 2.2, life: 0, max: 0.9 + Math.random() * 0.5,
          color: colors[i % colors.length], coin: ready && i % 3 === 0,
        });
      }
      if (ready && plot) fxRef.current.push({ text: `+${CROPS[plot.crop]?.sell || 0} xu`, x: cell.x, y: cell.y, vy: 2.6, life: 0, max: 1.3, color: '#ffdf5e' });
      if (p.buildTool && p.buildTool !== 'demolish' && STRUCTURES[p.buildTool])
        fxRef.current.push({ text: STRUCTURES[p.buildTool].icon + ' ' + STRUCTURES[p.buildTool].name, x: cell.x, y: cell.y, vy: 2.4, life: 0, max: 1.2, color: '#fff3d6' });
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
          if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 14) downAt.moved = true;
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
      cam.scale = clamp(cam.scale * Math.exp(-e.deltaY * 0.0012), 4, 64);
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

    // ---- Vẽ pixel ----
    const R = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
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
    // Vẽ sprite chuỗi ký tự: mỗi ký tự là một ô pixel vuông sắc nét.
    const drawSprite = (spr, cx, baseY, px, flip) => {
      const rows = spr.map, hgt = rows.length, wid = Math.max(...rows.map(r => r.length));
      const x0 = cx - wid * px / 2, y0 = baseY - hgt * px;
      for (let y = 0; y < hgt; y++) {
        const row = rows[y];
        for (let x = 0; x < row.length; x++) {
          const col = spr.pal[row[x]];
          if (!col) continue;
          const dx = flip ? wid - 1 - x : x;
          const bx = x0 + dx * px, by = y0 + y * px, sub = px / 3;
          R(bx, by, px + 0.5, px + 0.5, col);
          // Vi điểm 3x3 trong mỗi pixel: sáng góc trên-trái, tối góc dưới-phải, hạt ngẫu nhiên ổn định.
          ctx.globalAlpha = 0.28; R(bx, by, sub, sub, '#ffffff');
          ctx.globalAlpha = 0.22; R(bx + sub * 2, by + sub * 2, sub, sub, '#26351f');
          const hh = hash(x + ':' + y + ':' + col);
          ctx.globalAlpha = 0.35;
          R(bx + sub * (hh > 0.66 ? 2 : hh > 0.33 ? 1 : 0), by + sub * (hh > 0.5 ? 0 : 2), sub, sub, hh > 0.5 ? '#ffffff' : '#26351f');
          ctx.globalAlpha = 1;
        }
      }
    };
    const shadow = (cx, cy, w) => { ctx.fillStyle = 'rgba(40,70,35,.25)'; ctx.beginPath(); ctx.ellipse(cx, cy, w, w * 0.32, 0, 0, Math.PI * 2); ctx.fill(); };

    // Nhà/công trình pixel: thân, mái bậc thang, cửa, cửa sổ, ống khói, biển hiệu.
    function drawBuilding(cx, baseY, s, kind, t) {
      const conf = {
        house:      { w: 3.6, h: 2.0, roof: 1.5, wall: '#fff3d6', wallD: '#f2ddae', roofC: '#e2604d', roofD: '#c24a38', door: '#8a5a33', sign: '#ffd94d' },
        barn:       { w: 4.0, h: 2.3, roof: 1.6, wall: '#d95f4b', wallD: '#b84a38', roofC: '#8a5a33', roofD: '#6e4525', door: '#fff3d6', sign: '#fff3d6' },
        coop:       { w: 2.4, h: 1.4, roof: 1.0, wall: '#ffe9b8', wallD: '#f2d492', roofC: '#f2a541', roofD: '#d98a2b', door: '#8a5a33', sign: '#ffffff' },
        warehouse:  { w: 3.8, h: 2.2, roof: 1.2, wall: '#d9b380', wallD: '#bd9663', roofC: '#7a8a99', roofD: '#5e6e7d', door: '#6e4525', sign: '#ffd94d' },
        may_xay:    { w: 2.6, h: 2.8, roof: 1.1, wall: '#f2e3c9', wallD: '#d9c49c', roofC: '#7a8a99', roofD: '#5e6e7d', door: '#8a5a33', sign: '#ffd94d' },
        bep:        { w: 3.2, h: 1.9, roof: 1.3, wall: '#ffffff', wallD: '#e8e0cc', roofC: '#3aa79b', roofD: '#2b857b', door: '#8a5a33', sign: '#ffb03a' },
        xuong_rang: { w: 3.4, h: 2.1, roof: 1.3, wall: '#c98f5c', wallD: '#a87347', roofC: '#6e4525', roofD: '#54341c', door: '#54341c', sign: '#ffdf5e' },
        nha_dan: { w: 3.4, h: 2.0, roof: 1.3, wall: '#ffe9b8', wallD: '#f2d492', roofC: '#3aa79b', roofD: '#2b857b', door: '#8a5a33', sign: '#ffd94d' },
        chung_cu: { w: 3.2, h: 3.2, roof: 0.7, wall: '#dbeafe', wallD: '#bfdbfe', roofC: '#64748b', roofD: '#475569', door: '#334155', sign: '#facc15' },
        nha_kinh: { w: 3.6, h: 1.8, roof: 1.2, wall: '#bbf7d0', wallD: '#86efac', roofC: '#22c55e', roofD: '#16a34a', door: '#166534', sign: '#ffffff' },
        cho: { w: 3.8, h: 2.0, roof: 1.1, wall: '#fef3c7', wallD: '#fde68a', roofC: '#f59e0b', roofD: '#d97706', door: '#92400e', sign: '#ef4444' },
        truong: { w: 3.8, h: 2.2, roof: 1.2, wall: '#fff7ed', wallD: '#fed7aa', roofC: '#dc2626', roofD: '#b91c1c', door: '#7c2d12', sign: '#facc15' },
        tram_y_te: { w: 3.4, h: 2.0, roof: 1.0, wall: '#ffffff', wallD: '#e2e8f0', roofC: '#38bdf8', roofD: '#0284c7', door: '#0369a1', sign: '#ef4444' },
        cong_vien: { w: 3.0, h: 1.2, roof: 1.4, wall: '#dcfce7', wallD: '#bbf7d0', roofC: '#ec4899', roofD: '#db2777', door: '#166534', sign: '#facc15' },
        chuong_heo: { w: 2.8, h: 1.5, roof: 1.0, wall: '#fce7f3', wallD: '#fbcfe8', roofC: '#db2777', roofD: '#be185d', door: '#831843', sign: '#ffffff' },
        khu_chan_nuoi: { w: 3.2, h: 1.2, roof: 0.8, wall: '#fef9c3', wallD: '#fde68a', roofC: '#a16207', roofD: '#854d0e', door: '#713f12', sign: '#ffffff' },
      }[kind] || { w: 3.2, h: 2.0, roof: 1.2, wall: '#fff3d6', wallD: '#f2ddae', roofC: '#e2604d', roofD: '#c24a38', door: '#8a5a33', sign: '#ffd94d' };
      const px = Math.max(2, Math.round(s / 7));
      const bw = conf.w * s, bh = conf.h * s, rh = conf.roof * s;
      const x0 = cx - bw / 2, yTop = baseY - bh;
      shadow(cx, baseY + s * 0.08, bw * 0.58);
      // Thân nhà + viền pixel + ván ngang
      R(x0, yTop, bw, bh, conf.wall);
      R(x0, yTop, px, bh, PAL.outline); R(x0 + bw - px, yTop, px, bh, PAL.outline);
      R(x0, baseY - px, bw, px, PAL.outline);
      for (let i = 1; i < 4; i++) R(x0 + px, yTop + bh * i / 4, bw - px * 2, Math.max(1, px / 2), conf.wallD);
      // Mái bậc thang pixel
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const k = i / steps;
        const rw = bw * (1.16 - k * 0.62);
        R(cx - rw / 2, yTop - rh + (rh / steps) * i, rw, rh / steps + 1, i % 2 ? conf.roofD : conf.roofC);
      }
      R(cx - bw * 0.3, yTop - rh - px, bw * 0.6, px, conf.roofD);
      // Ống khói + khói pixel bay (bếp/xưởng/nhà)
      if (['house', 'bep', 'xuong_rang'].includes(kind)) {
        const chx = cx + bw * 0.28, chy = yTop - rh * 0.72;
        R(chx, chy, px * 2.2, rh * 0.55, '#a89a86'); R(chx - px / 2, chy - px, px * 3.2, px, '#8a7a66');
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.35 + i / 3) % 1;
          ctx.globalAlpha = 0.75 * (1 - ph);
          const sz = px * (1.6 + ph * 2.4);
          R(chx + px + Math.sin(t + i * 2) * px - sz / 2, chy - px * 2 - ph * s * 1.1, sz, sz * 0.8, '#ffffff');
        }
        ctx.globalAlpha = 1;
      }
      // Cửa + cửa sổ sáng
      const dw = bw * 0.24, dh = bh * 0.58;
      R(cx - dw / 2, baseY - dh, dw, dh, conf.door);
      R(cx - dw / 2, baseY - dh, dw, px, PAL.outline);
      if (kind === 'barn') { // cửa chữ X trắng
        ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = px;
        ctx.beginPath();
        ctx.moveTo(cx - dw / 2, baseY - dh); ctx.lineTo(cx + dw / 2, baseY);
        ctx.moveTo(cx + dw / 2, baseY - dh); ctx.lineTo(cx - dw / 2, baseY);
        ctx.stroke();
      } else R(cx + dw * 0.22, baseY - dh * 0.5, px, px, '#ffd94d');
      for (const sx of [-1, 1]) {
        const wx = cx + sx * bw * 0.32 - bw * 0.09, wy = yTop + bh * 0.22, ww = bw * 0.18;
        R(wx, wy, ww, ww, '#bfe9ff'); R(wx, wy, ww, px, PAL.outline); R(wx, wy + ww - px, ww, px, PAL.outline);
        R(wx + ww / 2 - px / 2, wy, px, ww, PAL.outline); R(wx, wy + ww / 2 - px / 2, ww, px, PAL.outline);
        R(wx + px, wy + px, ww * 0.3, ww * 0.3, '#ffffff');
      }
      // Biển hiệu tròn pixel trên cửa
      R(cx - px * 1.4, yTop + bh * 0.1, px * 2.8, px * 2.8, conf.sign);
      R(cx - px * 0.6, yTop + bh * 0.1 + px * 0.6, px * 1.2, px * 1.6, kind === 'xuong_rang' ? '#6e4525' : kind === 'coop' ? '#ffb7d5' : '#e2604d');
      // Cánh quạt cối xay gió quay bậc thang
      if (kind === 'may_xay') {
        const hx = cx, hy = yTop - rh * 0.35, bl = s * 1.55;
        for (let i = 0; i < 4; i++) {
          const a = t * 0.9 + i * Math.PI / 2;
          for (let j = 1; j <= 5; j++) {
            const bx = hx + Math.cos(a) * bl * j / 5, by = hy + Math.sin(a) * bl * j / 5;
            R(bx - px * 0.9, by - px * 0.9, px * 1.8, px * 1.8, j === 5 ? '#e2604d' : '#fff3d6');
          }
        }
        R(hx - px, hy - px, px * 2, px * 2, '#8a5a33');
      }
      if (kind === 'coop') { // cầu thang gà + trứng
        for (let i = 0; i < 3; i++) R(cx + bw * 0.18 + i * px * 1.6, baseY - px * (3 - i), px * 2.4, px, '#c98f5c');
        R(cx - bw * 0.42, baseY - px * 1.6, px * 1.6, px * 1.6, '#ffffff');
      }
    }

    // Nông dân pixel dễ thương: mũ rơm, má hồng, chân bước khi đi.
    function drawFarmer(cx, baseY, s, a, t) {
      const px = Math.max(2, Math.round(s / 8));
      const bob = a.moving ? Math.abs(Math.sin(a.phase)) * px * 0.9 : Math.sin(t * 2 + a.phase) * px * 0.25;
      const y = baseY - bob;
      shadow(cx, baseY + px * 0.4, px * 4.2);
      const legSwing = a.moving ? Math.sin(a.phase) : 0;
      // Chân + giày
      R(cx - px * 2 + legSwing * px * 1.1, y - px * 3.4, px * 1.7, px * 3.2, '#4a6fa5');
      R(cx + px * 0.4 - legSwing * px * 1.1, y - px * 3.4, px * 1.7, px * 3.2, '#3d5f8f');
      R(cx - px * 2.3 + legSwing * px * 1.1, y - px * 0.9, px * 2.3, px * 0.9, '#6e4525');
      R(cx + px * 0.2 - legSwing * px * 1.1, y - px * 0.9, px * 2.3, px * 0.9, '#6e4525');
      // Thân áo + yếm
      R(cx - px * 2.6, y - px * 8.2, px * 5.2, px * 5, '#ff8a5c');
      R(cx - px * 2, y - px * 6.4, px * 4, px * 3.2, '#4a6fa5');
      R(cx - px * 0.5, y - px * 5.6, px, px, '#ffd94d');
      // Tay vung theo bước
      const arm = a.moving ? Math.sin(a.phase) * px * 1.2 : 0;
      R(cx - px * 3.8, y - px * 8 + arm, px * 1.5, px * 4, '#ff8a5c');
      R(cx + px * 2.3, y - px * 8 - arm, px * 1.5, px * 4, '#f07a4d');
      R(cx - px * 3.8, y - px * 4.4 + arm, px * 1.5, px * 1.4, '#ffd9b3');
      R(cx + px * 2.3, y - px * 4.4 - arm, px * 1.5, px * 1.4, '#ffd9b3');
      // Đầu, má hồng, mắt, mũ rơm
      R(cx - px * 2.5, y - px * 12.6, px * 5, px * 4.6, '#ffd9b3');
      R(cx - px * 2.5, y - px * 12.6, px * 5, px * 1.1, '#8a5a33');
      const look = a.dir * px * 0.5;
      R(cx - px * 1.5 + look, y - px * 10.6, px * 0.9, px * 1.2, '#333333');
      R(cx + px * 0.8 + look, y - px * 10.6, px * 0.9, px * 1.2, '#333333');
      R(cx - px * 2.3, y - px * 9.4, px * 1.3, px * 0.9, '#ffb7c9');
      R(cx + px * 1.1, y - px * 9.4, px * 1.3, px * 0.9, '#ffb7c9');
      R(cx - px * 0.5 + look, y - px * 9.2, px * 1.1, px * 0.6, '#c25e4a');
      R(cx - px * 4.4, y - px * 13.4, px * 8.8, px * 1.2, '#f2c94c');
      R(cx - px * 2.7, y - px * 15, px * 5.4, px * 1.8, '#ffd94d');
      R(cx - px * 2.7, y - px * 13.6, px * 5.4, px * 0.8, '#e2604d');
    }

    // Cây trồng pixel theo loại và giai đoạn lớn.
    function drawCrop(cx, baseY, s, cropKey, pr, h, t) {
      const px = Math.max(1.6, s / 9);
      const sway = Math.sin(t * 2.2 + h * 20) * px * 0.7;
      const spots = [[-0.42, 0.1], [0, -0.16], [0.42, 0.1], [-0.2, 0.34], [0.22, 0.34]];
      const stage = pr < 0.3 ? 0 : pr < 0.75 ? 1 : 2;
      const grow = 0.45 + pr * 0.75;
      for (const [ox, oy] of spots) {
        const x = cx + ox * s * 1.35 + sway * pr, y = baseY + oy * s * 0.62;
        if (stage === 0) { // mầm hai lá
          R(x - px * 0.4, y - px * 2.2 * grow, px * 0.8, px * 2.2 * grow, PAL.leafDark);
          R(x - px * 1.7, y - px * 3 * grow, px * 1.6, px, PAL.leafLite);
          R(x + px * 0.2, y - px * 3.4 * grow, px * 1.6, px, PAL.leaf);
        } else if (cropKey === 'lua') { // lúa vàng bông trĩu
          const hh = px * 7 * grow;
          for (let i = -1; i <= 1; i++) {
            R(x + i * px * 1.1 - px * 0.35, y - hh, px * 0.7, hh, stage === 2 ? '#d9a83a' : PAL.leaf);
            if (stage === 2) { R(x + i * px * 1.1 - px, y - hh - px * 1.8, px * 2, px * 2.2, '#f2d16b'); R(x + i * px * 1.1 - px * 0.4, y - hh - px * 2.6, px * 0.8, px, '#ffe89b'); }
          }
        } else if (cropKey === 'rau') { // rau lá xòe tròn
          const r = px * 2.6 * grow;
          R(x - r, y - r * 1.15, r * 2, r * 1.3, PAL.leaf);
          R(x - r * 0.72, y - r * 1.55, r * 1.44, r * 0.9, PAL.leafLite);
          R(x - px * 0.5, y - r * 1.7, px, px, '#d8f5c8');
        } else { // cà chua / dâu / cà phê: bụi + quả màu
          const fruit = { ca_chua: '#ff5a4d', dau: '#ff6b9d', ca_phe: '#d64541' }[cropKey] || '#ff5a4d';
          const bushH = (cropKey === 'ca_phe' ? px * 8.5 : px * 6) * grow;
          R(x - px * 0.45, y - bushH * 0.55, px * 0.9, bushH * 0.55, PAL.trunkDark);
          R(x - px * 2.5 * grow, y - bushH, px * 5 * grow, bushH * 0.62, cropKey === 'ca_phe' ? '#2f7d4f' : PAL.leaf);
          R(x - px * 1.9 * grow, y - bushH - px * 1.1 * grow, px * 3.8 * grow, px * 1.6 * grow, PAL.leafLite);
          if (stage === 2) for (const [fx, fy] of [[-1.6, 0.35], [0.4, 0.15], [1.5, 0.5], [-0.4, 0.62]])
            R(x + fx * px * grow - px * 0.65, y - bushH + fy * bushH * 0.6, px * 1.3, px * 1.3, fruit);
          else if (stage === 1) { R(x - px * 1.4, y - bushH * 0.8, px, px, '#ffffff'); R(x + px * 0.8, y - bushH * 0.62, px, px, '#fff3b0'); }
        }
      }
      if (pr >= 1) { // tia lấp lánh pixel khi chín
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.9 + h + i / 3) % 1;
          ctx.globalAlpha = Math.sin(ph * Math.PI);
          const sx = cx + (hash(h + '' + i) - 0.5) * s * 1.7, sy = baseY - s * (0.7 + ph * 0.8);
          R(sx - px, sy, px * 2, px * 0.7, '#ffd94d'); R(sx - px * 0.35, sy - px * 0.7, px * 0.7, px * 2, '#fff3b0');
        }
        ctx.globalAlpha = 1;
      }
    }

    // Công trình phẳng trên ô: ruộng, đường, rào, hoa, ao.
    function drawFlatStructure(cx, cy, s, kind, cell, t) {
      const hw = s * ISO_X * 1.92, hh = s * 0.96;
      const px = Math.max(1.6, s / 9);
      if (kind === 'field') {
        diamond(cx, cy, hw, hh, PAL.soil, PAL.soilDark, 2);
        ctx.save(); diamondPath(cx, cy, hw, hh); ctx.clip();
        for (let i = -3; i <= 3; i++) {
          ctx.strokeStyle = i % 2 ? PAL.soilDark : PAL.soilLite; ctx.lineWidth = px * 1.1;
          ctx.beginPath(); ctx.moveTo(cx - hw, cy + i * hh / 3.2 + hh * 0.5); ctx.lineTo(cx + hw, cy + i * hh / 3.2 - hh * 0.5); ctx.stroke();
        }
        ctx.restore();
        for (const [ox, oy] of [[0, -hh], [hw, 0], [0, hh], [-hw, 0]]) R(cx + ox - px * 0.5, cy + oy - px * 1.6, px, px * 1.8, PAL.trunkDark);
      } else if (kind === 'path') {
        diamond(cx, cy, hw, hh, '#e8d9b0', '#c9b183', 2);
        for (let i = 0; i < 7; i++) {
          const a = hash(cell.id + 'p' + i), b = hash(cell.id + 'q' + i);
          R(cx + (a - 0.5) * hw * 1.25, cy + (b - 0.5) * hh * 1.1, px * 1.7, px * 1.1, i % 2 ? '#d9c49c' : '#f2e3c9');
        }
      } else if (kind === 'pond') {
        diamond(cx, cy, hw, hh, '#7ec8e3', '#4a9ec4', 2);
        diamond(cx, cy, hw * 0.78, hh * 0.78, '#a5dcf2');
        for (let i = 0; i < 4; i++) {
          const ph = (t * 0.25 + hash(cell.id + i)) % 1;
          ctx.globalAlpha = 0.7 * (1 - ph);
          R(cx + (hash(cell.id + 'x' + i) - 0.5) * hw + ph * px * 3, cy + (hash(cell.id + 'y' + i) - 0.5) * hh, px * 2.2, px * 0.6, '#ffffff');
        }
        ctx.globalAlpha = 1;
        R(cx - hw * 0.42, cy + hh * 0.18, px * 2.6, px * 1.4, PAL.leaf); // lá sen
        R(cx - hw * 0.42 + px * 0.7, cy + hh * 0.18 - px * 1.2, px * 1.2, px * 1.2, '#ffb7d5'); // hoa sen
        R(cx + hw * 0.3 + Math.sin(t * 1.6 + cell.h * 9) * px * 1.6, cy - hh * 0.2, px * 1.8, px, '#ff9f43'); // cá
      } else if (kind === 'flower') {
        const cols = ['#ffb7d5', '#ffd94d', '#ff8a5c', '#c39bd3', '#ffffff'];
        for (let i = 0; i < 11; i++) {
          const a = hash(cell.id + 'f' + i), b = hash(cell.id + 'g' + i);
          const x = cx + (a - 0.5) * hw * 1.45, y = cy + (b - 0.5) * hh * 1.25;
          R(x - px * 0.3, y - px * 1.7, px * 0.6, px * 1.7, PAL.leafDark);
          R(x - px * 0.85, y - px * 3, px * 1.7, px * 1.7, cols[i % cols.length]);
          R(x - px * 0.35, y - px * 2.5, px * 0.7, px * 0.7, '#fff3b0');
        }
      } else if (kind === 'fence') {
        const y = cy + hh * 0.28;
        R(cx - hw * 0.82, y - px * 3.4, hw * 1.64, px * 0.9, '#c98f5c');
        R(cx - hw * 0.82, y - px * 1.8, hw * 1.64, px * 0.9, '#b07a4a');
        for (let i = 0; i < 5; i++) {
          const x = cx - hw * 0.82 + i * hw * 0.41;
          R(x - px * 0.55, y - px * 4.6, px * 1.1, px * 4.8, PAL.trunk);
          R(x - px * 0.55, y - px * 5.3, px * 1.1, px * 0.8, PAL.trunkDark);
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

      // Bầu trời bậc thang pastel + sao + mặt trời/trăng pixel + mây pixel.
      const skyCols = night > 0.5 ? ['#2b3a67', '#35477a', '#42558c'] : dusk > 0.4 ? ['#ffd9a0', '#ffc4a3', '#ffe9c9'] : ['#a5dcf2', '#bfe9ff', '#dff6ff'];
      skyCols.forEach((c, i) => R(0, H * i / 3, W, H / 3 + 1, c));
      if (night > 0.1) for (const st of stars) {
        ctx.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + st.tw)));
        R(st.x * W, st.y * H, 3, 3, '#fff3b0');
      }
      ctx.globalAlpha = 1;
      const sunA = Math.PI * clamp(phase / 0.9, 0, 1);
      const sunX = W * (0.12 + 0.76 * clamp(phase / 0.9, 0, 1)), sunY = H * 0.3 - Math.sin(sunA) * H * 0.2;
      const pxSky = Math.max(3, Math.round(s / 6));
      if (night < 0.6) {
        R(sunX - pxSky * 2.4, sunY - pxSky * 2.4, pxSky * 4.8, pxSky * 4.8, '#ffd94d');
        R(sunX - pxSky * 1.7, sunY - pxSky * 1.7, pxSky * 3.4, pxSky * 3.4, '#ffe89b');
      } else {
        R(W * 0.82 - pxSky * 2, H * 0.12 - pxSky * 2, pxSky * 4, pxSky * 4, '#fff3d6');
        R(W * 0.82 - pxSky * 0.4, H * 0.12 - pxSky * 2.2, pxSky * 2.6, pxSky * 4.4, skyCols[0]);
      }
      for (const cl of clouds) {
        const cx = ((cl.x + t * cl.v) % 1.25 - 0.12) * W, cy = cl.y * H, u = pxSky * cl.s;
        ctx.globalAlpha = 0.92 - night * 0.45;
        R(cx, cy, u * 7, u * 1.7, '#ffffff'); R(cx + u * 1.4, cy - u * 1.2, u * 4, u * 1.4, '#ffffff');
        R(cx + u * 0.6, cy + u * 1.5, u * 5.6, u * 0.8, '#e8f4ff');
      }
      ctx.globalAlpha = 1;
      // Đồi xa bậc thang.
      ctx.fillStyle = night > 0.5 ? '#2f5d43' : '#7fc46c';
      ctx.beginPath(); ctx.moveTo(0, H * 0.42);
      for (let x = 0; x <= W; x += 26) ctx.lineTo(x, H * 0.42 - Math.abs(Math.sin(x * 0.008 + 2)) * H * 0.13);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

      // Mặt đất lớn quanh vườn.
      const pad = viewSpan * 0.85;
      const groundPts = [
        [bounds.minX - pad, bounds.maxY + pad], [bounds.maxX + pad, bounds.maxY + pad],
        [bounds.maxX + pad, bounds.minY - pad], [bounds.minX - pad, bounds.minY - pad],
      ].map(([x, y]) => toScreen(x, y));
      ctx.beginPath();
      groundPts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath(); ctx.fillStyle = '#79bd66'; ctx.fill();

      const unlockedN = Math.max(1, p.farm?.unlocked || 50);
      const cellById = new Map(cells.map(c => [c.id, c]));

      // Ô đất theo đúng ranh vườn thật.
      for (const c of cells) {
        const [cx, cy] = toScreen(c.x, c.y);
        if (cx < -s * 3 || cx > W + s * 3 || cy < -s * 3 || cy > H + s * 3) continue;
        const hw = s * ISO_X * 1.92, hh = s * 0.96;
        const unlocked = c.i < unlockedN;
        const plot = p.plots?.[c.id];
        const st = p.structures?.[c.id];
        if (!unlocked) {
          diamond(cx, cy, hw, hh, c.h > 0.5 ? PAL.grassLock : PAL.grassLockB, 'rgba(255,255,255,.14)', 1);
          if (c.h > 0.72) { const u = Math.max(1.6, s / 9); R(cx - u, cy - u * 2.4, u * 0.7, u * 2.4, PAL.leafDark); R(cx + u * 0.4, cy - u * 3, u * 0.7, u * 3, PAL.leaf); }
          continue;
        }
        const checker = (Math.round(c.x / 2) + Math.round(c.y / 2)) % 2 === 0;
        diamond(cx, cy, hw, hh, plot ? PAL.soil : checker ? PAL.grassA : PAL.grassB, 'rgba(255,255,255,.35)', 1);
        if (plot && st !== 'field') {
          ctx.save(); diamondPath(cx, cy, hw, hh); ctx.clip();
          ctx.strokeStyle = PAL.soilDark; ctx.lineWidth = Math.max(1.6, s / 9);
          for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx - hw, cy + i * hh / 2.4 + hh * 0.5); ctx.lineTo(cx + hw, cy + i * hh / 2.4 - hh * 0.5); ctx.stroke(); }
          ctx.restore();
        }
        if (!plot && !st) { // cỏ vi điểm mịn, mỗi ô nhiều hạt pixel nhỏ
          const u = Math.max(1.2, s / 16);
          for (let gi = 0; gi < 9; gi++) {
            const gx = cx + (hash(c.id + 'gx' + gi) - 0.5) * hw * 1.35;
            const gy = cy + (hash(c.id + 'gy' + gi) - 0.5) * hh * 1.2;
            R(gx, gy - u * 2.2, u * 0.8, u * 2.2, gi % 3 ? PAL.leaf : PAL.leafLite);
          }
        }
        if (!plot && !st && c.h > 0.8) { // hoa dại lấm tấm
          const u = Math.max(1.6, s / 10);
          R(cx + (c.h - 0.9) * s * 4, cy - u * 1.6, u * 1.3, u * 1.3, c.h > 0.9 ? '#ffb7d5' : '#fff3b0');
        }
        if (st && ['field', 'path', 'pond'].includes(st)) drawFlatStructure(cx, cy, s, st, c, t);
      }

      // Ranh vườn thật: nét đứt trắng + cờ góc pixel.
      if (poly.length > 2) {
        ctx.beginPath();
        poly.forEach((pt, i) => { const [x, y] = toScreen(pt.x, pt.y); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(74,53,33,.55)'; ctx.lineWidth = 5; ctx.setLineDash([10, 7]); ctx.stroke();
        ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
        const u = Math.max(2, s / 8);
        for (const pt of poly) {
          const [x, y] = toScreen(pt.x, pt.y);
          R(x - u * 0.4, y - u * 4.4, u * 0.8, u * 4.4, PAL.trunkDark);
          R(x + u * 0.4, y - u * 4.4, u * 2.6, u * 1.7, '#ff6b6b');
        }
      }

      // Nhân vật di chuyển.
      const actors = actorsRef.current;
      stepActor(actors.farmer, dt, farmerTarget);
      const gaN = Math.min(p.animals?.ga || 0, 10), boN = Math.min(p.animals?.bo || 0, 5);
      actors.flock.slice(0, gaN + 0).forEach(a => { if (a.kind === 'ga') stepActor(a, dt, animalTarget); });
      actors.flock.filter(a => a.kind === 'bo').slice(0, boN).forEach(a => stepActor(a, dt, animalTarget));

      // Thực thể xếp lớp theo chiều sâu: cây, công trình, cây trồng, vật nuôi, nông dân.
      const ents = [];
      for (const d of decor) ents.push({ depth: d.x - d.y, draw: () => {
        const [cx, cy] = toScreen(d.x, d.y);
        if (cx < -s * 5 || cx > W + s * 5 || cy < -s * 6 || cy > H + s * 3) return;
        if (d.kind === 'rock') {
          const u = Math.max(2, s / 7) * d.s;
          R(cx - u * 2.4, cy - u * 1.8, u * 4.8, u * 1.8, '#a89a86'); R(cx - u * 1.6, cy - u * 2.8, u * 3, u * 1.2, '#c9bda6');
        } else {
          shadow(cx, cy + s * 0.06, s * 0.85 * d.s);
          drawSprite(SPRITES[d.kind], cx, cy + s * 0.1, Math.max(2, s * 0.21 * d.s), false);
        }
      } });
      for (const c of cells) {
        if (c.i >= unlockedN) continue;
        const st = p.structures?.[c.id];
        const plot = p.plots?.[c.id];
        if (!st && !plot) continue;
        ents.push({ depth: c.x - c.y, draw: () => {
          const [cx, cy] = toScreen(c.x, c.y);
          if (cx < -s * 5 || cx > W + s * 5 || cy < -s * 7 || cy > H + s * 3) return;
          if (st === 'tree') { shadow(cx, cy + s * 0.3, s * 0.95); drawSprite(SPRITES.tree, cx, cy + s * 0.42, Math.max(2.2, s * 0.24), c.h > 0.5); }
          else if (st === 'flower' || st === 'fence') drawFlatStructure(cx, cy, s, st, c, t);
          else if (st && !['field', 'path', 'pond'].includes(st)) drawBuilding(cx, cy + s * 0.42, s, st, t + c.h * 5);
          if (plot) drawCrop(cx, cy + s * 0.34, s, plot.crop, progress(plot, nowSec), c.h, t);
        } });
      }
      // Công trình chế biến cũ (mua từ kho trước bản zoning) vẫn hiện ở rìa tây bắc.
      const legacy = ['may_xay', 'bep', 'xuong_rang'].filter(k => p.buildings?.[k] && !Object.values(p.structures || {}).includes(k));
      legacy.forEach((k, i) => {
        const lx = focus.x - viewSpan * 0.3 + i * 5.2, ly = focus.y + viewSpan * 0.3 - i * 5.2;
        ents.push({ depth: lx - ly, draw: () => { const [cx, cy] = toScreen(lx, ly); drawBuilding(cx, cy + s * 0.4, s, k, t + i * 2); } });
      });
      actors.flock.filter(a => a.kind === 'ga').slice(0, gaN).forEach(a => ents.push({ depth: a.x - a.y, draw: () => {
        const [cx, cy] = toScreen(a.x, a.y);
        const peck = !a.moving && Math.sin(a.phase * 2.4) > 0.55 ? s * 0.09 : 0;
        shadow(cx, cy + s * 0.05, s * 0.34);
        drawSprite(SPRITES.chicken, cx, cy + s * 0.12 + peck, Math.max(2, s * 0.11), a.dir < 0);
      } }));
      actors.flock.filter(a => a.kind === 'bo').slice(0, boN).forEach(a => ents.push({ depth: a.x - a.y, draw: () => {
        const [cx, cy] = toScreen(a.x, a.y);
        const graze = !a.moving && Math.sin(a.phase * 1.7) > 0.5 ? s * 0.1 : 0;
        shadow(cx, cy + s * 0.06, s * 0.85);
        drawSprite(SPRITES.cow, cx, cy + s * 0.16 + graze, Math.max(2.2, s * 0.165), a.dir < 0);
      } }));
      ents.push({ depth: actors.farmer.x - actors.farmer.y, draw: () => {
        const [cx, cy] = toScreen(actors.farmer.x, actors.farmer.y);
        drawFarmer(cx, cy + s * 0.3, s, actors.farmer, t);
      } });
      ents.sort((a, b) => a.depth - b.depth).forEach(e => e.draw());

      // Bảng tên nông trại pixel.
      if (ownerName) {
        const [sx, sy] = toScreen(focus.x + viewSpan * 0.16, focus.y - viewSpan * 0.3);
        const label = '🏡 ' + ownerName;
        ctx.font = `900 ${clamp(s * 0.62, 13, 24)}px ui-monospace, monospace`;
        const tw = ctx.measureText(label).width + 26, th = clamp(s * 0.95, 26, 40);
        const u = Math.max(2, s / 8);
        R(sx - tw * 0.34, sy, u * 1.2, s * 1.15, PAL.trunkDark);
        R(sx + tw * 0.34 - u * 1.2, sy, u * 1.2, s * 1.15, PAL.trunkDark);
        R(sx - tw / 2, sy - th, tw, th, '#a87347');
        R(sx - tw / 2, sy - th, tw, u, '#c98f5c'); R(sx - tw / 2, sy - u, tw, u, PAL.trunkDark);
        ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, sx, sy - th / 2 + 1);
      }

      // Ô đang chọn + bóng ma xây dựng (xanh = đặt được, đỏ = chưa được).
      const hw = s * ISO_X * 1.92, hh = s * 0.96;
      for (const id of (p.selectedCells || [])) {
        if (!cellById.has(id)) continue;
        const c = cellById.get(id); const [cx, cy] = toScreen(c.x, c.y);
        diamond(cx, cy, hw, hh, 'rgba(255,183,77,.75)', '#ff8c1a', 3);
        ctx.fillStyle = '#7a3b00'; ctx.font = `900 ${Math.max(13, s * .55)}px ui-monospace, monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', cx, cy);
      }
      if (p.selectedId && cellById.has(p.selectedId)) {
        const c = cellById.get(p.selectedId); const [cx, cy] = toScreen(c.x, c.y);
        diamond(cx, cy, hw, hh, 'rgba(255,217,77,.28)', '#ffd94d', 3);
      }
      const hover = hoverRef.current;
      if (hover && !p.readOnly) {
        const [cx, cy] = toScreen(hover.x, hover.y);
        let ok = hover.i < unlockedN;
        if (p.buildTool === 'demolish') ok = !!p.structures?.[hover.id];
        else if (p.buildTool) ok = ok && !p.structures?.[hover.id] && !p.plots?.[hover.id];
        diamond(cx, cy, hw, hh, ok ? 'rgba(124,201,111,.4)' : 'rgba(255,90,77,.38)', ok ? '#ffffff' : '#ff5a4d', 3);
        if (p.buildTool && p.buildTool !== 'demolish' && ok) {
          ctx.globalAlpha = 0.55;
          if (p.buildTool === 'tree') drawSprite(SPRITES.tree, cx, cy + s * 0.42, Math.max(2.2, s * 0.24), false);
          else if (['field', 'path', 'pond', 'flower', 'fence'].includes(p.buildTool)) drawFlatStructure(cx, cy, s, p.buildTool, hover, t);
          else drawBuilding(cx, cy + s * 0.42, s, p.buildTool, t);
          ctx.globalAlpha = 1;
        }
      }

      // Hiệu ứng hạt pixel vuông + chữ bay.
      fxRef.current = fxRef.current.filter(f => (f.life += dt) < f.max);
      for (const f of fxRef.current) {
        const k = f.life / f.max;
        const [sx, sy] = toScreen(f.x, f.y);
        const rise = (f.vy || 2) * f.life * s;
        ctx.globalAlpha = 1 - k * k;
        if (f.text) {
          ctx.font = `900 ${Math.max(14, s * 0.66)}px ui-monospace, monospace`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(74,53,33,.8)';
          ctx.strokeText(f.text, sx, sy - s * 1.25 - rise);
          ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy - s * 1.25 - rise);
        } else {
          const u = Math.max(2.5, s * 0.13) * (1 - k * 0.4);
          R(sx + (f.vx || 0) * f.life * s - u / 2, sy - s * 0.5 - rise, u, u, f.coin ? '#ffd94d' : f.color);
          if (f.coin) R(sx + (f.vx || 0) * f.life * s - u / 4, sy - s * 0.5 - rise + u / 4, u / 2, u / 2, '#ffb300');
        }
      }
      ctx.globalAlpha = 1;

      // Phủ hoàng hôn/đêm ngắn của nhịp ngày game.
      if (dusk > 0.03) { ctx.fillStyle = `rgba(255,150,80,${dusk * 0.1})`; ctx.fillRect(0, 0, W, H); }
      if (night > 0.03) { ctx.fillStyle = `rgba(35,50,105,${night * 0.16})`; ctx.fillRect(0, 0, W, H); }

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
