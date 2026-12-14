'use client';
import { useEffect, useMemo, useRef } from 'react';
import { CROPS, progress, gameClock } from '../lib/game';

// Nông trại 2D đẳng cự vẽ bằng Canvas trên đúng mảnh vườn thật:
// hình dáng khoanh vùng là bố cục game, ô đất 2m × 2m theo lưới thật.
// Cảnh chạy nhịp ngày game riêng (6 phút một ngày, phần lớn sáng đẹp),
// không đồng bộ giờ hay thời tiết thật. Mọi họa tiết tự vẽ bằng Canvas.
const ISO_X = 0.8660254; // cos(30°)
const TILE = 256;
const lonToPx = (lon, z) => ((lon + 180) / 360) * 2 ** z * TILE;
const latToPx = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z * TILE; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

// Ảnh vệ tinh thật của đúng mảnh vườn làm mặt đất dưới nông trại 2D.
async function satelliteImage(polygon, center) {
  const lats = polygon.map(p => p.lat), lngs = polygon.map(p => p.lng);
  const padLat = Math.max(0.0004, (Math.max(...lats) - Math.min(...lats)) * 0.5);
  const padLng = Math.max(0.0004, (Math.max(...lngs) - Math.min(...lngs)) * 0.5);
  const bbox = { north: Math.max(...lats) + padLat, south: Math.min(...lats) - padLat, east: Math.max(...lngs) + padLng, west: Math.min(...lngs) - padLng };
  let zoom = 19;
  while (zoom > 15 && lonToPx(bbox.east, zoom) - lonToPx(bbox.west, zoom) > 1800) zoom--;
  const x0 = lonToPx(bbox.west, zoom), x1 = lonToPx(bbox.east, zoom);
  const y0 = latToPx(bbox.north, zoom), y1 = latToPx(bbox.south, zoom);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(x1 - x0)); canvas.height = Math.max(2, Math.round(y1 - y0));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5d7a43'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  let loaded = 0;
  const jobs = [];
  for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++)
    for (let ty = Math.floor(y0 / TILE); ty <= Math.floor(y1 / TILE); ty++)
      jobs.push(new Promise(res => {
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => { ctx.drawImage(img, tx * TILE - x0, ty * TILE - y0); loaded++; res(); };
        img.onerror = () => res();
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      }));
  await Promise.all(jobs);
  const mLat = 111320, mLng = 111320 * Math.cos(center.lat * Math.PI / 180);
  return {
    canvas, loaded,
    west: (bbox.west - center.lng) * mLng, east: (bbox.east - center.lng) * mLng,
    south: (bbox.south - center.lat) * mLat, north: (bbox.north - center.lat) * mLat,
  };
}

