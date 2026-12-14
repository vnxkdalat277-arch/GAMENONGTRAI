'use client';
import { useEffect, useMemo, useRef } from 'react';
import { CROPS, progress } from '../lib/game';

// Nông trại 2D đẳng cự vẽ bằng Canvas trên đúng mảnh vườn thật:
// hình dáng khoanh vùng là bố cục game, ô đất 2m × 2m theo lưới thật,
// ngày đêm theo giờ địa phương tại vườn, thời tiết thật Open-Meteo.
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

export default function Farm2D({ farm, plots, buildings, animals, weather, now, selectedId, onCell, readOnly, ownerName }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = { plots, buildings, animals, weather, now, selectedId, onCell, readOnly, farm };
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
    const viewSpan = clamp(span * 0.6, 32, 92);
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
    const clouds = Array.from({ length: 8 }, () => ({ x: rnd(), y: 0.03 + rnd() * 0.16, s: 0.7 + rnd() * 1.1, v: 0.004 + rnd() * 0.008 }));
    const stars = Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd() * 0.42, r: 0.6 + rnd() * 1.5, tw: rnd() * 9 }));
    const rain = Array.from({ length: 220 }, () => ({ x: rnd(), y: rnd(), v: 0.55 + rnd() * 0.5 }));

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
      // Chừa chỗ cho hàng nhà phía tây bắc và ao phía đông nam.
      pts.push(iso(focus.x - viewSpan * 0.44, focus.y + viewSpan * 0.1));
      pts.push(iso(focus.x + viewSpan * 0.12, focus.y + viewSpan * 0.42));
      pts.push(iso(focus.x + viewSpan * 0.3, focus.y - viewSpan * 0.26));
      pts.push(iso(focus.x - viewSpan * 0.3, focus.y - viewSpan * 0.22));
      const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
      const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
      cam.scale = clamp(Math.min(W / Math.max(10, maxX - minX), H / Math.max(10, (maxY - minY) + 7)) * 1.16, 5, 48);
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

    function drawCrop(cx, cy, u, plot, p, t, h) {
      const crop = CROPS[plot.crop] || CROPS.rau;
      const sway = Math.sin(t * 1.8 + h * 20) * u * 0.035 * (0.4 + p);
      const base = cy + u * 0.08;
      if (p < 0.18) { // mầm non
        ctx.strokeStyle = '#4e9b47'; ctx.lineWidth = Math.max(1.5, u * 0.05); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx, base); ctx.quadraticCurveTo(cx + sway, base - u * 0.22, cx + sway * 1.4, base - u * 0.34); ctx.stroke();
        ellipse(cx - u * 0.13 + sway, base - u * 0.3, u * 0.15, u * 0.08, '#69b95c');
        ellipse(cx + u * 0.14 + sway, base - u * 0.36, u * 0.16, u * 0.085, '#7cc96e');
        return;
      }
      const col = '#' + crop.color.toString(16).padStart(6, '0');
      const fruit = '#' + crop.fruit.toString(16).padStart(6, '0');
      const grow = 0.45 + p * 0.75;
      if (plot.crop === 'lua') {
        ctx.lineCap = 'round';
        for (let i = -2; i <= 2; i++) {
          const bx = cx + i * u * 0.16, topY = base - u * (0.55 + p * 0.55) - Math.abs(i) * -u * 0.04;
          ctx.strokeStyle = p > 0.7 ? '#c9a83c' : '#7fae4c'; ctx.lineWidth = Math.max(1.4, u * 0.045);
          ctx.beginPath(); ctx.moveTo(bx, base); ctx.quadraticCurveTo(bx + sway * 0.6, (base + topY) / 2, bx + sway + i * u * 0.05, topY); ctx.stroke();
          if (p > 0.55) for (let k = 0; k < 4; k++) ellipse(bx + sway + i * u * 0.05 + (k % 2 ? u * 0.06 : -u * 0.06), topY + k * u * 0.09, u * 0.055, u * 0.085, p > 0.85 ? '#f2d16b' : '#e3c96a');
        }
        return;
      }
      if (plot.crop === 'rau') {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + h * 3;
          const lx = cx + Math.cos(a) * u * 0.3 * grow + sway * 0.5;
          const ly = base - u * 0.12 - Math.abs(Math.sin(a)) * u * 0.16 * grow;
          ellipse(lx, ly, u * 0.24 * grow, u * 0.13 * grow, i % 2 ? '#58b368' : '#6fc47a');
        }
        ellipse(cx + sway * 0.5, base - u * 0.24 * grow, u * 0.26 * grow, u * 0.16 * grow, '#7fd08a');
        return;
      }
      // Cây bụi có quả: cà chua, dâu, cà phê.
      ctx.strokeStyle = '#5d7a3a'; ctx.lineWidth = Math.max(2, u * 0.07); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, base); ctx.quadraticCurveTo(cx + sway * 0.5, base - u * 0.4 * grow, cx + sway, base - u * 0.62 * grow); ctx.stroke();
      const blobs = [[0, -0.78, 0.42], [-0.34, -0.58, 0.32], [0.34, -0.6, 0.33], [-0.16, -0.42, 0.27], [0.18, -0.4, 0.27]];
      blobs.forEach(([dx, dy, r], i) => {
        circle(cx + dx * u * grow + sway, base + dy * u * grow, r * u * grow, i % 2 ? col : mix(col, '#a8d97a', 0.35));
      });
      if (p > 0.6) {
        const n = plot.crop === 'ca_phe' ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const a = h * 20 + i * 2.4, rr = u * (0.16 + (i % 3) * 0.14) * grow;
          const fx = cx + Math.cos(a) * rr + sway, fy = base - u * 0.62 * grow + Math.sin(a) * rr * 0.75;
          const fr = u * (0.07 + (p - 0.6) * 0.16);
          circle(fx, fy, fr, fruit);
          circle(fx - fr * 0.3, fy - fr * 0.3, fr * 0.32, 'rgba(255,255,255,.65)');
        }
      }
    }

    function drawBuilding(kind, cx, cy, u, t, night) {
      // u = px cho 1 mét; nhà rộng khoảng 6-8 mét.
      ellipse(cx, cy + u * 0.4, u * 3.6, u * 1.15, 'rgba(40,60,30,.22)');
      const wall = (w, h, color, dx = 0) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx + dx - w / 2, cy); ctx.lineTo(cx + dx + w / 2, cy);
        ctx.lineTo(cx + dx + w / 2, cy - h); ctx.lineTo(cx + dx - w / 2, cy - h);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.13)';
        ctx.fillRect(cx + dx + w / 2 - w * 0.18, cy - h, w * 0.18, h);
      };
      const roofTop = (w, h, yBase, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx - w / 2 - u * 0.35, yBase); ctx.lineTo(cx, yBase - h); ctx.lineTo(cx + w / 2 + u * 0.35, yBase);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.16)';
        ctx.beginPath(); ctx.moveTo(cx - w / 2 - u * 0.35, yBase); ctx.lineTo(cx, yBase - h); ctx.lineTo(cx, yBase); ctx.closePath(); ctx.fill();
      };
      const win = (x, y, s) => {
        ctx.fillStyle = night > 0.4 ? '#ffd94d' : '#bfe3f2';
        ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.18); ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,30,.7)'; ctx.lineWidth = Math.max(1, u * 0.045); ctx.stroke();
        if (night > 0.4) { const g = ctx.createRadialGradient(x, y, 0, x, y, s * 2.4); g.addColorStop(0, 'rgba(255,210,90,.5)'); g.addColorStop(1, 'rgba(255,210,90,0)'); ctx.fillStyle = g; ctx.fillRect(x - s * 2.4, y - s * 2.4, s * 4.8, s * 4.8); }
      };
      if (kind === 'house') {
        wall(u * 6, u * 3.1, '#f7ead0');
        roofTop(u * 6, u * 2.5, cy - u * 3.1, '#c65b39');
        ctx.fillStyle = '#8a5a33'; ctx.beginPath(); ctx.roundRect(cx - u * 0.55, cy - u * 2.1, u * 1.1, u * 2.1, u * 0.5); ctx.fill();
        circle(cx + u * 0.32, cy - u * 1.05, u * 0.09, '#ffd94d');
        win(cx - u * 1.9, cy - u * 1.9, u * 1.05); win(cx + u * 1.9, cy - u * 1.9, u * 1.05);
        // Giàn hoa trước nhà.
        for (let i = 0; i < 7; i++) circle(cx - u * 2.6 + i * u * 0.42, cy + u * 0.28 + Math.sin(i * 2.1) * u * 0.08, u * 0.17, ['#e5486c', '#ffd94d', '#ff8fab'][i % 3]);
      } else if (kind === 'barn') {
        wall(u * 7, u * 3.5, '#b74a32');
        roofTop(u * 7, u * 2.7, cy - u * 3.5, '#7a4a2b');
        ctx.fillStyle = '#f3e5c3'; ctx.fillRect(cx - u * 1.25, cy - u * 2.7, u * 2.5, u * 2.7);
        ctx.strokeStyle = '#a63d2a'; ctx.lineWidth = u * 0.14;
        ctx.beginPath(); ctx.moveTo(cx - u * 1.25, cy - u * 2.7); ctx.lineTo(cx + u * 1.25, cy); ctx.moveTo(cx + u * 1.25, cy - u * 2.7); ctx.lineTo(cx - u * 1.25, cy); ctx.stroke();
        win(cx, cy - u * 4.1, u * 0.95);
        // Kiện rơm.
        ellipse(cx + u * 3.1, cy + u * 0.15, u * 0.85, u * 0.62, '#e8c95e');
        ellipse(cx + u * 3.1, cy + u * 0.1, u * 0.5, u * 0.36, '#f2d98a');
      } else if (kind === 'may_xay') {
        wall(u * 4.6, u * 2.9, '#e3d3ac');
        roofTop(u * 4.6, u * 2, cy - u * 2.9, '#8a6d3b');
        win(cx - u * 1.1, cy - u * 1.8, u * 0.9);
        ctx.fillStyle = '#8a5a33'; ctx.fillRect(cx + u * 0.5, cy - u * 2, u * 1.05, u * 2);
        // Tháp cối xay gió quay.
        const tx = cx + u * 3.4;
        ctx.fillStyle = '#b08b57';
        ctx.beginPath(); ctx.moveTo(tx - u * 0.55, cy); ctx.lineTo(tx - u * 0.28, cy - u * 5.6); ctx.lineTo(tx + u * 0.28, cy - u * 5.6); ctx.lineTo(tx + u * 0.55, cy); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(tx, cy - u * 5.9); ctx.rotate(t * 0.8);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#f7efda';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(u * 0.34, -u * 2.5); ctx.lineTo(-u * 0.12, -u * 2.5); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(120,90,50,.6)'; ctx.lineWidth = Math.max(1, u * 0.04); ctx.stroke();
        }
        ctx.restore();
        circle(tx, cy - u * 5.9, u * 0.22, '#7a4a21');
      } else if (kind === 'bep') {
        wall(u * 5.2, u * 2.8, '#f0e2c4');
        roofTop(u * 5.2, u * 2.1, cy - u * 2.8, '#4e7a51');
        win(cx - u * 1.5, cy - u * 1.7, u * 0.95); win(cx + u * 1.5, cy - u * 1.7, u * 0.95);
        ctx.fillStyle = '#8a5a33'; ctx.fillRect(cx - u * 0.5, cy - u * 1.9, u, u * 1.9);
        // Ống khói + khói bay.
        ctx.fillStyle = '#9a8f85'; ctx.fillRect(cx + u * 1.7, cy - u * 5.1, u * 0.62, u * 1.7);
        for (let i = 0; i < 4; i++) {
          const ph = (t * 0.35 + i * 0.25) % 1;
          circle(cx + u * 2 + Math.sin(t + i * 2) * u * 0.22 + ph * u * 0.9, cy - u * 5.3 - ph * u * 2.2, u * (0.24 + ph * 0.4), `rgba(255,255,255,${0.55 * (1 - ph)})`);
        }
      } else if (kind === 'xuong_rang') {
        wall(u * 5.6, u * 3.3, '#d8c2a4');
        roofTop(u * 5.6, u * 2.2, cy - u * 3.3, '#5d4037');
        win(cx - u * 1.6, cy - u * 2, u * 0.95); win(cx + u * 0.2, cy - u * 2, u * 0.95);
        ctx.fillStyle = '#6e4a26'; ctx.fillRect(cx + u * 1.5, cy - u * 2.2, u * 1.15, u * 2.2);
        // Silo kim loại.
        const sx = cx + u * 3.9;
        const grad = ctx.createLinearGradient(sx - u, 0, sx + u, 0);
        grad.addColorStop(0, '#9aa5ad'); grad.addColorStop(0.45, '#e3e9ec'); grad.addColorStop(1, '#8b959c');
        ctx.fillStyle = grad; ctx.fillRect(sx - u, cy - u * 4.6, u * 2, u * 4.6);
        ctx.beginPath(); ctx.ellipse(sx, cy - u * 4.6, u, u * 0.55, 0, Math.PI, 0); ctx.fillStyle = '#c3ccd1'; ctx.fill();
      }
    }

    function drawTree(cx, cy, u, t, h) {
      ellipse(cx, cy + u * 0.25, u * 1.25, u * 0.42, 'rgba(40,60,30,.2)');
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = u * 0.34; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + u * 0.12, cy - u * 1.1, cx, cy - u * 1.9); ctx.stroke();
      const sway = Math.sin(t * 1.3 + h * 20) * u * 0.07;
      const greens = ['#2f6b35', '#3e8a44', '#55a854'];
      [[0, -2.9, 1.5], [-1.05, -2.25, 1.05], [1.05, -2.3, 1.1], [0, -2.05, 1.2]].forEach(([dx, dy, r], i) => {
        circle(cx + dx * u + sway, cy + dy * u, r * u, greens[i % 3]);
      });
      circle(cx - u * 0.4 + sway, cy - u * 3.25, u * 0.55, 'rgba(255,255,255,.14)');
      if (h > 0.45) for (let i = 0; i < 6; i++) {
        const a = h * 30 + i * 1.15;
        circle(cx + Math.cos(a) * u * 1.05 + sway, cy - u * 2.55 + Math.sin(a) * u * 0.75, u * 0.14, '#e5484d');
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

      // Ngày đêm theo giờ địa phương thật tại vườn.
      const offset = p.weather?.utcOffset ?? 25200;
      const localSec = (((p.now + offset) % 86400) + 86400) % 86400;
      const hour = localSec / 3600;
      const sunAngle = ((hour - 6) / 12) * Math.PI;
      const dayness = clamp(Math.sin(sunAngle), 0, 1);
      const dusk = clamp(1 - Math.abs(Math.sin(sunAngle)) * 2.4, 0, 1) * (hour > 4.5 && hour < 19.5 ? 1 : 0);
      const night = clamp(1 - dayness * 1.9, 0, 1);
      const raining = (p.weather?.precip || 0) > 0.2 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(p.weather?.code);
      const cloudy = raining || [2, 3, 45, 48].includes(p.weather?.code);
      const foggy = [45, 48].includes(p.weather?.code);

      // Bầu trời.
      const light = clamp(0.38 + dayness * 0.62, 0, 1);
      let skyTop = mix('#16233f', '#6fc3e8', Math.pow(light, 0.7));
      let skyBot = mix('#2a3a5e', '#dff3e2', Math.pow(light, 0.7));
      if (dusk > 0.05) { skyTop = mix(skyTop.startsWith('#') ? skyTop : '#6fc3e8', '#7a5a8c', dusk * 0.4); skyBot = mix('#dff3e2', '#ffb37a', dusk * 0.75); }
      if (raining) { skyTop = mix('#3d4c5c', '#6b7c8c', dayness); skyBot = mix('#55636f', '#9db3a8', dayness); }
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

      // Sao, mặt trời, mặt trăng.
      if (night > 0.15) stars.forEach(st => {
        ctx.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + st.tw)));
        circle(st.x * W, st.y * H, st.r, '#ffffff');
      });
      ctx.globalAlpha = 1;
      if (dayness > 0.02 && !raining) {
        const sunX = W * (0.12 + 0.76 * clamp((hour - 6) / 12, 0, 1));
        const sunY = H * 0.34 - Math.sin(sunAngle) * H * 0.26;
        const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 90);
        g.addColorStop(0, 'rgba(255,236,170,.95)'); g.addColorStop(0.35, 'rgba(255,214,100,.45)'); g.addColorStop(1, 'rgba(255,214,100,0)');
        ctx.fillStyle = g; ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
        circle(sunX, sunY, 24, dusk > 0.4 ? '#ffb37a' : '#ffe98a');
      }
      if (night > 0.25) {
        const mx = W * 0.84, my = H * 0.13;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, 64);
        g.addColorStop(0, 'rgba(240,244,220,.55)'); g.addColorStop(1, 'rgba(240,244,220,0)');
        ctx.fillStyle = g; ctx.fillRect(mx - 64, my - 64, 128, 128);
        circle(mx, my, 19, '#f4f1de');
        circle(mx - 7, my - 4, 16, skyTop);
      }
      // Mây trôi.
      clouds.forEach((cl, i) => {
        if (!cloudy && i > 4) return;
        cl.x += cl.v * dt * (raining ? 2.2 : 1);
        if (cl.x > 1.25) cl.x = -0.25;
        const cx = cl.x * W, cy = cl.y * H, cs = cl.s * Math.min(W, 900) * 0.055;
        const col = raining ? 'rgba(120,135,150,.92)' : cloudy ? 'rgba(235,240,244,.92)' : 'rgba(255,255,255,.88)';
        ellipse(cx, cy, cs * 1.5, cs * 0.52, col);
        ellipse(cx - cs * 0.8, cy + cs * 0.14, cs * 0.95, cs * 0.4, col);
        ellipse(cx + cs * 0.85, cy + cs * 0.12, cs, cs * 0.42, col);
        ellipse(cx + cs * 0.1, cy - cs * 0.34, cs * 0.85, cs * 0.46, col);
      });
      // Đồi xa.
      const horizon = H * 0.17;
      const hillCol = mix('#1e3a2e', raining ? '#5d7a68' : '#7fb069', Math.pow(light, 0.8));
      ctx.fillStyle = hillCol;
      ctx.beginPath(); ctx.moveTo(0, horizon + 26);
      for (let x = 0; x <= W; x += 24) ctx.lineTo(x, horizon + Math.sin(x * 0.006 + 1.7) * 22 + Math.sin(x * 0.017) * 9);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

      // Mặt đất cỏ.
      const ground = ctx.createLinearGradient(0, horizon, 0, H);
      ground.addColorStop(0, mix('#274a30', raining ? '#5e8a4e' : '#86bd5e', Math.pow(light, 0.75)));
      ground.addColorStop(1, mix('#1d3a26', raining ? '#4c7440' : '#679c48', Math.pow(light, 0.75)));
      ctx.fillStyle = ground; ctx.fillRect(0, horizon + 8, W, H - horizon);

      // Ảnh vệ tinh thật của mảnh vườn, biến đổi đẳng cự.
      const sat = satRef.current;
      if (sat) {
        const kx = (sat.east - sat.west) / sat.canvas.width;
        const ky = (sat.north - sat.south) / sat.canvas.height;
        const [ox0, oy0] = toScreen(sat.west, sat.north);
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.setTransform(dpr * ISO_X * s * kx, dpr * 0.5 * s * kx, dpr * -ISO_X * s * ky, dpr * 0.5 * s * ky, dpr * ox0, dpr * oy0);
        ctx.drawImage(sat.canvas, 0, 0);
        ctx.restore();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // Thảm cỏ trong đúng ranh vườn thật.
      if (poly.length >= 3) {
        ctx.beginPath();
        poly.forEach((pt, i) => { const [sx, sy] = toScreen(pt.x, pt.y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
        ctx.closePath();
        ctx.fillStyle = sat ? 'rgba(119,169,79,.34)' : 'rgba(119,169,79,.75)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,247,214,.85)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]); ctx.stroke(); ctx.setLineDash([]);
      }

      // Đường mòn từ nhà xuống ruộng + ao nhỏ.
      const housePos = { x: focus.x - viewSpan * 0.4, y: focus.y + viewSpan * 0.08 };
      const [hx, hy] = toScreen(housePos.x, housePos.y);
      const [fx0, fy0] = toScreen(focus.x, focus.y);
      ctx.strokeStyle = 'rgba(222,199,152,.9)'; ctx.lineWidth = Math.max(7, s * 0.85); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.4);
      ctx.quadraticCurveTo((hx + fx0) / 2 - s * 1.2, (hy + fy0) / 2 + s * 0.8, fx0, fy0 + s * 0.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,160,110,.55)'; ctx.lineWidth = Math.max(2, s * 0.16); ctx.setLineDash([s * 0.5, s * 0.42]);
      ctx.beginPath(); ctx.moveTo(hx, hy + s * 0.4);
      ctx.quadraticCurveTo((hx + fx0) / 2 - s * 1.2, (hy + fy0) / 2 + s * 0.8, fx0, fy0 + s * 0.6); ctx.stroke(); ctx.setLineDash([]);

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
          diamond(cx, cy, s * 0.98, cell.h > 0.5 ? 'rgba(116,168,84,.5)' : 'rgba(104,156,74,.5)');
          if (cell.h > 0.93 && s > 12) circle(cx, cy - s * 0.12, Math.max(2, s * 0.09), cell.h > 0.965 ? '#ffd94d' : '#ff8fab');
          continue;
        }
        const pr = plot ? progress(plot, p.now) : 0;
        const ready = plot && pr >= 1;
        // Bóng mềm + đất.
        diamond(cx, cy + s * 0.07, s * 0.99, 'rgba(60,40,18,.28)');
        const soilCol = ready ? '#9a6b32' : plot ? (plot.watered ? '#6e4a26' : '#7d5527') : '#8a6134';
        diamond(cx, cy, s * 0.98, soilCol, 'rgba(70,45,20,.55)');
        // Luống đất.
        if (s > 9) {
          ctx.strokeStyle = 'rgba(60,38,16,.4)'; ctx.lineWidth = Math.max(1, s * 0.045);
          for (const f of [-0.45, 0, 0.45]) {
            ctx.beginPath();
            ctx.moveTo(cx - s * ISO_X * 0.82 + f * s * ISO_X, cy + f * s * 0.5 - s * 0.41);
            ctx.lineTo(cx + s * ISO_X * 0.82 + f * s * ISO_X, cy + f * s * 0.5 + s * 0.41);
            ctx.stroke();
          }
        }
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
            const bw = s * 1.05;
            ctx.fillStyle = 'rgba(30,50,28,.55)';
            ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - s * 1.32, bw, Math.max(4, s * 0.14), 99); ctx.fill();
            ctx.fillStyle = '#8fe388';
            ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - s * 1.32, bw * pr, Math.max(4, s * 0.14), 99); ctx.fill();
          }
        }
        if (hoverRef.current?.id === cell.id && !p.readOnly) diamond(cx, cy, s * 1.0, 'rgba(255,255,255,.16)', 'rgba(255,255,255,.9)');
        if (p.selectedId === cell.id) {
          ctx.lineWidth = 2.6;
          diamond(cx, cy, s * 1.02, null, `rgba(255,217,77,${0.65 + 0.35 * Math.sin(t * 5)})`);
        }
      }

      const pond = { x: focus.x + viewSpan * 0.24, y: focus.y - viewSpan * 0.15 };
      const [px, py] = toScreen(pond.x, pond.y);
      const pondR = s * viewSpan * 0.085;
      ellipse(px, py, pondR * 1.5, pondR * 0.78, mix('#1d4e5e', '#5ec8d8', 0.35 + dayness * 0.65));
      ellipse(px - pondR * 0.35, py - pondR * 0.22, pondR * 0.75, pondR * 0.3, 'rgba(255,255,255,.35)');
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.4 + i / 3) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - ph)})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(px + Math.sin(i * 7) * pondR * 0.5, py + Math.cos(i * 5) * pondR * 0.25, pondR * (0.2 + ph * 0.75), pondR * (0.1 + ph * 0.38), 0, 0, Math.PI * 2); ctx.stroke();
      }
      // Vịt bơi trên ao.
      const duckA = t * 0.22;
      const dxp = px + Math.cos(duckA) * pondR * 0.62, dyp = py + Math.sin(duckA) * pondR * 0.32;
      ellipse(dxp, dyp, s * 0.34, s * 0.2, '#ffffff');
      circle(dxp + (Math.sin(duckA) > 0 ? -1 : 1) * s * 0.3, dyp - s * 0.22, s * 0.16, '#ffffff');
      circle(dxp + (Math.sin(duckA) > 0 ? -1 : 1) * s * 0.44, dyp - s * 0.2, s * 0.07, '#f2a33c');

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
      const spots = [
        ['house', -0.16], ['barn', -0.02],
        ...(p.buildings?.may_xay ? [['may_xay', 0.1]] : []),
        ...(p.buildings?.bep ? [['bep', 0.2]] : []),
        ...(p.buildings?.xuong_rang ? [['xuong_rang', 0.3]] : []),
      ];
      // Hàng nhà chạy dọc trục đông bắc để hiện ngang trên màn hình.
      spots.forEach(([kind, f]) => {
        const off = f * viewSpan;
        entities.push({ kind: 'building', building: kind, x: focus.x - rowY + off, y: focus.y + rowY + off });
      });
      trees.forEach(tr => entities.push({ kind: 'tree', ...tr }));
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
        if (e.kind === 'building') drawBuilding(e.building, sx, sy, s, t, night);
        else if (e.kind === 'tree') drawTree(sx, sy, s * 0.52 * e.s, t, e.h);
        else if (e.kind === 'animal') {
          if (e.animal.kind === 'ga') drawChicken(sx, sy, s * 0.8, t, e.animal, e.moving);
          else drawCow(sx, sy, s * 0.85, t, e.animal, e.moving);
        } else if (e.kind === 'lamp') {
          ctx.strokeStyle = '#5d4037'; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - s * 2.5); ctx.stroke();
          if (night > 0.2) {
            const g = ctx.createRadialGradient(sx, sy - s * 2.65, 0, sx, sy - s * 2.65, s * 3.4);
            g.addColorStop(0, `rgba(255,205,100,${0.55 * night})`); g.addColorStop(1, 'rgba(255,205,100,0)');
            ctx.fillStyle = g; ctx.fillRect(sx - s * 3.4, sy - s * 6, s * 6.8, s * 6.8);
          }
          circle(sx, sy - s * 2.65, Math.max(3, s * 0.2), night > 0.2 ? '#ffd94d' : '#f3e5c3');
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

      // Mưa thật, sương mù, phủ đêm.
      if (raining) {
        ctx.strokeStyle = 'rgba(180,215,245,.65)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath();
        rain.forEach(r => {
          r.y += r.v * dt; r.x -= dt * 0.05;
          if (r.y > 1) { r.y = -0.02; r.x = Math.random(); }
          const rx = r.x * W, ry = r.y * H;
          ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
        });
        ctx.stroke();
        for (let i = 0; i < 14; i++) {
          const ph = (t * 1.8 + i * 0.37) % 1;
          ctx.strokeStyle = `rgba(255,255,255,${0.4 * (1 - ph)})`; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(((i * 173) % W), horizon + ((i * 97) % Math.max(60, H - horizon)), 4 + ph * 13, 2 + ph * 5, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      if (foggy) { ctx.fillStyle = 'rgba(235,242,240,.34)'; ctx.fillRect(0, 0, W, H); }
      if (night > 0.05) { ctx.fillStyle = `rgba(18,30,66,${night * 0.25})`; ctx.fillRect(0, 0, W, H); }
      if (dusk > 0.05) { ctx.fillStyle = `rgba(255,150,80,${dusk * 0.1})`; ctx.fillRect(0, 0, W, H); }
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