export default function Farm2D({ farm, plots, buildings, animals, now, selectedId, onCell, readOnly, ownerName }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { plots, buildings, animals, now, selectedId, onCell, readOnly, farm };
  const camRef = useRef({ scale: 24, ox: 0, oy: 0, fitted: false });
  const fxRef = useRef([]); // hiệu ứng hạt: thu hoạch, gieo, tưới, xu bay
  const flockRef = useRef([]);
  const satRef = useRef(null);
  const hoverRef = useRef(null);

  const layout = useMemo(() => {
    if (!farm?.cells?.length || !farm.center) return null;
    const mLat = 111320, mLng = 111320 * Math.cos(farm.center.lat * Math.PI / 180);
    const cells = farm.cells.map((c, i) => ({
      ...c, i,
      x: (c.lng - farm.center.lng) * mLng,   // mét về phía đông
      y: (c.lat - farm.center.lat) * mLat,   // mét về phía bắc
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
    const viewSpan = clamp(span * 0.6, 32, 58); // vườn rất rộng vẫn giữ nhà/ao/ruộng trong một khung chơi
    return { cells, poly, focus, span, viewSpan, bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
  }, [farm]);

  // Tải ảnh vệ tinh thật của mảnh vườn.
  useEffect(() => {
    satRef.current = null;
    if (!farm?.polygon?.length || !farm.center) return;
    let alive = true;
    satelliteImage(farm.polygon, farm.center).then(s => { if (alive && s.loaded > 0) satRef.current = s; }).catch(() => {});
    return () => { alive = false; };
  }, [farm?.center?.lat, farm?.center?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!layout || !canvasRef.current || !wrapRef.current) return;
    const canvas = canvasRef.current, wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');
    const { cells, poly, focus, viewSpan, bounds } = layout;
    const cam = camRef.current;
    cam.fitted = false;

    // Vật nuôi đi lại quanh sân.
    let seed = Math.abs(Math.round((farm.center.lat + farm.center.lng) * 10000)) || 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    flockRef.current = [
      ...Array.from({ length: 30 }, () => ({ kind: 'ga', x: focus.x + (rnd() - 0.5) * viewSpan * 0.5, y: focus.y - viewSpan * 0.12 + (rnd() - 0.5) * viewSpan * 0.4, tx: 0, ty: 0, wait: rnd() * 3, speed: 1.1 + rnd() * 0.8, phase: rnd() * 9, dir: 1 })),
      ...Array.from({ length: 12 }, () => ({ kind: 'bo', x: focus.x - viewSpan * 0.3 + (rnd() - 0.5) * viewSpan * 0.4, y: focus.y + viewSpan * 0.18 + (rnd() - 0.5) * viewSpan * 0.3, tx: 0, ty: 0, wait: rnd() * 4, speed: 0.5 + rnd() * 0.35, phase: rnd() * 9, dir: 1 })),
    ];
    flockRef.current.forEach(a => { a.tx = a.x; a.ty = a.y; });

    const trees = [];
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + rnd() * 0.3;
      const r = viewSpan * (0.52 + rnd() * 0.4);
      trees.push({ x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.8, s: 0.8 + rnd() * 0.9, h: rnd() });
    }
    const bushes = [];
    for (let i = 0; i < 22; i++) {
      const a = rnd() * Math.PI * 2;
      const r = viewSpan * (0.46 + rnd() * 0.42);
      bushes.push({ x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.8, s: 0.7 + rnd() * 0.8, h: rnd() });
    }
    const rocks = [];
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const r = viewSpan * (0.44 + rnd() * 0.45);
      rocks.push({ x: focus.x + Math.cos(a) * r, y: focus.y + Math.sin(a) * r * 0.8, s: 0.6 + rnd() * 0.9, h: rnd() });
    }
    const clouds = Array.from({ length: 7 }, () => ({ x: rnd(), y: 0.03 + rnd() * 0.15, s: 0.7 + rnd() * 1.1, v: 0.004 + rnd() * 0.007 }));
    const stars = Array.from({ length: 110 }, () => ({ x: rnd(), y: rnd() * 0.4, r: 0.6 + rnd() * 1.4, tw: rnd() * 9 }));

    let W = 800, H = 520, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = wrap.clientWidth || 800; H = wrap.clientHeight || 520;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      if (!cam.fitted) fitView();
    };
    const iso = (x, y) => [(x + y) * ISO_X, (x - y) * 0.5]; // đơn vị mét đẳng cự
    const toScreen = (x, y) => { const [ix, iy] = iso(x, y); return [cam.ox + ix * cam.scale, cam.oy + iy * cam.scale]; };
    const toWorld = (sx, sy) => {
      const u = (sx - cam.ox) / cam.scale / ISO_X; // x + y
      const v = (sy - cam.oy) / cam.scale / 0.5;   // x - y
      return { x: (u + v) / 2, y: (u - v) / 2 };
    };
    function fitView() {
      const unlocked = cells.slice(0, Math.max(1, propsRef.current.farm?.unlocked || 50));
      const pts = unlocked.map(c => iso(c.x, c.y));
      // Chừa chỗ cho hàng nhà phía tây bắc (rộng theo số công trình) và ao.
      const nBuild = 2 + ['may_xay', 'bep', 'xuong_rang'].filter(k => propsRef.current.buildings?.[k]).length;
      const rowHalf = viewSpan * (0.1 + nBuild * 0.085);
      const rowY0 = viewSpan * 0.24;
      pts.push(iso(focus.x - rowY0 - rowHalf, focus.y + rowY0 - rowHalf));
      pts.push(iso(focus.x - rowY0 + rowHalf, focus.y + rowY0 + rowHalf));
      pts.push(iso(focus.x + viewSpan * 0.3, focus.y - viewSpan * 0.26));
      pts.push(iso(focus.x - viewSpan * 0.3, focus.y - viewSpan * 0.22));
      const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
      const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
      cam.scale = clamp(Math.min(W / Math.max(10, maxX - minX), H / Math.max(10, (maxY - minY) + 10.5)) * 1.04, 5, 48);
      cam.ox = W / 2 - (minX + maxX) / 2 * cam.scale;
      cam.oy = H / 2 - (minY + maxY) / 2 * cam.scale + cam.scale * 3.7;
      cam.fitted = true;
    }
    camRef.current.fit = () => { cam.fitted = false; resize(); };
    camRef.current.zoomBy = f => {
      const cx = W / 2, cy = H / 2;
      const w0 = toWorld(cx, cy);
      cam.scale = clamp(cam.scale * f, 4, 60);
      const [ix, iy] = iso(w0.x, w0.y);
      cam.ox = cx - ix * cam.scale; cam.oy = cy - iy * cam.scale;
    };

    // ---- Tương tác: kéo cảnh, lăn chuột phóng, chụm hai ngón, bấm ô ----
    const pointers = new Map();
    let downAt = null, pinchDist = 0;
    const pickCell = (sx, sy) => {
      const w = toWorld(sx, sy);
      let best = null, bestD = 1.9;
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
      const colors = ready ? ['#ffd94d', '#ffb300', '#fff3b0', '#7bc96f'] : plot ? ['#7ec8e3', '#bfe9ff', '#ffffff'] : ['#a67c52', '#7bc96f', '#dff0c8'];
      for (let i = 0; i < (ready ? 26 : 14); i++) {
        fxRef.current.push({
          x: cell.x + (Math.random() - 0.5) * 1.4, y: cell.y + (Math.random() - 0.5) * 1.4,
          vx: (Math.random() - 0.5) * 2.4, vy: 1.6 + Math.random() * 2.2, life: 0, max: 0.9 + Math.random() * 0.5,
          color: colors[i % colors.length], coin: ready && i % 3 === 0,
        });
      }
      if (ready && plot) fxRef.current.push({ text: `+${CROPS[plot.crop]?.sell || 0} xu`, x: cell.x, y: cell.y, vy: 2.6, life: 0, max: 1.3, color: '#ffdf5e' });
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
          if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) downAt.moved = true;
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
      if (downAt && !downAt.moved && Date.now() - downAt.t < 600 && !propsRef.current.readOnly) {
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
      cam.scale = clamp(cam.scale * Math.exp(-e.deltaY * 0.0012), 4, 60);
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

    // ---- Vẽ ----
    const diamond = (cx, cy, s, fill, stroke) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.5); ctx.lineTo(cx + s * ISO_X, cy); ctx.lineTo(cx, cy + s * 0.5); ctx.lineTo(cx - s * ISO_X, cy);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    };
    const ellipse = (cx, cy, rx, ry, fill) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
    const circle = (cx, cy, r, fill) => ellipse(cx, cy, r, r, fill);

    // ---- Họa tiết dùng chung: lá có gân, hoa, quả bóng ----
    const rellipse = (cx, cy, rx, ry, rot, fill) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
    function leaf(x, y, len, wid, ang, color) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,240,.45)'; ctx.lineWidth = Math.max(0.7, wid * 0.14);
      ctx.beginPath(); ctx.moveTo(len * 0.06, 0); ctx.quadraticCurveTo(len * 0.5, -wid * 0.12, len * 0.94, 0); ctx.stroke();
      ctx.restore();
    }
    function flower(x, y, r, petal, center) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        rellipse(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.62, r * 0.42, a, petal);
      }
      circle(x, y, r * 0.42, center);
      circle(x - r * 0.12, y - r * 0.12, r * 0.16, 'rgba(255,255,255,.7)');
    }
    function berry(x, y, r, color) {
      circle(x + r * 0.18, y + r * 0.28, r * 0.92, 'rgba(60,30,10,.22)');
      circle(x, y, r, color);
      rellipse(x - r * 0.34, y - r * 0.38, r * 0.34, r * 0.22, -0.6, 'rgba(255,255,255,.75)');
    }
    function stem(x1, y1, x2, y2, bend, w, color) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + bend, (y1 + y2) / 2, x2, y2); ctx.stroke();
    }

    // Cây trồng vẽ chi tiết theo loài và giai đoạn lớn.
    function drawCrop(cx, cy, u, plot, p, t, h) {
      const sway = Math.sin(t * 1.8 + h * 20) * u * 0.03 * (0.4 + p);
      const base = cy + u * 0.1;
      ellipse(cx + u * 0.08, base + u * 0.05, u * 0.52, u * 0.16, 'rgba(50,35,15,.28)');

      const sprout = (x, y, sc) => {
        stem(x, y, x + sway * sc, y - u * 0.34 * sc, sway * 0.4, Math.max(1.4, u * 0.045 * sc), '#4e9b47');
        leaf(x + sway * sc, y - u * 0.3 * sc, u * 0.3 * sc, u * 0.13 * sc, Math.PI + 0.55, '#69b95c');
        leaf(x + sway * sc, y - u * 0.34 * sc, u * 0.32 * sc, u * 0.14 * sc, -0.5, '#7cc96e');
        circle(x + sway * sc, y - u * 0.4 * sc, u * 0.07 * sc, '#a8d97a');
      };
      if (p < 0.14) {
        sprout(cx - u * 0.3, base, 0.85); sprout(cx + u * 0.05, base + u * 0.06, 1.05); sprout(cx + u * 0.36, base - u * 0.02, 0.8);
        return;
      }
      const grow = 0.5 + p * 0.62;

      if (plot.crop === 'rau') {
        // Bụi rau xòe rosette: lá ngoài sẫm, lá trong non, gân lá rõ.
        const rosette = (x, y, sc, hh) => {
          const rings = [
            { n: 8, len: 0.46, col: '#3e8a44', lift: 0.1 },
            { n: 7, len: 0.42, col: '#58b368', lift: 0.2 },
            { n: 5, len: 0.3, col: '#7fd08a', lift: 0.32 },
          ];
          rings.forEach((ring, ri) => {
            for (let i = 0; i < ring.n; i++) {
              const a = (i / ring.n) * Math.PI * 2 + hh * 4 + ri * 0.45;
              const ang = Math.atan2(Math.sin(a) * 0.55 - ring.lift, Math.cos(a));
              leaf(x + sway * 0.4, y - u * 0.06 * sc - ri * u * 0.05 * sc, u * ring.len * sc * grow, u * 0.23 * sc * grow, ang, ring.col);
            }
          });
          circle(x + sway * 0.4, y - u * 0.2 * sc * grow, u * 0.15 * sc * grow, '#a5dd8f');
          circle(x + sway * 0.4 - u * 0.05 * sc, y - u * 0.26 * sc * grow, u * 0.08 * sc * grow, '#c4ecae');
          if (plot.watered) for (let i = 0; i < 3; i++)
            circle(x + Math.cos(hh * 9 + i * 2.2) * u * 0.3 * sc, y - u * 0.16 * sc, Math.max(1.2, u * 0.035), 'rgba(190,230,255,.9)');
        };
        rosette(cx - u * 0.42, base - u * 0.08, 0.78, h);
        rosette(cx + u * 0.4, base - u * 0.1, 0.82, h + 0.37);
        rosette(cx, base + u * 0.12, 1, h + 0.71);
        return;
      }

      if (plot.crop === 'lua') {
        // Khóm lúa nhiều nhánh: lá dài cong, bông trĩu hạt khi chín.
        const gold = clamp((p - 0.55) / 0.45, 0, 1);
        const stemCol = mix('#5d9b45', '#c9a83c', gold);
        const leafCol = mix('#6fae4c', '#d9b84a', gold * 0.8);
        for (let i = 0; i < 9; i++) {
          const bx = cx + (i - 4) * u * 0.17 + Math.sin(h * 30 + i) * u * 0.04;
          const tall = u * (0.62 + p * 0.72) * (1 - Math.abs(i - 4) * 0.045);
          const lean = (i - 4) * u * 0.055 + sway;
          stem(bx, base, bx + lean, base - tall, lean * 0.35, Math.max(1.3, u * 0.038), stemCol);
          leaf(bx, base - tall * 0.42, u * 0.52 * grow, u * 0.055, -0.5 - (i % 3) * 0.22 + sway * 0.4, leafCol);
          leaf(bx, base - tall * 0.62, u * 0.46 * grow, u * 0.05, Math.PI + 0.55 + (i % 2) * 0.25, mix(leafCol, '#3e7d35', 0.3));
          if (p > 0.48) {
            // Bông lúa rủ: trục cong + hạt xếp hai hàng + râu.
            const tx = bx + lean, ty = base - tall;
            const droop = u * 0.34 * clamp((p - 0.48) * 2.4, 0.3, 1);
            ctx.strokeStyle = stemCol; ctx.lineWidth = Math.max(1, u * 0.026);
            ctx.beginPath(); ctx.moveTo(tx, ty);
            ctx.quadraticCurveTo(tx + u * 0.1, ty + droop * 0.4, tx + u * 0.16, ty + droop); ctx.stroke();
            const grains = 7;
            for (let k = 0; k < grains; k++) {
              const f = k / (grains - 1);
              const gx = tx + u * 0.16 * f * f + u * 0.05 * f, gy = ty + droop * f;
              const gc = mix('#a8c66a', '#f2d16b', gold);
              rellipse(gx - u * 0.055, gy, u * 0.05, u * 0.095, 0.5, gc);
              rellipse(gx + u * 0.055, gy + u * 0.03, u * 0.05, u * 0.095, -0.5, mix(gc, '#fff3b0', 0.35));
              if (p > 0.75) {
                ctx.strokeStyle = 'rgba(230,205,130,.8)'; ctx.lineWidth = 0.8;
                ctx.beginPath(); ctx.moveTo(gx, gy - u * 0.06); ctx.lineTo(gx + u * 0.05, gy - u * 0.2); ctx.stroke();
              }
            }
          }
        }
        return;
      }

      if (plot.crop === 'dau') {
        // Dâu tây thấp: lá ba thùy, hoa trắng, quả đỏ chấm hạt, ngó bò.
        const plant = (x, y, sc, hh) => {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + hh * 5;
            const lx = x + Math.cos(a) * u * 0.34 * sc * grow + sway * 0.4;
            const ly = y - u * 0.16 * sc * grow - Math.abs(Math.sin(a)) * u * 0.14 * sc * grow;
            stem(x, y, lx, ly, u * 0.04, Math.max(1.1, u * 0.03 * sc), '#4e8a4a');
            for (let k = -1; k <= 1; k++)
              leaf(lx, ly, u * 0.3 * sc * grow, u * 0.15 * sc * grow, a + k * 0.75 + (Math.sin(a) > 0 ? 0.5 : -0.2), k === 0 ? '#45a04e' : '#35803e');
          }
          if (p > 0.34 && p < 0.85) flower(x + u * 0.22 * sc, y - u * 0.34 * sc * grow, u * 0.11 * sc, '#ffffff', '#ffd94d');
          if (p > 0.55) {
            const n = 3 + Math.round(p * 3);
            for (let i = 0; i < n; i++) {
              const a = hh * 17 + i * 2.5;
              const fx = x + Math.cos(a) * u * 0.36 * sc * grow, fy = y - u * 0.1 * sc - Math.abs(Math.sin(a)) * u * 0.18 * sc * grow;
              const r = u * (0.075 + (p - 0.55) * 0.13) * sc;
              berry(fx, fy, r, mix('#f2a7b8', '#e5486c', clamp((p - 0.55) * 2.4, 0, 1)));
              for (let d = 0; d < 4; d++) circle(fx + Math.cos(d * 1.7 + hh) * r * 0.45, fy + Math.sin(d * 1.7) * r * 0.45, Math.max(0.7, r * 0.13), 'rgba(255,240,200,.9)');
              leaf(fx, fy - r * 0.8, r * 1.1, r * 0.4, -Math.PI / 2 + 0.5, '#3e8a44');
              leaf(fx, fy - r * 0.8, r * 1.1, r * 0.4, -Math.PI / 2 - 0.5, '#35803e');
            }
          }
        };
        // Ngó dâu bò sang bên.
        ctx.strokeStyle = '#7a9b4a'; ctx.lineWidth = Math.max(1.1, u * 0.028); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - u * 0.3, base);
        ctx.quadraticCurveTo(cx + u * 0.2, base + u * 0.22, cx + u * 0.62, base + u * 0.1); ctx.stroke();
        plant(cx - u * 0.36, base - u * 0.06, 0.85, h);
        plant(cx + u * 0.34, base - u * 0.08, 0.9, h + 0.43);
        plant(cx, base + u * 0.14, 1.05, h + 0.79);
        return;
      }

      if (plot.crop === 'ca_chua') {
        // Cà chua leo cọc: lá kép răng cưa, hoa vàng sao, quả chín dần.
        const plant = (x, y, sc, hh) => {
          const topY = y - u * 1.35 * sc * grow;
          ctx.strokeStyle = '#8a6d45'; ctx.lineWidth = Math.max(2, u * 0.055 * sc); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x + u * 0.1 * sc, y + u * 0.04); ctx.lineTo(x + u * 0.06 * sc + sway * 0.3, topY - u * 0.12 * sc); ctx.stroke();
          stem(x, y, x + sway, topY, u * 0.08 * sc, Math.max(2, u * 0.06 * sc), '#4e7d35');
          const tiers = 4;
          for (let i = 0; i < tiers; i++) {
            const f = 0.24 + i * 0.22;
            const ty = y - u * 1.35 * sc * grow * f;
            const tx = x + sway * f;
            // Dây buộc vào cọc.
            ctx.strokeStyle = 'rgba(190,160,110,.9)'; ctx.lineWidth = Math.max(1, u * 0.025);
            ctx.beginPath(); ctx.moveTo(tx - u * 0.07 * sc, ty); ctx.lineTo(tx + u * 0.13 * sc, ty - u * 0.03 * sc); ctx.stroke();
            for (const dir of [-1, 1]) {
              if (i === tiers - 1 && dir > 0) continue;
              const ex2 = tx + dir * u * 0.44 * sc * grow, ey2 = ty - u * 0.16 * sc * grow;
              stem(tx, ty, ex2, ey2, dir * u * 0.05, Math.max(1.2, u * 0.035 * sc), '#4e7d35');
              // Lá kép: cuống + lá chét hai bên.
              for (let k = 1; k <= 4; k++) {
                const ff = k / 4;
                const lx = tx + (ex2 - tx) * ff, ly = ty + (ey2 - ty) * ff;
                leaf(lx, ly, u * 0.24 * sc * grow, u * 0.1 * sc * grow, dir > 0 ? -0.85 : Math.PI + 0.85, '#4e9b47');
                leaf(lx, ly, u * 0.22 * sc * grow, u * 0.09 * sc * grow, dir > 0 ? 0.35 : Math.PI - 0.35, '#3e8a44');
              }
              leaf(ex2, ey2, u * 0.28 * sc * grow, u * 0.11 * sc * grow, dir > 0 ? -0.35 : Math.PI + 0.35, '#58b368');
            }
          }
          if (p > 0.4 && p < 0.85) {
            flower(x - u * 0.34 * sc, y - u * 0.95 * sc * grow, u * 0.1 * sc, '#ffd94d', '#e8a13c');
            flower(x + u * 0.3 * sc, y - u * 1.18 * sc * grow, u * 0.09 * sc, '#ffe066', '#e8a13c');
          }
          if (p > 0.52) {
            const ripe = clamp((p - 0.52) / 0.48, 0, 1);
            const spots = [[-0.36, 0.52], [0.34, 0.66], [-0.2, 0.86], [0.24, 1.0], [0, 0.36], [-0.42, 1.05]];
            const n = 2 + Math.round(ripe * 4);
            for (let i = 0; i < n; i++) {
              const [dx, dy] = spots[i];
              const fx = x + dx * u * sc + sway * dy, fy = y - dy * u * sc * grow;
              const r = u * (0.1 + ripe * 0.075) * sc;
              const col = i % 3 === 2 ? mix('#8fbf5a', '#f2a33c', ripe) : mix('#8fbf5a', '#e23b2e', ripe);
              stem(fx, fy - r * 1.5, fx, fy - r * 0.7, 0, Math.max(1, u * 0.025), '#4e7d35');
              berry(fx, fy, r, col);
              for (let k = 0; k < 5; k++) {
                const a = -Math.PI / 2 + (k - 2) * 0.55;
                leaf(fx, fy - r * 0.82, r * 0.85, r * 0.28, a, '#3e7d35');
              }
            }
          }
        };
        plant(cx - u * 0.34, base - u * 0.04, 0.88, h);
        plant(cx + u * 0.36, base + u * 0.08, 1, h + 0.5);
        return;
      }

      // Cà phê: thân gỗ phân cành tầng, lá bóng dài, hoa trắng, chùm quả.
      const sc = 1.05;
      const topY = base - u * 1.5 * grow;
      ctx.fillStyle = '#6e4a26';
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.09, base); ctx.lineTo(cx - u * 0.045 + sway * 0.4, topY + u * 0.5 * grow);
      ctx.lineTo(cx + u * 0.045 + sway * 0.4, topY + u * 0.5 * grow); ctx.lineTo(cx + u * 0.09, base);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,38,16,.55)'; ctx.lineWidth = Math.max(1, u * 0.02);
      ctx.beginPath(); ctx.moveTo(cx - u * 0.03, base - u * 0.06); ctx.lineTo(cx - u * 0.01 + sway * 0.3, topY + u * 0.62 * grow); ctx.stroke();
      const tiers = 4;
      for (let i = 0; i < tiers; i++) {
        const f = i / (tiers - 1);
        const ty = base - u * (0.5 + f * 0.95) * grow;
        const tx = cx + sway * (0.4 + f * 0.6);
        const reach = u * (0.64 - f * 0.24) * grow;
        for (const dir of [-1, 1]) {
          const ex2 = tx + dir * reach, ey2 = ty - u * 0.14 * grow;
          stem(tx, ty, ex2, ey2, dir * u * 0.04, Math.max(1.4, u * 0.04), '#5d4037');
          for (let k = 1; k <= 5; k++) {
            const ff = k / 5;
            const lx = tx + (ex2 - tx) * ff, ly = ty + (ey2 - ty) * ff;
            leaf(lx, ly, u * 0.29 * grow, u * 0.1 * grow, dir > 0 ? -0.75 : Math.PI + 0.75, i % 2 ? '#2f6b3a' : '#35803e');
            leaf(lx, ly, u * 0.32 * grow, u * 0.1 * grow, dir > 0 ? 0.3 : Math.PI - 0.3, '#2a5d33');
          }
          if (p > 0.42 && p < 0.72 && i < 3) {
            flower(tx + dir * reach * 0.55, ty - u * 0.1, u * 0.085, '#ffffff', '#f2d16b');
            flower(tx + dir * reach * 0.8, ty - u * 0.16, u * 0.075, '#fff7e0', '#f2d16b');
          }
          if (p > 0.62 && i < 3) {
            const ripe = clamp((p - 0.62) / 0.38, 0, 1);
            for (let k = 0; k < 5; k++) {
              const ff = 0.3 + k * 0.16;
              const fx = tx + (ex2 - tx) * ff, fy = ty + (ey2 - ty) * ff + u * 0.09;
              const col = k % 3 === 1 ? mix('#7fae4c', '#e8a13c', ripe) : mix('#7fae4c', '#c0392b', ripe);
              berry(fx, fy, u * (0.055 + ripe * 0.03), col);
              berry(fx + u * 0.07, fy + u * 0.05, u * (0.05 + ripe * 0.028), col);
            }
          }
        }
      }
      // Ngọn cây.
      leaf(cx + sway, topY + u * 0.28 * grow, u * 0.36 * grow, u * 0.12 * grow, -1.15, '#35803e');
      leaf(cx + sway, topY + u * 0.28 * grow, u * 0.36 * grow, u * 0.12 * grow, Math.PI + 1.15, '#2f6b3a');
      leaf(cx + sway, topY + u * 0.24 * grow, u * 0.3 * grow, u * 0.1 * grow, -Math.PI / 2, '#45a04e');
    }

    // Nhà / chuồng / công trình: khối đẳng cự tự vẽ như mô hình 3D dựng sẵn,
    // mái ngói có vân, tường có thớ, cửa sổ, hiên, ống khói, bóng đổ.
    function drawBuilding(kind, cx, cy, u, t, duskGlow) {
      const cfg = {
        house: { w: 6.4, d: 5, wallH: 3, roofH: 2.2, wallL: '#f7ead0', wallR: '#ecd9b4', roofL: '#d96f45', roofR: '#b84e2e', gable: '#f2dfba', trim: '#fff7e0', door: '#8a5a33' },
        barn: { w: 7.4, d: 5.6, wallH: 3.6, roofH: 2.6, wallL: '#c0533a', wallR: '#a63d2a', roofL: '#8a5a36', roofR: '#6e4525', gable: '#b74a32', trim: '#f7efda', door: '#8f3524' },
        may_xay: { w: 5, d: 4.4, wallH: 2.9, roofH: 2, wallL: '#e9dcbc', wallR: '#d8c69c', roofL: '#a07c46', roofR: '#7d5f31', gable: '#e3d3ac', trim: '#fff7e0', door: '#7a4a21' },
        bep: { w: 5.6, d: 4.6, wallH: 2.8, roofH: 2.1, wallL: '#f4e7c8', wallR: '#e6d3a8', roofL: '#5d9163', roofR: '#43704a', gable: '#eeddb4', trim: '#fff7e0', door: '#8a5a33' },
        xuong_rang: { w: 6.2, d: 5, wallH: 3.3, roofH: 2.2, wallL: '#dec7a8', wallR: '#c9ab84', roofL: '#6e4a38', roofR: '#513527', gable: '#d8c2a4', trim: '#f7efda', door: '#5d3a1e' },
      }[kind] || {};
      const { w, d, wallH, roofH } = cfg;
      const pt = (a, b, hgt = 0) => [cx + (a + b) * ISO_X * u, cy + (a - b) * 0.5 * u - hgt * u];
      const quad = (pts, fill, stroke, lw) => {
        ctx.beginPath();
        pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || Math.max(1, u * 0.04); ctx.stroke(); }
      };
      const line = (a, b, color, lw) => {
        ctx.strokeStyle = color; ctx.lineWidth = lw || Math.max(1, u * 0.035); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      };
      // Bóng đổ dài trên mặt đất.
      ctx.beginPath();
      [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2 + 1.6, d / 2 + 0.9], [-w / 2 + 1.6, d / 2 + 0.9]]
        .forEach(([a, b], i) => { const q = pt(a, b); i ? ctx.lineTo(q[0] + u * 0.7, q[1] + u * 0.35) : ctx.moveTo(q[0] + u * 0.7, q[1] + u * 0.35); });
      ctx.closePath(); ctx.fillStyle = 'rgba(45,65,32,.26)'; ctx.fill();
      ellipse(cx + u * 0.5, cy + u * 0.55, u * w * 0.62, u * 1.05, 'rgba(45,65,32,.18)');

      // Mặt tường: trái (tây nam) và phải (đông nam).
      const A = pt(-w / 2, -d / 2), B = pt(w / 2, -d / 2), C = pt(w / 2, d / 2), D = pt(-w / 2, d / 2);
      const A2 = pt(-w / 2, -d / 2, wallH), B2 = pt(w / 2, -d / 2, wallH), C2 = pt(w / 2, d / 2, wallH), D2 = pt(-w / 2, d / 2, wallH);
      quad([A, B, B2, A2], cfg.wallL);
      quad([B, C, C2, B2], cfg.wallR);
      // Thớ tường: ván dọc cho chuồng, gạch ngang cho xưởng, vữa nhẹ cho nhà.
      ctx.save();
      ctx.beginPath(); [A, B, B2, A2].forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
      if (kind === 'barn' || kind === 'xuong_rang') {
        for (let f = 0.08; f < 1; f += 0.09) line(pt(lerp(-w / 2, w / 2, f), -d / 2), pt(lerp(-w / 2, w / 2, f), -d / 2, wallH), 'rgba(90,45,25,.28)');
      } else {
        for (let hh = 0.45; hh < wallH; hh += 0.45) line(pt(-w / 2, -d / 2, hh), pt(w / 2, -d / 2, hh), 'rgba(150,120,80,.16)');
      }
      ctx.restore();
      ctx.save();
      ctx.beginPath(); [B, C, C2, B2].forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
      if (kind === 'barn' || kind === 'xuong_rang') {
        for (let f = 0.08; f < 1; f += 0.09) line(pt(w / 2, lerp(-d / 2, d / 2, f)), pt(w / 2, lerp(-d / 2, d / 2, f), wallH), 'rgba(70,32,18,.3)');
      } else {
        for (let hh = 0.45; hh < wallH; hh += 0.45) line(pt(w / 2, -d / 2, hh), pt(w / 2, d / 2, hh), 'rgba(130,100,65,.18)');
      }
      ctx.restore();
      // Chân móng đá.
      quad([pt(-w / 2 - 0.12, -d / 2 - 0.12), pt(w / 2 + 0.12, -d / 2 - 0.12), pt(w / 2 + 0.12, -d / 2 - 0.12, 0.34), pt(-w / 2 - 0.12, -d / 2 - 0.12, 0.34)], '#a89a86');
      quad([pt(w / 2 + 0.12, -d / 2 - 0.12), pt(w / 2 + 0.12, d / 2 + 0.12), pt(w / 2 + 0.12, d / 2 + 0.12, 0.34), pt(w / 2 + 0.12, -d / 2 - 0.12, 0.34)], '#94866f');
      for (let i = 0; i < 7; i++) {
        const q = pt(lerp(-w / 2, w / 2, i / 6), -d / 2 - 0.14, 0.16);
        ellipse(q[0], q[1], u * 0.3, u * 0.13, i % 2 ? '#b8ab94' : '#9c8d74');
      }
      // Góc nhà nẹp gỗ.
      line(B, B2, 'rgba(110,74,40,.65)', Math.max(2, u * 0.1));
      line(A, A2, 'rgba(110,74,40,.4)', Math.max(1.6, u * 0.07));
      line(C, C2, 'rgba(110,74,40,.4)', Math.max(1.6, u * 0.07));

      // Đầu hồi + mái hai mặt có vân ngói.
      const R1 = pt(-w / 2, 0, wallH + roofH), R2 = pt(w / 2, 0, wallH + roofH);
      quad([A2, D2, R1], cfg.gable);
      quad([B2, C2, R2], mix(cfg.gable, '#8a6d45', 0.16));
      const ov = 0.48;
      const roofPlane = (eaveA, eaveB, ridgeA, ridgeB, fill) => {
        quad([eaveA, eaveB, ridgeB, ridgeA], fill);
        ctx.save();
        ctx.beginPath(); [eaveA, eaveB, ridgeB, ridgeA].forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
        const rows = 6;
        for (let i = 1; i < rows; i++) {
          const f = i / rows;
          line([lerp(eaveA[0], ridgeA[0], f), lerp(eaveA[1], ridgeA[1], f)],
               [lerp(eaveB[0], ridgeB[0], f), lerp(eaveB[1], ridgeB[1], f)], 'rgba(70,35,18,.3)', Math.max(1, u * 0.045));
          line([lerp(eaveA[0], ridgeA[0], f) , lerp(eaveA[1], ridgeA[1], f) + u * 0.05],
               [lerp(eaveB[0], ridgeB[0], f), lerp(eaveB[1], ridgeB[1], f) + u * 0.05], 'rgba(255,235,200,.22)', Math.max(1, u * 0.03));
        }
        for (let i = 0; i <= 10; i++) {
          const f = i / 10;
          line([lerp(eaveA[0], eaveB[0], f), lerp(eaveA[1], eaveB[1], f)],
               [lerp(ridgeA[0], ridgeB[0], f), lerp(ridgeA[1], ridgeB[1], f)], 'rgba(70,35,18,.16)', Math.max(0.8, u * 0.028));
        }
        ctx.restore();
        line(eaveA, eaveB, 'rgba(80,45,22,.75)', Math.max(2, u * 0.09)); // mép mái
      };
      roofPlane(pt(-w / 2 - ov, d / 2 + ov, wallH - 0.04), pt(w / 2 + ov, d / 2 + ov, wallH - 0.04),
                pt(-w / 2 - ov, 0, wallH + roofH), pt(w / 2 + ov, 0, wallH + roofH), cfg.roofR);
      roofPlane(pt(-w / 2 - ov, -d / 2 - ov, wallH - 0.04), pt(w / 2 + ov, -d / 2 - ov, wallH - 0.04),
                pt(-w / 2 - ov, 0, wallH + roofH), pt(w / 2 + ov, 0, wallH + roofH), cfg.roofL);
      // Ngói nóc.
      for (let i = 0; i <= 9; i++) {
        const q = pt(lerp(-w / 2 - ov, w / 2 + ov, i / 9), 0, wallH + roofH + 0.04);
        ellipse(q[0], q[1], u * 0.3, u * 0.16, i % 2 ? mix(cfg.roofL, '#ffffff', 0.18) : mix(cfg.roofL, '#5d3018', 0.18));
      }
      // Bóng hắt dưới mái xuống tường.
      quad([pt(-w / 2, -d / 2, wallH - 0.42), pt(w / 2, -d / 2, wallH - 0.42), B2, A2], 'rgba(90,55,25,.16)');
      quad([pt(w / 2, -d / 2, wallH - 0.42), pt(w / 2, d / 2, wallH - 0.42), C2, B2], 'rgba(90,55,25,.2)');

      const leftPt = (f, hgt) => pt(lerp(-w / 2, w / 2, f), -d / 2, hgt);
      const rightPt = (f, hgt) => pt(w / 2, lerp(-d / 2, d / 2, f), hgt);
      const faceQuad = (face, f, hgt, fw, fh) => {
        const fn = face === 'L' ? leftPt : rightPt;
        return [fn(f - fw / 2, hgt - fh / 2), fn(f + fw / 2, hgt - fh / 2), fn(f + fw / 2, hgt + fh / 2), fn(f - fw / 2, hgt + fh / 2)];
      };
      function win(face, f, hgt, fw = 0.17, fh = 1.05, flowers = false) {
        quad(faceQuad(face, f, hgt, fw + 0.035, fh + 0.22), cfg.trim, 'rgba(110,74,40,.55)');
        const glass = duskGlow > 0.45 ? '#ffd94d' : '#bfe3f2';
        quad(faceQuad(face, f, hgt, fw, fh), glass);
        const fn = face === 'L' ? leftPt : rightPt;
        line(fn(f, hgt - fh / 2), fn(f, hgt + fh / 2), 'rgba(110,74,40,.7)');
        line(fn(f - fw / 2, hgt), fn(f + fw / 2, hgt), 'rgba(110,74,40,.7)');
        // Ánh phản chiếu + rèm.
        quad(faceQuad(face, f - fw * 0.24, hgt + fh * 0.22, fw * 0.3, fh * 0.42), 'rgba(255,255,255,.55)');
        quad(faceQuad(face, f + fw * 0.36, hgt + fh * 0.18, fw * 0.22, fh * 0.6), 'rgba(255,248,230,.75)');
        // Bệ cửa + hộp hoa.
        quad(faceQuad(face, f, hgt - fh / 2 - 0.09, fw + 0.07, 0.14), '#a67c52');
        if (flowers) {
          const c = fn(f, hgt - fh / 2 - 0.24);
          for (let i = 0; i < 6; i++)
            circle(c[0] + (i - 2.5) * u * 0.21, c[1] + Math.sin(i * 2.3) * u * 0.05, u * 0.13, ['#e5486c', '#ffd94d', '#ff8fab', '#7bc96f'][i % 4]);
        }
        if (duskGlow > 0.3) {
          const c = fn(f, hgt);
          const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], u * 1.7);
          g.addColorStop(0, `rgba(255,210,90,${0.4 * duskGlow})`); g.addColorStop(1, 'rgba(255,210,90,0)');
          ctx.fillStyle = g; ctx.fillRect(c[0] - u * 1.7, c[1] - u * 1.7, u * 3.4, u * 3.4);
        }
      }
      function door(face, f, fw = 0.2, fh = 2.05, color = cfg.door) {
        quad(faceQuad(face, f, fh / 2 + 0.06, fw + 0.04, fh + 0.16), cfg.trim, 'rgba(110,74,40,.5)');
        quad(faceQuad(face, f, fh / 2 + 0.04, fw, fh), color);
        const fn = face === 'L' ? leftPt : rightPt;
        for (const ff of [f - fw * 0.24, f, f + fw * 0.24])
          line(fn(ff, 0.14), fn(ff, fh - 0.04), 'rgba(60,35,15,.4)');
        quad(faceQuad(face, f, fh * 0.72, fw * 0.62, fh * 0.34), 'rgba(255,255,255,.13)', 'rgba(60,35,15,.35)');
        const knob = fn(f + fw * 0.34, fh * 0.48);
        circle(knob[0], knob[1], Math.max(2, u * 0.075), '#ffd94d');
        circle(knob[0] - u * 0.02, knob[1] - u * 0.02, Math.max(1, u * 0.03), '#fff3b0');
      }
      function chimney(a, b, smoke = 1) {
        const baseH = wallH + roofH * (1 - Math.abs(b) / (d / 2)) - 0.25;
        const topH = baseH + 1.35;
        const s2 = 0.34;
        quad([pt(a - s2, b - s2, baseH), pt(a + s2, b - s2, baseH), pt(a + s2, b - s2, topH), pt(a - s2, b - s2, topH)], '#b08a72');
        quad([pt(a + s2, b - s2, baseH), pt(a + s2, b + s2, baseH), pt(a + s2, b + s2, topH), pt(a + s2, b - s2, topH)], '#97755e');
        for (let hh = baseH + 0.3; hh < topH; hh += 0.3) {
          line(pt(a - s2, b - s2, hh), pt(a + s2, b - s2, hh), 'rgba(110,70,50,.45)');
          line(pt(a + s2, b - s2, hh), pt(a + s2, b + s2, hh), 'rgba(90,55,38,.45)');
        }
        quad([pt(a - s2 - 0.1, b - s2 - 0.1, topH), pt(a + s2 + 0.1, b - s2 - 0.1, topH), pt(a + s2 + 0.1, b + s2 + 0.1, topH), pt(a - s2 - 0.1, b + s2 + 0.1, topH)], '#8a6d5a');
        const mouth = pt(a, b, topH + 0.06);
        ellipse(mouth[0], mouth[1], u * 0.3, u * 0.15, '#4a382a');
        if (smoke) for (let i = 0; i < 5; i++) {
          const ph = (t * 0.22 * smoke + i * 0.2) % 1;
          circle(mouth[0] + Math.sin(t * 0.9 + i * 2) * u * 0.2 + ph * u * 1.5,
                 mouth[1] - ph * u * 2.6, u * (0.2 + ph * 0.5), `rgba(255,255,255,${0.5 * (1 - ph)})`);
        }
      }
      function porch(face, f, span = 0.52) {
        // Hiên trước cửa: mái dốc, cột gỗ, sàn và bậc đá.
        const out = 1.35;
        const fn = face === 'L'
          ? (ff, hgt, o) => pt(lerp(-w / 2, w / 2, ff), -d / 2 - o, hgt)
          : (ff, hgt, o) => pt(w / 2 + o, lerp(-d / 2, d / 2, ff), hgt);
        quad([fn(f - span / 2, 0.16, out), fn(f + span / 2, 0.16, out), fn(f + span / 2, 0.16, 0), fn(f - span / 2, 0.16, 0)], '#c8a878');
        quad([fn(f - span / 2, 0, out), fn(f + span / 2, 0, out), fn(f + span / 2, 0.16, out), fn(f - span / 2, 0.16, out)], '#a8845a');
        for (const ff of [f - span / 2 + 0.03, f + span / 2 - 0.03]) {
          const bot = fn(ff, 0.16, out - 0.12), top = fn(ff, 2.32, out - 0.12);
          line(bot, top, '#7a4a21', Math.max(3, u * 0.14));
          circle(top[0], top[1], Math.max(2, u * 0.09), '#96622f');
        }
        quad([fn(f - span / 2 - 0.04, 2.62, 0), fn(f + span / 2 + 0.04, 2.62, 0), fn(f + span / 2 + 0.04, 2.34, out + 0.18), fn(f - span / 2 - 0.04, 2.34, out + 0.18)], mix(cfg.roofL, '#ffffff', 0.1));
        for (let i = 1; i < 4; i++) {
          const ff = f - span / 2 + span * i / 4;
          line(fn(ff, 2.62, 0), fn(ff, 2.34, out + 0.18), 'rgba(80,45,22,.3)');
        }
        line(fn(f - span / 2 - 0.04, 2.34, out + 0.18), fn(f + span / 2 + 0.04, 2.34, out + 0.18), 'rgba(80,45,22,.7)', Math.max(2, u * 0.08));
        for (let i = 0; i < 3; i++) {
          const q = fn(f, 0.05, out + 0.35 + i * 0.42);
          ellipse(q[0], q[1], u * (0.62 - i * 0.1), u * 0.2, i % 2 ? '#cbb894' : '#bfa87e');
        }
      }
      function bushAt(a, b, sc = 1, flowers = true) {
        const q = pt(a, b);
        ellipse(q[0] + u * 0.15, q[1] + u * 0.08, u * 0.62 * sc, u * 0.2 * sc, 'rgba(45,65,32,.25)');
        const blobs = [[0, -0.42, 0.52, '#2f6b35'], [-0.42, -0.3, 0.4, '#3e8a44'], [0.42, -0.32, 0.42, '#35803e'], [-0.15, -0.62, 0.4, '#55a854'], [0.22, -0.58, 0.36, '#69b95c']];
        blobs.forEach(([dx, dy, r, col]) => circle(q[0] + dx * u * sc, q[1] + dy * u * sc, r * u * sc, col));
        if (flowers) for (let i = 0; i < 7; i++) {
          const ang = i * 2.4 + a;
          circle(q[0] + Math.cos(ang) * u * 0.48 * sc, q[1] - u * 0.42 * sc + Math.sin(ang) * u * 0.26 * sc,
                 Math.max(1.6, u * 0.075 * sc), ['#e5486c', '#ffd94d', '#ff8fab'][i % 3]);
        }
      }

      if (kind === 'house') {
        win('L', 0.24, 1.95, 0.17, 1.05, true);
        win('L', 0.76, 1.95, 0.17, 1.05, true);
        win('R', 0.78, 1.95, 0.19, 1.05, true);
        door('R', 0.34, 0.21, 2.1);
        porch('R', 0.34, 0.56);
        chimney(w * 0.26, d * 0.16, 0.7);
        bushAt(-w / 2 + 0.4, -d / 2 - 0.55, 1.05);
        bushAt(w / 2 + 0.55, d / 2 - 0.3, 0.95);
        bushAt(-w / 2 - 0.5, -d / 2 + 1.2, 0.85);
      } else if (kind === 'barn') {
        // Cửa chuồng lớn chữ X mặt trái.
        quad(faceQuad('L', 0.5, 1.45, 0.34, 2.9), '#f3e5c3', 'rgba(110,50,30,.6)');
        quad(faceQuad('L', 0.5, 1.45, 0.3, 2.7), '#a63d2a');
        const fn = leftPt;
        line(fn(0.35, 0.16), fn(0.65, 2.74), '#f7efda', Math.max(3, u * 0.13));
        line(fn(0.65, 0.16), fn(0.35, 2.74), '#f7efda', Math.max(3, u * 0.13));
        line(fn(0.5, 0.16), fn(0.5, 2.74), 'rgba(90,40,22,.6)', Math.max(2, u * 0.08));
        win('L', 0.14, 2.35, 0.12, 0.85);
        win('R', 0.3, 2.2, 0.16, 0.95);
        win('R', 0.72, 2.2, 0.16, 0.95);
        win('L', 0.5, 3.18, 0.13, 0.62);
        const vane = pt(w / 2, 0, wallH + roofH + 0.55);
        line(pt(w / 2, 0, wallH + roofH), vane, '#5d4037', Math.max(2, u * 0.06));
        const va = Math.sin(t * 0.7) * 0.6;
        line([vane[0] - Math.cos(va) * u * 0.55, vane[1] - Math.sin(va) * u * 0.2], [vane[0] + Math.cos(va) * u * 0.55, vane[1] + Math.sin(va) * u * 0.2], '#5d4037', Math.max(2, u * 0.05));
        circle(vane[0] + Math.cos(va) * u * 0.62, vane[1] + Math.sin(va) * u * 0.23, u * 0.13, '#e8a13c');
        // Kiện rơm cuộn + hàng rào sân.
        for (const [a, b, sc] of [[w / 2 + 1.1, -d / 2 + 0.6, 1], [w / 2 + 2.1, -d / 2 + 1.5, 0.8]]) {
          const q = pt(a, b);
          ellipse(q[0] + u * 0.2, q[1] + u * 0.1, u * 0.85 * sc, u * 0.26 * sc, 'rgba(45,65,32,.25)');
          circle(q[0], q[1] - u * 0.62 * sc, u * 0.68 * sc, '#e8c95e');
          circle(q[0], q[1] - u * 0.62 * sc, u * 0.46 * sc, '#f2d98a');
          circle(q[0], q[1] - u * 0.62 * sc, u * 0.24 * sc, '#e0ba4e');
          ctx.strokeStyle = 'rgba(160,120,40,.55)'; ctx.lineWidth = Math.max(1, u * 0.04);
          ctx.beginPath(); ctx.arc(q[0], q[1] - u * 0.62 * sc, u * 0.57 * sc, 0.4, 4.6); ctx.stroke();
        }
        bushAt(-w / 2 + 0.3, -d / 2 - 0.5, 0.9, false);
      } else if (kind === 'may_xay') {
        win('L', 0.3, 1.85, 0.2, 1.05, true);
        door('L', 0.74, 0.24, 2.05);
        win('R', 0.5, 1.85, 0.22, 1.05);
        chimney(-w * 0.28, d * 0.14, 0.4);
        // Tháp cối xay gió: thân tháp lưới gỗ + cánh buồm quay.
        const tx = cx + u * (w / 2 + 2.6), ty = cy + u * 0.7;
        ellipse(tx + u * 0.4, ty + u * 0.12, u * 1.15, u * 0.34, 'rgba(45,65,32,.25)');
        ctx.fillStyle = '#b08b57';
        ctx.beginPath();
        ctx.moveTo(tx - u * 0.78, ty); ctx.lineTo(tx - u * 0.34, ty - u * 5.7);
        ctx.lineTo(tx + u * 0.34, ty - u * 5.7); ctx.lineTo(tx + u * 0.78, ty);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(110,74,40,.65)'; ctx.lineWidth = Math.max(1.4, u * 0.055);
        for (let i = 1; i <= 4; i++) {
          const f = i / 5, yy = ty - u * 5.7 * f, half = u * (0.78 - f * 0.44);
          ctx.beginPath(); ctx.moveTo(tx - half, yy); ctx.lineTo(tx + half, yy); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(tx - half, yy); ctx.lineTo(tx + u * (0.78 - (f - 0.2) * 0.44), yy + u * 1.14); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(tx + half, yy); ctx.lineTo(tx - u * (0.78 - (f - 0.2) * 0.44), yy + u * 1.14); ctx.stroke();
        }
        ctx.fillStyle = '#8a5a33';
        ctx.beginPath(); ctx.moveTo(tx - u * 0.62, ty - u * 5.7); ctx.lineTo(tx, ty - u * 6.55); ctx.lineTo(tx + u * 0.62, ty - u * 5.7); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(tx, ty - u * 6.05); ctx.rotate(t * 0.75);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = 'rgba(247,239,218,.94)';
          ctx.beginPath();
          ctx.moveTo(u * 0.1, -u * 0.35); ctx.lineTo(u * 0.72, -u * 2.75); ctx.lineTo(u * 0.08, -u * 2.75);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(120,90,50,.75)'; ctx.lineWidth = Math.max(1.2, u * 0.045); ctx.stroke();
          for (let k = 1; k <= 3; k++) {
            ctx.beginPath();
            ctx.moveTo(u * (0.1 + k * 0.02), -u * (0.35 + k * 0.6));
            ctx.lineTo(u * (0.1 + k * 0.155), -u * (0.35 + k * 0.6));
            ctx.stroke();
          }
        }
        ctx.restore();
        circle(tx, ty - u * 6.05, u * 0.24, '#7a4a21');
        circle(tx - u * 0.06, ty - u * 6.12, u * 0.09, '#c89b62');
        // Bao lúa trước cửa.
        for (let i = 0; i < 3; i++) {
          const q = pt(lerp(-w / 2, w / 2, 0.52) + i * 0.55, -d / 2 - 0.75);
          ellipse(q[0], q[1] - u * 0.3, u * 0.34, u * 0.42, i % 2 ? '#d8c69c' : '#bfa87e');
        }
        bushAt(-w / 2 + 0.2, -d / 2 - 0.5, 0.9);
      } else if (kind === 'bep') {
        win('L', 0.26, 1.85, 0.19, 1.05, true);
        win('L', 0.72, 1.85, 0.19, 1.05, true);
        door('R', 0.4, 0.22, 2.05);
        win('R', 0.78, 1.85, 0.18, 1.0);
        porch('R', 0.4, 0.5);
        chimney(w * 0.24, d * 0.18, 1.3);
        // Chậu rau thơm + nồi đất bên hiên.
        for (let i = 0; i < 4; i++) {
          const q = pt(lerp(-w / 2, w / 2, 0.14 + i * 0.2), -d / 2 - 0.62);
          ctx.fillStyle = '#b85c38';
          ctx.beginPath();
          ctx.moveTo(q[0] - u * 0.26, q[1] - u * 0.34); ctx.lineTo(q[0] + u * 0.26, q[1] - u * 0.34);
          ctx.lineTo(q[0] + u * 0.18, q[1]); ctx.lineTo(q[0] - u * 0.18, q[1]);
          ctx.closePath(); ctx.fill();
          for (let k = 0; k < 5; k++)
            leaf(q[0], q[1] - u * 0.36, u * 0.34, u * 0.11, -Math.PI / 2 + (k - 2) * 0.5, k % 2 ? '#45a04e' : '#35803e');
        }
        bushAt(w / 2 + 0.5, d / 2 - 0.4, 0.95);
      } else if (kind === 'xuong_rang') {
        win('L', 0.22, 2.05, 0.19, 1.25);
        win('L', 0.52, 2.05, 0.19, 1.25);
        door('L', 0.84, 0.2, 2.2);
        win('R', 0.34, 2.05, 0.2, 1.25);
        win('R', 0.72, 2.05, 0.2, 1.25);
        chimney(-w * 0.3, d * 0.1, 0.9);
        // Silo kim loại: thân vân dọc, đai ngang, nón chóp, thang.
        const sx = cx + u * (w / 2 + 2.3), sy = cy + u * 0.55;
        ellipse(sx + u * 0.45, sy + u * 0.1, u * 1.35, u * 0.4, 'rgba(45,65,32,.25)');
        const grad = ctx.createLinearGradient(sx - u * 1.05, 0, sx + u * 1.05, 0);
        grad.addColorStop(0, '#8b959c'); grad.addColorStop(0.38, '#e8eef1'); grad.addColorStop(0.72, '#c3ccd1'); grad.addColorStop(1, '#7e8a91');
        ctx.fillStyle = grad;
        ctx.fillRect(sx - u * 1.05, sy - u * 4.9, u * 2.1, u * 4.9);
        ctx.strokeStyle = 'rgba(90,105,115,.5)'; ctx.lineWidth = Math.max(1, u * 0.035);
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath(); ctx.moveTo(sx + i * u * 0.3, sy - u * 4.9); ctx.lineTo(sx + i * u * 0.3, sy); ctx.stroke();
        }
        for (let i = 1; i <= 4; i++) {
          ctx.beginPath(); ctx.ellipse(sx, sy - u * i * 1.18, u * 1.05, u * 0.3, 0, 0, Math.PI); ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(sx, sy - u * 4.9, u * 1.05, u * 0.34, 0, Math.PI, 0);
        ctx.fillStyle = '#aeb9bf'; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx - u * 1.12, sy - u * 5.05); ctx.lineTo(sx, sy - u * 6.15); ctx.lineTo(sx + u * 1.12, sy - u * 5.05);
        ctx.closePath(); ctx.fillStyle = '#97a5ac'; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx, sy - u * 6.15); ctx.lineTo(sx + u * 1.12, sy - u * 5.05); ctx.lineTo(sx, sy - u * 5.05);
        ctx.closePath(); ctx.fillStyle = 'rgba(70,85,95,.35)'; ctx.fill();
        circle(sx, sy - u * 6.22, u * 0.13, '#6e7c84');
        ctx.strokeStyle = 'rgba(90,105,115,.8)'; ctx.lineWidth = Math.max(1.4, u * 0.05);
        ctx.beginPath();
        ctx.moveTo(sx + u * 0.55, sy); ctx.lineTo(sx + u * 0.55, sy - u * 4.9);
        ctx.moveTo(sx + u * 0.88, sy); ctx.lineTo(sx + u * 0.88, sy - u * 4.9);
        ctx.stroke();
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          ctx.moveTo(sx + u * 0.55, sy - u * (0.4 + i * 0.52));
          ctx.lineTo(sx + u * 0.88, sy - u * (0.4 + i * 0.52));
          ctx.stroke();
        }
        // Bao cà phê.
        for (let i = 0; i < 3; i++) {
          const q = pt(lerp(-w / 2, w / 2, 0.1 + i * 0.16), -d / 2 - 0.7);
          ellipse(q[0], q[1] - u * 0.32, u * 0.38, u * 0.45, '#a8845a');
          ellipse(q[0], q[1] - u * 0.68, u * 0.3, u * 0.14, '#6e4a26');
          for (let k = 0; k < 5; k++)
            ellipse(q[0] + Math.cos(k * 2.2 + i) * u * 0.16, q[1] - u * 0.7 + Math.sin(k * 2.2) * u * 0.05, u * 0.07, u * 0.05, k, '#4a2e18');
        }
        bushAt(-w / 2 + 0.2, -d / 2 - 0.5, 0.9, false);
      }
    }

    // Cây quanh vườn: thân có vỏ, cành, tán lá nhiều lớp sáng tối, bóng đổ.
    function drawTree(cx, cy, u, t, h) {
      const sway = Math.sin(t * 1.25 + h * 20) * u * 0.06;
      ellipse(cx + u * 0.85, cy + u * 0.32, u * 1.85, u * 0.52, 'rgba(42,64,32,.28)');
      ellipse(cx + u * 0.5, cy + u * 0.22, u * 1.3, u * 0.38, 'rgba(42,64,32,.2)');
      // Rễ + thân thuôn có vân vỏ.
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.34, cy + u * 0.06);
      ctx.quadraticCurveTo(cx - u * 0.16, cy - u * 1.1, cx - u * 0.1 + sway * 0.4, cy - u * 2.0);
      ctx.lineTo(cx + u * 0.14 + sway * 0.4, cy - u * 2.0);
      ctx.quadraticCurveTo(cx + u * 0.18, cy - u * 1.0, cx + u * 0.38, cy + u * 0.06);
      ctx.quadraticCurveTo(cx, cy - u * 0.12, cx - u * 0.34, cy + u * 0.06);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,42,18,.6)'; ctx.lineWidth = Math.max(1.2, u * 0.05); ctx.lineCap = 'round';
      for (const dx of [-0.16, 0.02, 0.18]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * u, cy - u * 0.05);
        ctx.quadraticCurveTo(cx + dx * u * 0.7, cy - u * 0.95, cx + dx * u * 0.45 + sway * 0.35, cy - u * 1.85);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,225,180,.28)';
      ctx.beginPath(); ctx.moveTo(cx - u * 0.24, cy - u * 0.1); ctx.quadraticCurveTo(cx - u * 0.12, cy - u * 1.0, cx - u * 0.06 + sway * 0.4, cy - u * 1.9); ctx.stroke();
      // Cành chính.
      stem(cx + sway * 0.4, cy - u * 1.85, cx - u * 0.95 + sway, cy - u * 2.55, -u * 0.12, Math.max(2.4, u * 0.17), '#6e4520');
      stem(cx + sway * 0.4, cy - u * 1.9, cx + u * 1.0 + sway, cy - u * 2.6, u * 0.12, Math.max(2.4, u * 0.16), '#6e4520');
      stem(cx + sway * 0.4, cy - u * 1.95, cx + u * 0.12 + sway, cy - u * 3.05, u * 0.05, Math.max(2, u * 0.14), '#7a4a21');
      // Tán: nhiều cụm lá nhỏ xếp lớp, tối ở dưới, sáng phía nắng.
      const greens = ['#24512c', '#2f6b35', '#3e8a44', '#55a854', '#74bd63'];
      const clusters = [];
      for (let i = 0; i < 30; i++) {
        const a = hash(`tree${h}_${i}`) * Math.PI * 2;
        const rr = Math.sqrt(hash(`treer${h}_${i}`));
        clusters.push({
          x: cx + Math.cos(a) * rr * u * 1.55 + sway,
          y: cy - u * 2.85 + Math.sin(a) * rr * u * 0.95,
          r: u * (0.42 + hash(`trees${h}_${i}`) * 0.4),
          light: clamp(0.5 - Math.sin(a) * 0.42 - Math.cos(a) * 0.22, 0, 1),
        });
      }
      clusters.sort((a, b) => b.y - a.y);
      for (const c of clusters) {
        const col = greens[Math.min(4, Math.floor(c.light * 5))];
        circle(c.x, c.y, c.r, col);
        circle(c.x - c.r * 0.45, c.y + c.r * 0.3, c.r * 0.62, col);
        circle(c.x + c.r * 0.45, c.y + c.r * 0.28, c.r * 0.58, col);
        if (c.light > 0.62) circle(c.x - c.r * 0.28, c.y - c.r * 0.34, c.r * 0.42, 'rgba(190,235,150,.5)');
      }
      // Lá rụng dưới gốc + quả chín lấp ló.
      for (let i = 0; i < 7; i++) {
        const a = hash(`fall${h}_${i}`) * Math.PI * 2;
        ellipse(cx + Math.cos(a) * u * (0.7 + hash(`fallr${h}_${i}`) * 0.9), cy + u * 0.18 + Math.sin(a) * u * 0.28,
                u * 0.13, u * 0.07, i % 2 ? '#8fbf5a' : '#c9a83c');
      }
      if (h > 0.4) for (let i = 0; i < 8; i++) {
        const a = h * 30 + i * 1.15;
        berry(cx + Math.cos(a) * u * 1.3 + sway, cy - u * 2.8 + Math.sin(a) * u * 0.85, u * 0.13, h > 0.75 ? '#f2a33c' : '#e5484d');
      }
    }

    function drawBush(cx, cy, u, t, h) {
      const sway = Math.sin(t * 1.5 + h * 18) * u * 0.04;
      ellipse(cx + u * 0.3, cy + u * 0.14, u * 0.95, u * 0.3, 'rgba(42,64,32,.24)');
      const blobs = [[0, -0.55, 0.72, '#2f6b35'], [-0.58, -0.38, 0.54, '#3e8a44'], [0.58, -0.4, 0.56, '#35803e'],
                     [-0.24, -0.82, 0.52, '#55a854'], [0.3, -0.78, 0.46, '#69b95c'], [0, -0.3, 0.5, '#2a5d33']];
      blobs.forEach(([dx, dy, r, col]) => {
        circle(cx + dx * u + sway, cy + dy * u, r * u, col);
        circle(cx + dx * u - r * u * 0.3 + sway, cy + dy * u - r * u * 0.35, r * u * 0.45, 'rgba(190,235,150,.35)');
      });
      if (h > 0.35) for (let i = 0; i < 9; i++) {
        const a = h * 24 + i * 2.35;
        circle(cx + Math.cos(a) * u * 0.72 + sway, cy - u * 0.55 + Math.sin(a) * u * 0.4,
               Math.max(1.6, u * 0.085), ['#e5486c', '#ffd94d', '#ff8fab', '#ffffff'][i % 4]);
      }
    }

    function drawRock(cx, cy, u, h) {
      ellipse(cx + u * 0.22, cy + u * 0.1, u * 0.72, u * 0.24, 'rgba(42,64,32,.24)');
      const pts = [[-0.62, 0], [-0.42, -0.42], [0.02, -0.62], [0.48, -0.4], [0.66, -0.05], [0.3, 0.08], [-0.25, 0.08]];
      ctx.beginPath();
      pts.forEach(([dx, dy], i) => i ? ctx.lineTo(cx + dx * u, cy + dy * u) : ctx.moveTo(cx + dx * u, cy + dy * u));
      ctx.closePath(); ctx.fillStyle = '#9aa0a0'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.42, cy - u * 0.42); ctx.lineTo(cx + u * 0.02, cy - u * 0.62);
      ctx.lineTo(cx + u * 0.1, cy - u * 0.08); ctx.lineTo(cx - u * 0.3, cy - u * 0.05);
      ctx.closePath(); ctx.fillStyle = '#c3c9c9'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + u * 0.1, cy - u * 0.08); ctx.lineTo(cx + u * 0.48, cy - u * 0.4);
      ctx.lineTo(cx + u * 0.66, cy - u * 0.05); ctx.lineTo(cx + u * 0.3, cy + u * 0.08);
      ctx.closePath(); ctx.fillStyle = '#7e8a8a'; ctx.fill();
      if (h > 0.5) {
        ellipse(cx - u * 0.18, cy - u * 0.5, u * 0.3, u * 0.12, 'rgba(105,170,80,.75)');
        ellipse(cx + u * 0.34, cy - u * 0.34, u * 0.2, u * 0.09, 'rgba(105,170,80,.6)');
      }
    }

    function drawChicken(cx, cy, u, t, a, moving) {
      const bob = moving ? Math.abs(Math.sin(t * 10 + a.phase)) * u * 0.09 : Math.sin(t * 2.4 + a.phase) * u * 0.03;
      const peck = !moving && Math.sin(t * 1.7 + a.phase) > 0.72 ? u * 0.16 : 0;
      ellipse(cx, cy + u * 0.06, u * 0.42, u * 0.14, 'rgba(40,60,30,.22)');
      ctx.save(); ctx.translate(cx, cy - bob); ctx.scale(a.dir, 1);
      ctx.strokeStyle = '#e8a13c'; ctx.lineWidth = Math.max(1.2, u * 0.05); ctx.lineCap = 'round';
      const step = moving ? Math.sin(t * 12 + a.phase) * u * 0.13 : 0;
      ctx.beginPath();
      ctx.moveTo(-u * 0.08, -u * 0.22); ctx.lineTo(-u * 0.08 + step, 0);
      ctx.moveTo(u * 0.14, -u * 0.22); ctx.lineTo(u * 0.14 - step, 0);
      ctx.stroke();
      // Đuôi.
      ctx.fillStyle = '#f1ead9';
      ctx.beginPath(); ctx.moveTo(-u * 0.34, -u * 0.52); ctx.lineTo(-u * 0.68, -u * 0.86); ctx.lineTo(-u * 0.52, -u * 0.4); ctx.lineTo(-u * 0.72, -u * 0.52); ctx.closePath(); ctx.fill();
      ellipse(0, -u * 0.44, u * 0.46, u * 0.36, '#ffffff');
      ellipse(-u * 0.05, -u * 0.46, u * 0.3, u * 0.22, '#f4ecd9'); // cánh
      circle(u * 0.42, -u * 0.72 + peck, u * 0.24, '#ffffff');
      circle(u * 0.36, -u * 0.97 + peck, u * 0.11, '#e23b2e');
      circle(u * 0.5, -u * 0.99 + peck, u * 0.1, '#e23b2e');
      ctx.fillStyle = '#f2a33c';
      ctx.beginPath(); ctx.moveTo(u * 0.62, -u * 0.74 + peck); ctx.lineTo(u * 0.86, -u * 0.66 + peck); ctx.lineTo(u * 0.6, -u * 0.6 + peck); ctx.closePath(); ctx.fill();
      circle(u * 0.47, -u * 0.76 + peck, u * 0.045, '#26351f');
      ctx.restore();
    }

    function drawCow(cx, cy, u, t, a, moving) {
      const bob = moving ? Math.abs(Math.sin(t * 5 + a.phase)) * u * 0.05 : 0;
      const graze = !moving && Math.sin(t * 0.9 + a.phase) > 0.45 ? u * 0.5 : 0;
      ellipse(cx, cy + u * 0.08, u * 1.35, u * 0.4, 'rgba(40,60,30,.22)');
      ctx.save(); ctx.translate(cx, cy - bob); ctx.scale(a.dir, 1);
      ctx.fillStyle = '#f7f3ea';
      const step = moving ? Math.sin(t * 6 + a.phase) * u * 0.14 : 0;
      [[-0.85, step], [-0.55, -step], [0.62, -step], [0.92, step]].forEach(([lx, s]) => {
        ctx.fillRect((lx) * u - u * 0.11, -u * 0.95, u * 0.22, u * 0.95 + s * 0.2);
        ctx.fillStyle = '#5d4037'; ctx.fillRect(lx * u - u * 0.11, -u * 0.14, u * 0.22, u * 0.14); ctx.fillStyle = '#f7f3ea';
      });
      // Đuôi ve vẩy.
      ctx.strokeStyle = '#e8e0cf'; ctx.lineWidth = u * 0.1; ctx.lineCap = 'round';
      const wag = Math.sin(t * 3.2 + a.phase) * u * 0.22;
      ctx.beginPath(); ctx.moveTo(-u * 1.32, -u * 1.75); ctx.quadraticCurveTo(-u * 1.55 + wag, -u * 1.1, -u * 1.45 + wag, -u * 0.62); ctx.stroke();
      circle(-u * 1.45 + wag, -u * 0.56, u * 0.14, '#5d4037');
      ellipse(0, -u * 1.42, u * 1.38, u * 0.78, '#fbf7ee');
      ellipse(-u * 0.45, -u * 1.62, u * 0.52, u * 0.4, '#7a5230');
      ellipse(u * 0.55, -u * 1.2, u * 0.44, u * 0.34, '#8a6134');
      ellipse(u * 0.05, -u * 1.85, u * 0.36, u * 0.26, '#6e4a26');
      ellipse(u * 0.72, -u * 0.78, u * 0.34, u * 0.26, '#f2c4ce'); // bầu sữa
      // Đầu.
      const hy = -u * 1.72 + graze, hx = u * 1.52 + graze * 0.35;
      ellipse(hx - u * 0.32, hy - u * 0.28, u * 0.3, u * 0.16, '#f2c4ce'); // tai
      ctx.fillStyle = '#fbf7ee';
      ctx.beginPath(); ctx.roundRect(hx - u * 0.42, hy - u * 0.55, u * 0.95, u * 1.0, u * 0.34); ctx.fill();
      ellipse(hx + u * 0.34, hy + u * 0.34, u * 0.34, u * 0.27, '#f2a7b8'); // mõm
      circle(hx + u * 0.22, hy + u * 0.34, u * 0.055, '#b45a72');
      circle(hx + u * 0.47, hy + u * 0.34, u * 0.055, '#b45a72');
      circle(hx + u * 0.08, hy - u * 0.18, u * 0.075, '#26351f');
      ctx.strokeStyle = '#e8d9b8'; ctx.lineWidth = u * 0.11;
      ctx.beginPath(); ctx.moveTo(hx - u * 0.3, hy - u * 0.52); ctx.quadraticCurveTo(hx - u * 0.52, hy - u * 0.85, hx - u * 0.3, hy - u * 0.95); ctx.stroke();
      ctx.restore();
    }

    let raf, last = performance.now();
    const frame = (ms) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
      const t = ms / 1000;
      const p = propsRef.current;
      const s = cam.scale;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Nhịp ngày game riêng (6 phút một ngày), không theo giờ thật:
      // phần lớn thời gian sáng đẹp, hoàng hôn và đêm ngắn chỉ lướt qua.
      const phase = gameClock(p.now).phase;
      const sunT = clamp(phase / 0.88, 0, 1);
      const sunElev = Math.sin(Math.PI * sunT);
      const dusk = phase < 0.76 ? 0 : phase < 0.88 ? (phase - 0.76) / 0.12 : phase < 0.94 ? 1 : 1 - (phase - 0.94) / 0.06;
      const nightLite = phase >= 0.9 ? clamp((phase - 0.9) / 0.05, 0, 1) * (phase > 0.985 ? 0.4 : 1) : 0;
      const duskGlow = clamp(dusk * 0.85 + nightLite * 0.7, 0, 1);
      const brightness = clamp(0.82 + sunElev * 0.18 - nightLite * 0.13, 0.68, 1);

      // Bầu trời sáng đẹp, ấm dần khi hoàng hôn game.
      let skyTop = mix('#5ea9d6', '#3f9fd8', sunElev);
      let skyBot = mix('#cfead9', '#eaf7dc', sunElev);
      if (dusk > 0.03) { skyTop = mix(skyTop, '#7a6aa8', dusk * 0.45); skyBot = mix(skyBot, '#ffb37a', dusk * 0.8); }
      if (nightLite > 0.03) { skyTop = mix(skyTop, '#33507e', nightLite * 0.55); skyBot = mix(skyBot, '#7a86a8', nightLite * 0.45); }
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

      // Sao mờ chỉ trong đêm ngắn của game.
      if (nightLite > 0.1) stars.forEach(st => {
        ctx.globalAlpha = nightLite * 0.75 * (0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + st.tw)));
        circle(st.x * W, st.y * H, st.r, '#ffffff');
      });
      ctx.globalAlpha = 1;
      // Mặt trời đi ngang bầu trời theo ngày game.
      if (phase < 0.9) {
        const sunX = W * (0.1 + 0.8 * sunT);
        const sunY = H * 0.36 - sunElev * H * 0.27;
        const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 110);
        g.addColorStop(0, 'rgba(255,240,180,.95)'); g.addColorStop(0.35, 'rgba(255,214,100,.42)'); g.addColorStop(1, 'rgba(255,214,100,0)');
        ctx.fillStyle = g; ctx.fillRect(sunX - 110, sunY - 110, 220, 220);
        ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(t * 0.05);
        ctx.strokeStyle = 'rgba(255,220,120,.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(46 + Math.sin(t * 2 + i) * 4, 0); ctx.stroke();
        }
        ctx.restore();
        circle(sunX, sunY, 25, dusk > 0.4 ? '#ffb37a' : '#ffec8f');
        circle(sunX - 7, sunY - 7, 15, 'rgba(255,255,240,.65)');
      }
      if (nightLite > 0.15) {
        const mx = W * 0.84, my = H * 0.13;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, 64);
        g.addColorStop(0, 'rgba(240,244,220,.5)'); g.addColorStop(1, 'rgba(240,244,220,0)');
        ctx.fillStyle = g; ctx.fillRect(mx - 64, my - 64, 128, 128);
        circle(mx, my, 19, '#f4f1de');
        circle(mx - 7, my - 4, 16, skyTop);
      }
      // Mây trắng xốp có bóng dưới, trôi chậm.
      clouds.forEach(cl => {
        cl.x += cl.v * dt;
        if (cl.x > 1.25) cl.x = -0.25;
        const cx2 = cl.x * W, cy2 = cl.y * H, cs = cl.s * Math.min(W, 900) * 0.055;
        const shade = dusk > 0.3 ? 'rgba(255,196,160,.9)' : 'rgba(214,232,242,.92)';
        const lit = dusk > 0.3 ? 'rgba(255,226,200,.96)' : 'rgba(255,255,255,.95)';
        ellipse(cx2, cy2 + cs * 0.22, cs * 1.55, cs * 0.5, shade);
        ellipse(cx2 - cs * 0.85, cy2 + cs * 0.16, cs * 0.95, cs * 0.42, lit);
        ellipse(cx2 + cs * 0.88, cy2 + cs * 0.14, cs, cs * 0.44, lit);
        ellipse(cx2 + cs * 0.05, cy2 - cs * 0.3, cs * 0.95, cs * 0.52, lit);
        ellipse(cx2 - cs * 0.35, cy2 - cs * 0.12, cs * 0.7, cs * 0.4, lit);
      });
      // Chim bay qua trời.
      ctx.strokeStyle = 'rgba(50,70,60,.65)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const bx = ((t * 0.018 + i * 0.19) % 1.25 - 0.12) * W;
        const by = H * (0.1 + (i % 3) * 0.045) + Math.sin(t * 1.4 + i * 2) * 6;
        const flap = Math.sin(t * 7 + i * 1.7) * 5;
        ctx.beginPath();
        ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
        ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap);
        ctx.stroke();
      }
      // Đồi xa hai lớp, tán cây lấp ló trên sườn.
      const horizon = H * 0.17;
      const hillFar = mix('#4a7a68', '#8fbf8a', brightness * 0.75);
      ctx.fillStyle = hillFar;
      ctx.beginPath(); ctx.moveTo(0, horizon + 30);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, horizon - 14 + Math.sin(x * 0.005 + 0.6) * 20 + Math.sin(x * 0.013) * 8);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      const hillCol = mix('#3e6b4a', '#7fb069', brightness * 0.8);
      ctx.fillStyle = hillCol;
      ctx.beginPath(); ctx.moveTo(0, horizon + 34);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, horizon + 12 + Math.sin(x * 0.006 + 1.7) * 20 + Math.sin(x * 0.017) * 8);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      for (let i = 0; i < Math.floor(W / 46); i++) {
        const x = i * 46 + hash(`hill${i}`) * 30;
        const y = horizon + 16 + Math.sin(x * 0.006 + 1.7) * 20 + Math.sin(x * 0.017) * 8;
        const r = 7 + hash(`hillr${i}`) * 8;
        circle(x, y - r * 0.5, r, mix('#2f5d3a', '#5d9b52', brightness * 0.7));
        circle(x - r * 0.5, y - r * 0.15, r * 0.65, mix('#2f5d3a', '#4e8a44', brightness * 0.7));
      }

      // Mặt đất cỏ chuyển sắc theo ánh sáng game.
      const ground = ctx.createLinearGradient(0, horizon, 0, H);
      ground.addColorStop(0, mix('#4e7d42', '#93c968', brightness * 0.85));
      ground.addColorStop(1, mix('#3c6634', '#74ad50', brightness * 0.85));
      ctx.fillStyle = ground; ctx.fillRect(0, horizon + 10, W, H - horizon);

      // Ảnh vệ tinh thật của mảnh vườn, biến đổi đẳng cự.
      const sat = satRef.current;
      if (sat) {
        const kx = (sat.east - sat.west) / sat.canvas.width;
        const ky = (sat.north - sat.south) / sat.canvas.height;
        const [ox0, oy0] = toScreen(sat.west, sat.north);
        ctx.save();
        ctx.globalAlpha = 0.52;
        ctx.setTransform(dpr * ISO_X * s * kx, dpr * 0.5 * s * kx, dpr * -ISO_X * s * ky, dpr * 0.5 * s * ky, dpr * ox0, dpr * oy0);
        ctx.drawImage(sat.canvas, 0, 0);
        ctx.restore();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // Thảm cỏ trong đúng ranh vườn thật, vệt cắt cỏ xen kẽ.
      if (poly.length >= 3) {
        ctx.save();
        ctx.beginPath();
        poly.forEach((pt, i) => { const [sx, sy] = toScreen(pt.x, pt.y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
        ctx.closePath();
        ctx.fillStyle = sat ? 'rgba(126,178,84,.3)' : 'rgba(126,178,84,.72)';
        ctx.fill();
        ctx.clip();
        const stripeW = Math.max(26, s * 2.2);
        for (let x = -H; x < W + H; x += stripeW * 2) {
          ctx.fillStyle = 'rgba(255,255,235,.05)';
          ctx.beginPath();
          ctx.moveTo(x, H); ctx.lineTo(x + stripeW, H); ctx.lineTo(x + stripeW + H * 0.55, 0); ctx.lineTo(x + H * 0.55, 0);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.beginPath();
        poly.forEach((pt, i) => { const [sx, sy] = toScreen(pt.x, pt.y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255,247,214,.85)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]); ctx.stroke(); ctx.setLineDash([]);
      }

      // Đường mòn lát đá từ nhà xuống ruộng, cỏ mọc hai bên mép.
      const housePos = { x: focus.x - viewSpan * 0.4, y: focus.y + viewSpan * 0.08 };
      const [hx, hy] = toScreen(housePos.x, housePos.y);
      const [fx0, fy0] = toScreen(focus.x, focus.y);
      const pathPt = f => {
        const mx = (hx + fx0) / 2 - s * 1.2, my = (hy + fy0) / 2 + s * 0.8;
        const a = [hx, hy + s * 0.4], b = [fx0, fy0 + s * 0.6];
        return [(1 - f) * (1 - f) * a[0] + 2 * (1 - f) * f * mx + f * f * b[0],
                (1 - f) * (1 - f) * a[1] + 2 * (1 - f) * f * my + f * f * b[1]];
      };
      ctx.strokeStyle = 'rgba(216,190,140,.95)'; ctx.lineWidth = Math.max(9, s * 1.05); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.4);
      ctx.quadraticCurveTo((hx + fx0) / 2 - s * 1.2, (hy + fy0) / 2 + s * 0.8, fx0, fy0 + s * 0.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,160,110,.5)'; ctx.lineWidth = Math.max(9, s * 1.05);
      ctx.setLineDash([2, Math.max(6, s * 0.5)]);
      ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.4);
      ctx.quadraticCurveTo((hx + fx0) / 2 - s * 1.2, (hy + fy0) / 2 + s * 0.8, fx0, fy0 + s * 0.6); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i <= 14; i++) {
        const f = i / 14;
        const [px2, py2] = pathPt(f);
        const off = (hash(`path${i}`) - 0.5) * s * 0.55;
        ellipse(px2 + off, py2 + (hash(`pathy${i}`) - 0.5) * s * 0.3, s * (0.3 + hash(`paths${i}`) * 0.16), s * 0.17,
                i % 2 ? '#d9c9a8' : '#cbb894');
        ellipse(px2 + off - s * 0.08, py2 - s * 0.05, s * 0.16, s * 0.08, 'rgba(255,250,235,.55)');
      }

      // Cỏ và hoa dại quanh vườn (neo theo tọa độ thật).
      const stepM = s > 16 ? 5 : 9;
      const w00 = toWorld(-40, horizon), w10 = toWorld(W + 40, horizon), w01 = toWorld(-40, H + 40), w11 = toWorld(W + 40, H + 40);
      const gx0 = Math.floor(Math.min(w00.x, w10.x, w01.x, w11.x) / stepM) * stepM;
      const gx1 = Math.ceil(Math.max(w00.x, w10.x, w01.x, w11.x) / stepM) * stepM;
      const gy0 = Math.floor(Math.min(w00.y, w10.y, w01.y, w11.y) / stepM) * stepM;
      const gy1 = Math.ceil(Math.max(w00.y, w10.y, w01.y, w11.y) / stepM) * stepM;
      for (let gx = gx0; gx <= gx1; gx += stepM) for (let gy = gy0; gy <= gy1; gy += stepM) {
        const h = hash(`${gx}_${gy}`);
        if (h < 0.42) continue;
        const [sx, sy] = toScreen(gx + h * 3, gy + ((h * 7) % 1) * 3);
        if (sy < horizon + 6 || sy > H + 10) continue;
        ctx.strokeStyle = 'rgba(46,110,52,.75)'; ctx.lineWidth = Math.max(1.2, s * 0.045); ctx.lineCap = 'round';
        const sway = Math.sin(t * 1.6 + h * 24) * s * 0.05;
        ctx.beginPath();
        ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + sway, sy - s * 0.24, sx - s * 0.12 + sway, sy - s * 0.36);
        ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + sway, sy - s * 0.3, sx + s * 0.05 + sway, sy - s * 0.44);
        ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + sway, sy - s * 0.22, sx + s * 0.18 + sway, sy - s * 0.32);
        ctx.stroke();
        if (h > 0.86) circle(sx + sway, sy - s * 0.46, Math.max(2, s * 0.09), ['#ff8fab', '#ffd94d', '#ffffff'][Math.floor(h * 30) % 3]);
      }

      // Ô đất 2m × 2m đúng lưới vườn thật.
      const unlocked = p.farm?.unlocked || 0;
      const sorted = [...cells].sort((a, b) => (a.x - a.y) - (b.x - b.y));
      for (const cell of sorted) {
        const [cx, cy] = toScreen(cell.x, cell.y);
        if (cx < -s * 2.4 || cx > W + s * 2.4 || cy < -s * 2.4 || cy > H + s * 2.4) continue;
        const plot = p.plots?.[cell.id];
        const isOpen = cell.i < unlocked;
        if (!isOpen) {
          if (cell.i > unlocked + 300) continue; // chỉ hiện vành đất chờ mở quanh cụm đang chơi
          // Cỏ hoang chờ mở: thảm cỏ vân, bụi cỏ, hoa dại, đá nhỏ.
          diamond(cx, cy, s * 0.99, cell.h > 0.5 ? 'rgba(122,175,86,.4)' : 'rgba(106,160,76,.36)');
          if (s > 9) {
            ctx.strokeStyle = 'rgba(62,120,52,.65)'; ctx.lineWidth = Math.max(1.1, s * 0.04); ctx.lineCap = 'round';
            for (let k = 0; k < 4; k++) {
              const gx = cx + (hash(`${cell.id}g${k}`) - 0.5) * s * 1.05;
              const gy = cy + (hash(`${cell.id}gy${k}`) - 0.5) * s * 0.52;
              const swayG = Math.sin(t * 1.7 + cell.h * 22 + k) * s * 0.035;
              ctx.beginPath();
              ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + swayG, gy - s * 0.17, gx - s * 0.09 + swayG, gy - s * 0.27);
              ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + swayG, gy - s * 0.2, gx + s * 0.04 + swayG, gy - s * 0.33);
              ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + swayG, gy - s * 0.15, gx + s * 0.14 + swayG, gy - s * 0.24);
              ctx.stroke();
            }
            if (cell.h > 0.9) circle(cx + (cell.h - 0.95) * s * 4, cy - s * 0.18, Math.max(2, s * 0.085), cell.h > 0.955 ? '#ffd94d' : '#ff8fab');
            if (cell.h < 0.08) {
              ellipse(cx, cy + s * 0.02, s * 0.3, s * 0.13, '#9aa5a2');
              ellipse(cx - s * 0.07, cy - s * 0.05, s * 0.17, s * 0.09, '#c3cbc8');
            }
          }
          continue;
        }
        const pr = plot ? progress(plot, p.now) : 0;
        const ready = plot && pr >= 1;
        // Đất có vân luống: rãnh tối, sống luống sáng, hạt đất, đá vụn, ẩm khi tưới.
        diamond(cx, cy + s * 0.08, s * 1.0, 'rgba(60,40,18,.3)');
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.49); ctx.lineTo(cx + s * ISO_X * 0.98, cy);
        ctx.lineTo(cx, cy + s * 0.49); ctx.lineTo(cx - s * ISO_X * 0.98, cy);
        ctx.closePath(); ctx.clip();
        const soilGrad = ctx.createLinearGradient(cx, cy - s * 0.5, cx, cy + s * 0.5);
        if (plot?.watered) { soilGrad.addColorStop(0, '#7d5527'); soilGrad.addColorStop(1, '#5d3d1c'); }
        else if (ready) { soilGrad.addColorStop(0, '#a87a3e'); soilGrad.addColorStop(1, '#86602c'); }
        else { soilGrad.addColorStop(0, '#966e3a'); soilGrad.addColorStop(1, '#755128'); }
        ctx.fillStyle = soilGrad; ctx.fillRect(cx - s, cy - s * 0.55, s * 2, s * 1.1);
        if (s > 8) {
          // Ba sống luống chạy dọc ô.
          for (const f of [-0.5, 0, 0.5]) {
            const x0 = cx - s * ISO_X * 0.86 + f * s * ISO_X, y0 = cy + f * s * 0.5 - s * 0.43;
            const x1 = cx + s * ISO_X * 0.86 + f * s * ISO_X, y1 = cy + f * s * 0.5 + s * 0.43;
            ctx.strokeStyle = 'rgba(52,32,12,.5)'; ctx.lineWidth = Math.max(2, s * 0.11); ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x0, y0 + s * 0.045); ctx.lineTo(x1, y1 + s * 0.045); ctx.stroke();
            ctx.strokeStyle = plot?.watered ? 'rgba(190,150,95,.5)' : 'rgba(214,175,115,.65)';
            ctx.lineWidth = Math.max(1.6, s * 0.075);
            ctx.beginPath(); ctx.moveTo(x0, y0 - s * 0.03); ctx.lineTo(x1, y1 - s * 0.03); ctx.stroke();
          }
          // Hạt đất và đá vụn neo theo ô.
          for (let k = 0; k < 9; k++) {
            const gx = cx + (hash(`${cell.id}s${k}`) - 0.5) * s * 1.25;
            const gy = cy + (hash(`${cell.id}sy${k}`) - 0.5) * s * 0.62;
            ellipse(gx, gy, s * (0.035 + hash(`${cell.id}ss${k}`) * 0.05), s * 0.03,
                    k % 3 === 0 ? 'rgba(230,205,160,.8)' : 'rgba(70,45,20,.55)');
          }
          if (plot?.watered) {
            ellipse(cx - s * 0.28, cy + s * 0.14, s * 0.3, s * 0.1, 'rgba(140,200,235,.35)');
            ellipse(cx + s * 0.34, cy - s * 0.08, s * 0.24, s * 0.08, 'rgba(140,200,235,.28)');
          }
        }
        ctx.restore();
        diamond(cx, cy, s * 0.99, null, 'rgba(70,45,20,.5)');
        if (ready) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4 + cell.h * 9);
          ctx.save();
          ctx.shadowColor = 'rgba(255,205,60,.95)'; ctx.shadowBlur = 14 + pulse * 14;
          diamond(cx, cy, s * 0.98, null, `rgba(255,217,77,${0.75 + pulse * 0.25})`);
          ctx.restore();
        }
        if (plot) {
          if (s > 7) drawCrop(cx, cy, s, plot, pr, t, cell.h);
          else circle(cx, cy - s * 0.2, s * 0.3, '#' + (CROPS[plot.crop]?.color || 0x58b368).toString(16).padStart(6, '0'));
          if (ready && s > 10) {
            const bounce = Math.abs(Math.sin(t * 3.2 + cell.h * 8)) * s * 0.16;
            const by = cy - s * 1.62 - bounce;
            ctx.fillStyle = 'rgba(255,253,246,.96)';
            ctx.beginPath(); ctx.arc(cx, by, s * 0.34, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#e8bd2e'; ctx.lineWidth = 2; ctx.stroke();
            ctx.font = `${Math.round(s * 0.42)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(CROPS[plot.crop]?.icon || '🌱', cx, by + 1);
            for (let i = 0; i < 3; i++) {
              const a = t * 2.4 + i * 2.1 + cell.h * 9;
              circle(cx + Math.cos(a) * s * 0.62, cy - s * 0.7 + Math.sin(a) * s * 0.3, Math.max(1.6, s * 0.06), '#ffe98a');
            }
          } else if (s > 15 && pr > 0.03) {
            // Thanh tiến trình lớn của cây.
            const bw = s * 0.82;
            ctx.fillStyle = 'rgba(30,50,28,.55)';
            ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - s * 1.24, bw, Math.max(3.5, s * 0.11), 99); ctx.fill();
            ctx.fillStyle = '#8fe388';
            ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - s * 1.24, bw * pr, Math.max(3.5, s * 0.11), 99); ctx.fill();
          }
        }
        if (hoverRef.current?.id === cell.id && !p.readOnly) diamond(cx, cy, s * 1.0, 'rgba(255,255,255,.16)', 'rgba(255,255,255,.9)');
        if (p.selectedId === cell.id) {
          ctx.lineWidth = 2.6;
          diamond(cx, cy, s * 1.02, null, `rgba(255,217,77,${0.65 + 0.35 * Math.sin(t * 5)})`);
        }
      }

      // Ao nước: bờ cát, đá, mặt nước phản chiếu trời, gợn sóng, sen, sậy, vịt.
      const pond = { x: focus.x + viewSpan * 0.2, y: focus.y - viewSpan * 0.07 };
      const [px, py] = toScreen(pond.x, pond.y);
      const pondR = s * viewSpan * 0.068;
      ellipse(px + pondR * 0.16, py + pondR * 0.2, pondR * 1.66, pondR * 0.9, 'rgba(42,64,32,.25)');
      ellipse(px, py, pondR * 1.62, pondR * 0.86, '#d9c69c'); // bờ cát
      ellipse(px, py, pondR * 1.5, pondR * 0.78, '#b8a678');
      const water = ctx.createLinearGradient(px, py - pondR * 0.8, px, py + pondR * 0.8);
      water.addColorStop(0, mix('#7fd4e8', '#ffb37a', dusk * 0.55));
      water.addColorStop(0.55, mix('#3fa8c9', '#7a86a8', nightLite * 0.4));
      water.addColorStop(1, '#2a7d9e');
      ctx.beginPath(); ctx.ellipse(px, py, pondR * 1.44, pondR * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = water; ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.ellipse(px, py, pondR * 1.44, pondR * 0.72, 0, 0, Math.PI * 2); ctx.clip();
      // Vệt phản chiếu nắng / trời lay động.
      for (let i = 0; i < 9; i++) {
        const yy = py - pondR * 0.55 + i * pondR * 0.14;
        const ww = pondR * (0.5 + hash(`pond${i}`) * 0.85) * (1 - Math.abs(i - 4) * 0.09);
        const xx = px - pondR * 0.55 + Math.sin(t * 1.3 + i * 1.8) * pondR * 0.09 + hash(`pondx${i}`) * pondR * 0.5;
        ctx.strokeStyle = `rgba(255,255,240,${0.34 - Math.abs(i - 4) * 0.035})`;
        ctx.lineWidth = Math.max(1.6, s * 0.07); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + ww, yy); ctx.stroke();
      }
      ellipse(px - pondR * 0.42, py - pondR * 0.3, pondR * 0.62, pondR * 0.2, 'rgba(255,255,255,.32)');
      // Gợn sóng lan.
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.32 + i / 4) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - ph)})`; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(px + Math.sin(i * 7) * pondR * 0.55, py + Math.cos(i * 5) * pondR * 0.28,
                    pondR * (0.16 + ph * 0.8), pondR * (0.08 + ph * 0.4), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      // Lá sen + hoa sen.
      for (const [dx, dy, sc] of [[-0.85, 0.18, 1], [0.75, 0.3, 0.8], [0.15, -0.38, 0.7], [-0.3, 0.42, 0.62]]) {
        const lx = px + dx * pondR, ly = py + dy * pondR + Math.sin(t * 1.6 + dx * 6) * pondR * 0.02;
        ctx.beginPath();
        ctx.ellipse(lx, ly, pondR * 0.3 * sc, pondR * 0.17 * sc, 0, 0.35, Math.PI * 2 - 0.35);
        ctx.lineTo(lx, ly); ctx.closePath();
        ctx.fillStyle = '#3e8a5a'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,240,.4)'; ctx.lineWidth = 1;
        for (let k = 0; k < 5; k++) {
          ctx.beginPath(); ctx.moveTo(lx, ly);
          ctx.lineTo(lx + Math.cos(k * 1.25 + 0.6) * pondR * 0.27 * sc, ly + Math.sin(k * 1.25 + 0.6) * pondR * 0.15 * sc);
          ctx.stroke();
        }
      }
      flower(px - pondR * 0.82, py + pondR * 0.02, pondR * 0.16, '#ff8fab', '#ffd94d');
      flower(px + pondR * 0.68, py + pondR * 0.14, pondR * 0.12, '#ffb3c6', '#ffd94d');
      // Đá quanh bờ + sậy, cỏ nến.
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2 + 0.24;
        const rx = px + Math.cos(a) * pondR * 1.56, ry = py + Math.sin(a) * pondR * 0.84;
        if (Math.sin(a) < -0.55) continue;
        ellipse(rx, ry, pondR * (0.13 + hash(`prock${i}`) * 0.09), pondR * 0.09, i % 2 ? '#a8b0ae' : '#8f9a98');
        ellipse(rx - pondR * 0.04, ry - pondR * 0.035, pondR * 0.07, pondR * 0.04, 'rgba(255,255,255,.5)');
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const rx = px + side * pondR * (1.32 + hash(`reed${side}${i}`) * 0.2);
          const ry = py - pondR * 0.34 + i * pondR * 0.13;
          const swayR = Math.sin(t * 1.7 + i * 1.3 + side) * pondR * 0.045;
          ctx.strokeStyle = '#4e8a4a'; ctx.lineWidth = Math.max(1.4, s * 0.045); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(rx + swayR, ry - pondR * 0.5, rx + swayR * 1.7, ry - pondR * (0.78 + hash(`reedh${i}`) * 0.3));
          ctx.stroke();
          if (i % 2 === 0) rellipse(rx + swayR * 1.7, ry - pondR * 0.82, pondR * 0.05, pondR * 0.16, swayR * 0.02, '#7a4a21');
        }
      }
      // Vịt bơi để lại vệt sóng.
      const duckA = t * 0.2;
      const dxp = px + Math.cos(duckA) * pondR * 0.66, dyp = py + Math.sin(duckA) * pondR * 0.34;
      const duckDir = Math.sin(duckA) > 0 ? -1 : 1;
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.ellipse(dxp - duckDir * s * 0.3 * i, dyp + s * 0.05, s * 0.24 * i, s * 0.1 * i, 0, -0.7, 0.7);
        ctx.stroke();
      }
      ellipse(dxp, dyp + s * 0.06, s * 0.42, s * 0.14, 'rgba(30,80,100,.3)');
      ellipse(dxp, dyp, s * 0.4, s * 0.24, '#ffffff');
      ellipse(dxp - duckDir * s * 0.1, dyp - s * 0.04, s * 0.27, s * 0.16, '#f0e8d8');
      ctx.beginPath();
      ctx.moveTo(dxp - duckDir * s * 0.36, dyp - s * 0.08);
      ctx.lineTo(dxp - duckDir * s * 0.58, dyp - s * 0.3);
      ctx.lineTo(dxp - duckDir * s * 0.3, dyp + s * 0.08);
      ctx.closePath(); ctx.fillStyle = '#f7f2e4'; ctx.fill();
      circle(dxp + duckDir * s * 0.36, dyp - s * 0.28, s * 0.19, '#ffffff');
      ellipse(dxp + duckDir * s * 0.56, dyp - s * 0.24, s * 0.13, s * 0.07, '#f2a33c');
      circle(dxp + duckDir * s * 0.4, dyp - s * 0.33, Math.max(1.4, s * 0.035), '#26351f');

      // Hàng rào quanh đúng ranh vườn thật.
      if (poly.length >= 3 && s > 3.2) {
        ctx.strokeStyle = 'rgba(138,97,52,.95)'; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
        for (const lift of [0.52, 0.26]) {
          ctx.beginPath();
          poly.forEach((pt, i) => { const [sx, sy] = toScreen(pt.x, pt.y); i ? ctx.lineTo(sx, sy - s * lift) : ctx.moveTo(sx, sy - s * lift); });
          ctx.closePath(); ctx.stroke();
        }
        ctx.fillStyle = '#7a4a21';
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(len / 2.4));
          if (n > 220) continue;
          for (let k = 0; k < n; k++) {
            const [sx, sy] = toScreen(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n);
            if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
            ctx.fillRect(sx - Math.max(1.4, s * 0.055), sy - s * 0.68, Math.max(2.8, s * 0.11), s * 0.68);
          }
        }
      }

      // Công trình, cây, vật nuôi vẽ theo chiều sâu.
      const depth = o => o.x - o.y;
      const entities = [];
      const rowY = viewSpan * 0.24;
      const kinds = ['house', 'barn',
        ...(p.buildings?.may_xay ? ['may_xay'] : []),
        ...(p.buildings?.bep ? ['bep'] : []),
        ...(p.buildings?.xuong_rang ? ['xuong_rang'] : [])];
      const spots = kinds.map((kind, i) => [kind, (i - (kinds.length - 1) / 2) * 0.17]);
      // Hàng nhà chạy dọc trục đông bắc để hiện ngang trên màn hình.
      spots.forEach(([kind, f]) => {
        const off = f * viewSpan;
        entities.push({ kind: 'building', building: kind, x: focus.x - rowY + off, y: focus.y + rowY + off });
      });
      trees.forEach(tr => entities.push({ kind: 'tree', ...tr }));
      bushes.forEach(b => entities.push({ kind: 'bush', ...b }));
      rocks.forEach(r => entities.push({ kind: 'rock', ...r }));
      // Đèn sân.
      entities.push({ kind: 'lamp', x: focus.x - viewSpan * 0.18, y: focus.y - viewSpan * 0.05 });
      entities.push({ kind: 'lamp', x: focus.x + viewSpan * 0.2, y: focus.y + viewSpan * 0.16 });

      const flock = flockRef.current;
      let gaSeen = 0, boSeen = 0;
      flock.forEach(a => {
        const visible = a.kind === 'ga' ? gaSeen++ < (p.animals?.ga || 0) : boSeen++ < (p.animals?.bo || 0);
        if (!visible) return;
        const dx = a.tx - a.x, dy = a.ty - a.y, dist = Math.hypot(dx, dy);
        let moving = false;
        if (dist < 0.5) {
          a.wait -= dt;
          if (a.wait <= 0) {
            const home = a.kind === 'ga'
              ? { x: focus.x - viewSpan * 0.08, y: focus.y + viewSpan * 0.06, r: viewSpan * 0.3 }
              : { x: focus.x - viewSpan * 0.32, y: focus.y + viewSpan * 0.16, r: viewSpan * 0.26 };
            a.tx = home.x + (Math.random() - 0.5) * home.r * 2;
            a.ty = home.y + (Math.random() - 0.5) * home.r * 1.5;
            a.wait = 1 + Math.random() * 4;
          }
        } else {
          moving = true;
          a.x += dx / dist * a.speed * dt;
          a.y += dy / dist * a.speed * dt;
          const screenDx = (dx + dy); // hướng trên màn hình
          if (Math.abs(screenDx) > 0.15) a.dir = screenDx > 0 ? 1 : -1;
        }
        entities.push({ kind: 'animal', animal: a, moving, x: a.x, y: a.y });
      });

      entities.sort((a, b) => depth(a) - depth(b));
      for (const e of entities) {
        const [sx, sy] = toScreen(e.x, e.y);
        if (sx < -s * 9 || sx > W + s * 9 || sy < -s * 10 || sy > H + s * 4) continue;
        if (e.kind === 'building') drawBuilding(e.building, sx, sy, s * 0.8, t, duskGlow);
        else if (e.kind === 'tree') drawTree(sx, sy, s * 0.52 * e.s, t, e.h);
        else if (e.kind === 'bush') drawBush(sx, sy, s * 0.55 * e.s, t, e.h);
        else if (e.kind === 'rock') drawRock(sx, sy, s * 0.55 * e.s, e.h);
        else if (e.kind === 'animal') {
          if (e.animal.kind === 'ga') drawChicken(sx, sy, s * 0.8, t, e.animal, e.moving);
          else drawCow(sx, sy, s * 0.85, t, e.animal, e.moving);
        } else if (e.kind === 'lamp') {
          ctx.strokeStyle = '#5d4037'; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - s * 2.5); ctx.stroke();
          if (duskGlow > 0.15) {
            const g = ctx.createRadialGradient(sx, sy - s * 2.65, 0, sx, sy - s * 2.65, s * 3.4);
            g.addColorStop(0, `rgba(255,205,100,${0.55 * duskGlow})`); g.addColorStop(1, 'rgba(255,205,100,0)');
            ctx.fillStyle = g; ctx.fillRect(sx - s * 3.4, sy - s * 6, s * 6.8, s * 6.8);
          }
          circle(sx, sy - s * 2.65, Math.max(3, s * 0.2), duskGlow > 0.15 ? '#ffd94d' : '#f3e5c3');
        }
      }

      // Biển tên nông trại.
      if (ownerName) {
        const [hx2, hy2] = toScreen(housePos.x, housePos.y);
        const sx = hx2 - s * 4.6, sy = hy2 + s * 0.7;
        const label = `🌾 ${ownerName}`;
        ctx.font = `800 ${Math.max(13, s * 0.62)}px system-ui`;
        const tw = ctx.measureText(label).width + s * 0.9;
        const by = sy - s * 1.5 + Math.sin(t * 1.6) * s * 0.04;
        ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = Math.max(3, s * 0.14); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx - tw * 0.32, sy + s * 0.5); ctx.lineTo(sx - tw * 0.32, by + s * 0.4);
        ctx.moveTo(sx + tw * 0.32, sy + s * 0.5); ctx.lineTo(sx + tw * 0.32, by + s * 0.4);
        ctx.stroke();
        ctx.fillStyle = 'rgba(122,74,33,.94)';
        ctx.beginPath(); ctx.roundRect(sx - tw / 2, by - s * 0.55, tw, s * 1.1, s * 0.32); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,200,.8)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, sx, by + 1);
      }

      // Hiệu ứng hạt và chữ bay.
      fxRef.current = fxRef.current.filter(f => (f.life += dt) < f.max);
      for (const f of fxRef.current) {
        const k = f.life / f.max;
        const [sx, sy] = toScreen(f.x, f.y);
        const rise = (f.vy || 2) * f.life * s;
        ctx.globalAlpha = 1 - k * k;
        if (f.text) {
          ctx.font = `900 ${Math.max(15, s * 0.72)}px system-ui`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(90,60,0,.75)';
          ctx.strokeText(f.text, sx, sy - s * 1.3 - rise);
          ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy - s * 1.3 - rise);
        } else if (f.coin) {
          circle(sx + (f.vx || 0) * f.life * s, sy - s * 0.6 - rise, Math.max(3, s * 0.17), '#ffd94d');
          circle(sx + (f.vx || 0) * f.life * s, sy - s * 0.6 - rise, Math.max(1.6, s * 0.09), '#ffb300');
        } else {
          circle(sx + (f.vx || 0) * f.life * s, sy - s * 0.4 - rise, Math.max(2, s * 0.11) * (1 - k * 0.5), f.color);
        }
      }
      ctx.globalAlpha = 1;

      // Phủ ấm hoàng hôn game rất nhẹ + viền tối mềm cho chiều sâu.
      if (dusk > 0.03) { ctx.fillStyle = `rgba(255,150,80,${dusk * 0.09})`; ctx.fillRect(0, 0, W, H); }
      if (nightLite > 0.03) { ctx.fillStyle = `rgba(40,60,110,${nightLite * 0.1})`; ctx.fillRect(0, 0, W, H); }
      const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
      vig.addColorStop(0, 'rgba(30,50,25,0)'); vig.addColorStop(1, 'rgba(30,50,25,.16)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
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
    <div ref={wrapRef} className="farm2d" aria-label="Nông trại 2D trên mảnh vườn thật">
      <canvas ref={canvasRef} />
      <div className="farm2d-controls">
        <button type="button" aria-label="Phóng to" onClick={() => camRef.current.zoomBy?.(1.25)}>＋</button>
        <button type="button" aria-label="Thu nhỏ" onClick={() => camRef.current.zoomBy?.(0.8)}>－</button>
        <button type="button" aria-label="Về giữa vườn" onClick={() => camRef.current.fit?.()}>⌂</button>
      </div>
    </div>
  );
}
