'use client';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CROPS, progress } from '../lib/game';

const TILE = 256;
const lonToPx = (lon, z) => ((lon + 180) / 360) * 2 ** z * TILE;
const latToPx = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z * TILE; };

// Ảnh vệ tinh thật của đúng mảnh vườn làm mặt đất dưới nông trại 3D.
async function satelliteTexture(polygon, center) {
  const lats = polygon.map(p => p.lat), lngs = polygon.map(p => p.lng);
  const padLat = Math.max(0.00035, (Math.max(...lats) - Math.min(...lats)) * 0.45);
  const padLng = Math.max(0.00035, (Math.max(...lngs) - Math.min(...lngs)) * 0.45);
  const bbox = { north: Math.max(...lats) + padLat, south: Math.min(...lats) - padLat, east: Math.max(...lngs) + padLng, west: Math.min(...lngs) - padLng };
  let zoom = 19;
  while (zoom > 15 && lonToPx(bbox.east, zoom) - lonToPx(bbox.west, zoom) > 1600) zoom--;
  const x0 = lonToPx(bbox.west, zoom), x1 = lonToPx(bbox.east, zoom);
  const y0 = latToPx(bbox.north, zoom), y1 = latToPx(bbox.south, zoom);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(x1 - x0)); canvas.height = Math.max(2, Math.round(y1 - y0));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5d7a43'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const jobs = [];
  for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++)
    for (let ty = Math.floor(y0 / TILE); ty <= Math.floor(y1 / TILE); ty++)
      jobs.push(new Promise(res => {
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => { ctx.drawImage(img, tx * TILE - x0, ty * TILE - y0); res(); };
        img.onerror = () => res();
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      }));
  await Promise.all(jobs);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mLat = 111320, mLng = 111320 * Math.cos(center.lat * Math.PI / 180);
  return {
    tex,
    width: (bbox.east - bbox.west) * mLng, height: (bbox.north - bbox.south) * mLat,
    cx: ((bbox.east + bbox.west) / 2 - center.lng) * mLng,
    cz: -(((bbox.north + bbox.south) / 2) - center.lat) * mLat,
  };
}

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function roof(w, h, d, color) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h, 4), new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
  m.rotation.y = Math.PI / 4; m.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  m.castShadow = true; return m;
}
function building(kind) {
  const g = new THREE.Group();
  if (kind === 'house') {
    g.add(box(6, 3.2, 5, 0xf3e5c3, 0, 1.6, 0));
    const r = roof(7, 2.6, 6, 0xb5522f); r.position.y = 4.5; g.add(r);
    g.add(box(1.2, 2.2, 0.15, 0x7a4a21, 0, 1.1, 2.55));
    g.add(box(1.1, 1.1, 0.12, 0xffe9a8, -1.8, 1.9, 2.55)); g.add(box(1.1, 1.1, 0.12, 0xffe9a8, 1.8, 1.9, 2.55));
  } else if (kind === 'barn') {
    g.add(box(7, 3.6, 5.5, 0xa63d2a, 0, 1.8, 0));
    const r = roof(8, 2.8, 6.5, 0x6e3b22); r.position.y = 5; g.add(r);
    g.add(box(2.6, 2.8, 0.15, 0xf3e5c3, 0, 1.4, 2.8));
  } else if (kind === 'may_xay') {
    g.add(box(4.5, 3, 4.5, 0xd9c9a3, 0, 1.5, 0));
    const r = roof(5.4, 2, 5.4, 0x8a6d3b); r.position.y = 4; g.add(r);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 6.5, 8), new THREE.MeshStandardMaterial({ color: 0x9b7b4f }));
    tower.position.set(3.2, 3.25, 0); tower.castShadow = true; g.add(tower);
    const blades = new THREE.Group(); blades.name = 'blades';
    for (let i = 0; i < 4; i++) { const b = box(0.28, 3.4, 0.08, 0xf5efdd, 0, 1.7, 0); const holder = new THREE.Group(); holder.rotation.z = i * Math.PI / 2; holder.add(b); blades.add(holder); }
    blades.position.set(3.2, 6.2, 0.55); g.add(blades);
  } else if (kind === 'bep') {
    g.add(box(5, 2.8, 4.5, 0xe8dcc0, 0, 1.4, 0));
    const r = roof(6, 2, 5.5, 0x4e7a51); r.position.y = 3.8; g.add(r);
    g.add(box(0.7, 2.4, 0.7, 0x8d8d8d, 1.6, 4.6, -1));
  } else if (kind === 'xuong_rang') {
    g.add(box(5.5, 3.4, 5, 0xcbb59a, 0, 1.7, 0));
    const r = roof(6.5, 2.2, 6, 0x5d4037); r.position.y = 4.5; g.add(r);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 5.5, 14), new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.4, metalness: 0.5 }));
    silo.position.set(4, 2.75, 0); silo.castShadow = true; g.add(silo);
  }
  return g;
}
function chicken() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
  body.scale.set(1.15, 0.95, 0.9); body.position.y = 0.42; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), body.material);
  head.position.set(0.38, 0.72, 0); head.castShadow = true; g.add(head);
  const comb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe23b2e }));
  comb.position.set(0.38, 0.92, 0); comb.scale.set(1, 0.7, 0.5); g.add(comb);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0xf2a33c }));
  beak.rotation.z = -Math.PI / 2; beak.position.set(0.6, 0.7, 0); g.add(beak);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 8), body.material);
  tail.rotation.z = 0.9; tail.position.set(-0.42, 0.62, 0); g.add(tail);
  return g;
}
function cow() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), white);
  body.scale.set(1.5, 0.95, 0.9); body.position.y = 1.35; body.castShadow = true; g.add(body);
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 });
  [[-0.5, 1.6, 0.78], [0.55, 1.25, -0.8], [0.1, 1.95, 0.45]].forEach(p => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), spotMat);
    s.scale.set(1, 0.75, 0.35); s.position.set(...p); g.add(s);
  });
  const head = box(0.85, 0.8, 0.75, 0xf7f3ea, 1.75, 1.55, 0); g.add(head);
  g.add(box(0.5, 0.42, 0.62, 0xe8a7b8, 2.25, 1.32, 0));
  [[-0.95, 0.45], [-0.95, -0.45], [0.95, 0.45], [0.95, -0.45]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 1.05, 8), white);
    leg.position.set(x, 0.52, z); leg.castShadow = true; g.add(leg);
  });
  return g;
}
function tree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0x7a4a21 }));
  trunk.position.y = 0.9; trunk.castShadow = true; g.add(trunk);
  [[0, 2.7, 0, 1.45], [-0.85, 2.15, 0.25, 1], [0.85, 2.2, -0.2, 1.05]].forEach(([x, y, z, r]) => {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshStandardMaterial({ color: 0x3e7d3a, roughness: 0.95, flatShading: true }));
    c.position.set(x, y, z); c.castShadow = true; g.add(c);
  });
  g.scale.setScalar(scale); return g;
}

export default function Farm3D({ farm, plots, buildings, animals, weather, now, selectedId, onCell, readOnly, ownerName }) {
  const mountRef = useRef(null);
  const dynRef = useRef({});
  const propsRef = useRef({});
  propsRef.current = { plots, buildings, animals, weather, now, selectedId, onCell, readOnly };

  const layout = useMemo(() => {
    if (!farm?.cells?.length || !farm.center) return null;
    const mLat = 111320, mLng = 111320 * Math.cos(farm.center.lat * Math.PI / 180);
    const cells = farm.cells.map((c, i) => ({ ...c, i, x: (c.lng - farm.center.lng) * mLng, z: -(c.lat - farm.center.lat) * mLat }));
    const poly = (farm.polygon || []).map(p => ({ x: (p.lng - farm.center.lng) * mLng, z: -(p.lat - farm.center.lat) * mLat }));
    const xs = cells.map(c => c.x), zs = cells.map(c => c.z);
    const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    bounds.w = Math.max(20, bounds.maxX - bounds.minX); bounds.d = Math.max(20, bounds.maxZ - bounds.minZ);
    bounds.cx = (bounds.minX + bounds.maxX) / 2; bounds.cz = (bounds.minZ + bounds.maxZ) / 2;
    return { cells, poly, bounds };
  }, [farm]);

  // Dựng cảnh một lần cho mỗi mảnh vườn.
  useEffect(() => {
    if (!layout || !mountRef.current) return;
    const mount = mountRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fd3e8);
    const { bounds, cells, poly } = layout;
    const span = Math.max(bounds.w, bounds.d);
    scene.fog = new THREE.Fog(0x9fd3e8, span * 2.2, span * 5);
    // Vườn thật có thể rất rộng: camera mở đầu tập trung cụm ô đã mở khóa, vẫn phóng ra xem toàn vườn được.
    const unlockedCells = cells.slice(0, Math.max(1, farm.unlocked || 50));
    const focus = {
      x: unlockedCells.reduce((a, c) => a + c.x, 0) / unlockedCells.length,
      z: unlockedCells.reduce((a, c) => a + c.z, 0) / unlockedCells.length,
    };
    const viewSpan = THREE.MathUtils.clamp(span * 0.55, 42, 150);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, span * 14);
    camera.position.set(focus.x + viewSpan * 0.48, viewSpan * 0.66, focus.z + viewSpan * 0.82);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(focus.x, 0, focus.z);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.46; controls.minDistance = 8; controls.maxDistance = span * 3.4;

    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5d7a43, 0.95); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d9, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -span; sun.shadow.camera.right = span;
    sun.shadow.camera.top = span; sun.shadow.camera.bottom = -span;
    sun.shadow.camera.far = span * 6; sun.shadow.bias = -0.0004;
    scene.add(sun); scene.add(sun.target);

    // Mặt đất vệ tinh thật + thảm cỏ vườn theo đúng hình khoanh.
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x6f9a4e, roughness: 1 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 2.0, span * 2.0), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(bounds.cx, -0.06, bounds.cz);
    ground.receiveShadow = true; scene.add(ground);
    let disposed = false;
    satelliteTexture(farm.polygon, farm.center).then(({ tex, width, height, cx, cz }) => {
      if (disposed) return;
      const sat = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
      sat.rotation.x = -Math.PI / 2; sat.position.set(cx, -0.02, cz); sat.receiveShadow = true; scene.add(sat);
    }).catch(() => {});
    if (poly.length >= 3) {
      const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x, -p.z)));
      const lawn = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0x77a94f, roughness: 1, transparent: true, opacity: 0.88 }));
      lawn.rotation.x = -Math.PI / 2; lawn.position.y = 0.01; lawn.receiveShadow = true; scene.add(lawn);
      // Hàng rào quanh đúng ranh vườn thật.
      const postGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.95, 6);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x8a6134, roughness: 0.95 });
      const posts = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(len / 2));
        for (let k = 0; k < n; k++) posts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
        const rail = box(len, 0.09, 0.09, 0xa97c50, (a.x + b.x) / 2, 0.78, (a.z + b.z) / 2);
        rail.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); scene.add(rail);
      }
      const inst = new THREE.InstancedMesh(postGeo, postMat, posts.length);
      const m4 = new THREE.Matrix4();
      posts.forEach((p, i) => { m4.makeTranslation(p.x, 0.47, p.z); inst.setMatrixAt(i, m4); });
      inst.castShadow = true; scene.add(inst);
    }

    // Ô đất 2m × 2m đúng lưới vườn thật.
    const soil = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.86, 0.22, 1.86),
      new THREE.MeshStandardMaterial({ roughness: 1 }),
      cells.length,
    );
    const m4 = new THREE.Matrix4();
    cells.forEach((c, i) => { m4.makeTranslation(c.x, 0.11, c.z); soil.setMatrixAt(i, m4); soil.setColorAt(i, new THREE.Color(0x8a6134)); });
    soil.receiveShadow = true; soil.castShadow = false; scene.add(soil);

    const maxCrops = Math.min(cells.length, 1200);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.06, 1, 6), new THREE.MeshStandardMaterial({ color: 0x3e7d3a, roughness: 0.9 }), maxCrops);
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.52, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), maxCrops);
    const fruits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.55 }), maxCrops * 3);
    const readyGlow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd94d }), maxCrops);
    [stems, leaves, fruits].forEach(x => { x.castShadow = true; x.count = 0; scene.add(x); });
    readyGlow.count = 0; scene.add(readyGlow);

    const highlight = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.5, 2.05),
      new THREE.MeshBasicMaterial({ color: 0xffd94d, wireframe: true, transparent: true, opacity: 0.95 }));
    highlight.visible = false; scene.add(highlight);

    // Nhà, chuồng, công trình dọc mép bắc vườn.
    const northZ = focus.z - viewSpan * 0.44;
    const spots = { house: focus.x - viewSpan * 0.34, barn: focus.x - viewSpan * 0.1, may_xay: focus.x + viewSpan * 0.13, bep: focus.x + viewSpan * 0.3, xuong_rang: focus.x + viewSpan * 0.47 };
    const buildingObjs = {};
    Object.entries(spots).forEach(([kind, x]) => {
      const b = building(kind); b.scale.setScalar(THREE.MathUtils.clamp(span / 42, 1, 2.1)); b.position.set(x, 0, northZ); scene.add(b); buildingObjs[kind] = b;
    });
    // Biển tên nông trại.
    if (ownerName) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#7a4a21'; g.beginPath(); g.roundRect(6, 6, 500, 116, 26); g.fill();
      g.fillStyle = '#fff7e0'; g.font = 'bold 46px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`🌾 ${ownerName}`, 256, 66);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      const ss = THREE.MathUtils.clamp(span / 42, 1, 2.1); sign.scale.set(11 * ss, 2.75 * ss, 1); sign.position.set(spots.house, 7.6 * ss, northZ); scene.add(sign);
    }
    // Cây quanh vườn, vị trí cố định theo hạt giống từ tọa độ.
    let seed = Math.abs(Math.round(farm.center.lat * 10000 + farm.center.lng * 10000)) || 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 26; i++) {
      const side = i % 4;
      const t = rnd();
      const x = side === 0 ? bounds.minX - 4 - rnd() * 8 : side === 1 ? bounds.maxX + 4 + rnd() * 8 : bounds.minX + t * bounds.w;
      const z = side === 2 ? bounds.minZ - 13 - rnd() * 7 : side === 3 ? bounds.maxZ + 4 + rnd() * 8 : bounds.minZ + t * bounds.d;
      const tr = tree((0.85 + rnd() * 0.9) * THREE.MathUtils.clamp(span / 48, 1, 2)); tr.position.set(x, 0, z); tr.rotation.y = rnd() * Math.PI; scene.add(tr);
    }
    // Đèn sân cho ban đêm thật.
    const lamps = [];
    [[focus.x - viewSpan * 0.3, focus.z - viewSpan * 0.3], [focus.x + viewSpan * 0.3, focus.z + viewSpan * 0.3]].forEach(([x, z]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
      pole.position.set(x, 1.7, z); pole.castShadow = true; scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
      bulb.position.set(x, 3.55, z); scene.add(bulb);
      const light = new THREE.PointLight(0xffc46b, 0, span * 0.9, 1.6);
      light.position.set(x, 3.6, z); scene.add(light); lamps.push(light);
    });
    // Sao + trăng.
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 700; i++) {
      const a = rnd() * Math.PI * 2, e = 0.25 + rnd() * 1.2, r = span * 4;
      starPos.push(bounds.cx + Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r * 0.55, bounds.cz + Math.sin(a) * Math.cos(e) * r);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: span * 0.012, transparent: true, opacity: 0 }));
    scene.add(stars);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(span * 0.055, 18, 14), new THREE.MeshBasicMaterial({ color: 0xf4f1de }));
    scene.add(moon);
    // Mây + mưa thật.
    const clouds = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.82 });
    for (let i = 0; i < 7; i++) {
      const cl = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(span * (0.05 + rnd() * 0.045), 12, 10), cloudMat);
        s.scale.y = 0.42; s.position.set(k * span * 0.07 - span * 0.1, rnd() * span * 0.02, rnd() * span * 0.05); cl.add(s);
      }
      cl.position.set(bounds.cx - span + rnd() * span * 2, span * (0.62 + rnd() * 0.25), bounds.cz - span * 0.7 + rnd() * span * 1.2);
      clouds.add(cl);
    }
    scene.add(clouds);
    const rainCount = 1400;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = focus.x + (rnd() - 0.5) * viewSpan * 1.9;
      rainPos[i * 3 + 1] = rnd() * viewSpan * 0.9;
      rainPos[i * 3 + 2] = focus.z + (rnd() - 0.5) * viewSpan * 1.9;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0x9fc7e8, size: span * 0.014, transparent: true, opacity: 0.75 }));
    rain.visible = false; scene.add(rain);

    // Vật nuôi đi lại trong sân vườn.
    const flock = [];
    for (let i = 0; i < 30; i++) { const a = chicken(); a.scale.setScalar(1.5); a.visible = false; scene.add(a); flock.push({ obj: a, kind: 'ga', tx: 0, tz: 0, speed: 0.9 + rnd() * 0.7, wait: rnd() * 3 }); }
    for (let i = 0; i < 12; i++) { const a = cow(); a.visible = false; scene.add(a); flock.push({ obj: a, kind: 'bo', tx: 0, tz: 0, speed: 0.45 + rnd() * 0.3, wait: rnd() * 4 }); }
    flock.forEach(a => { a.obj.position.set(focus.x + (rnd() - 0.5) * viewSpan * 0.55, 0, focus.z + (rnd() - 0.5) * viewSpan * 0.55); a.tx = a.obj.position.x; a.tz = a.obj.position.z; });

    dynRef.current = { scene, camera, renderer, controls, soil, stems, leaves, fruits, readyGlow, highlight, buildingObjs, flock, sun, hemi, stars, moon, clouds, cloudMat, rain, lamps, bounds, span, cells };

    // Bấm ô đất (phân biệt kéo xoay cảnh).
    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    let downAt = null;
    const onDown = e => { downAt = { x: e.clientX, y: e.clientY, t: Date.now() }; };
    const onUp = e => {
      if (!downAt || propsRef.current.readOnly) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      const held = Date.now() - downAt.t;
      downAt = null;
      if (moved > 7 || held > 600) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects([leaves, soil], false)[0];
      if (hit && hit.instanceId != null) {
        const cell = hit.object === soil ? cells[hit.instanceId] : dynRef.current.cropCells?.[hit.instanceId];
        if (cell) propsRef.current.onCell?.(cell, cell.i);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = mount.clientWidth || 800, h = mount.clientHeight || 520;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);

    const clock = new THREE.Clock();
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      controls.update();
      const blades = buildingObjs.may_xay?.getObjectByName('blades');
      if (blades && buildingObjs.may_xay.visible) blades.rotation.z += dt * 0.9;
      clouds.children.forEach((cl, i) => { cl.position.x += dt * span * 0.008 * (1 + i * 0.12); if (cl.position.x > bounds.cx + span * 1.3) cl.position.x = bounds.cx - span * 1.3; });
      if (rain.visible) {
        const pos = rainGeo.attributes.position;
        for (let i = 0; i < rainCount; i++) { let y = pos.getY(i) - dt * viewSpan * 0.6; if (y < 0) y = viewSpan * 0.9; pos.setY(i, y); }
        pos.needsUpdate = true;
      }
      flock.forEach(a => {
        if (!a.obj.visible) return;
        const dx = a.tx - a.obj.position.x, dz = a.tz - a.obj.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.4) {
          a.wait -= dt;
          if (a.wait <= 0) {
            a.tx = focus.x + (Math.random() - 0.5) * viewSpan * 0.7;
            a.tz = focus.z + (Math.random() - 0.5) * viewSpan * 0.7;
            a.wait = 1 + Math.random() * 4;
          }
          a.obj.position.y = 0;
        } else {
          a.obj.position.x += dx / dist * a.speed * dt;
          a.obj.position.z += dz / dist * a.speed * dt;
          a.obj.rotation.y = Math.atan2(-dz, dx);
          a.obj.position.y = Math.abs(Math.sin(t * (a.kind === 'ga' ? 9 : 4) + a.speed * 10)) * (a.kind === 'ga' ? 0.07 : 0.03);
        }
      });
      highlight.material.opacity = 0.65 + Math.sin(t * 5) * 0.3;
      renderer.render(scene, camera);
    };
    animate();
    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose(); renderer.dispose();
      mount.removeChild(renderer.domElement);
      scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); }); });
    };
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cập nhật cây, ô đất, công trình, vật nuôi, ngày đêm, thời tiết.
  useEffect(() => {
    const d = dynRef.current;
    if (!d.scene || !layout) return;
    const { cells, bounds, span } = d;
    const unlocked = farm.unlocked || 0;
    const cLocked = new THREE.Color(0x7fae56), cLocked2 = new THREE.Color(0x74a34e), cOpen = new THREE.Color(0x8a6134),
      cPlanted = new THREE.Color(0x6e4a26), cReady = new THREE.Color(0xa67c2e);
    const plantedCells = [];
    cells.forEach((cell, i) => {
      const plot = plots?.[cell.id];
      const ready = plot && progress(plot, now) >= 1;
      d.soil.setColorAt(i, i >= unlocked ? (i % 2 ? cLocked : cLocked2) : plot ? (ready ? cReady : cPlanted) : cOpen);
      if (plot && plantedCells.length < d.stems.instanceMatrix.count) plantedCells.push(cell);
    });
    if (d.soil.instanceColor) d.soil.instanceColor.needsUpdate = true;

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    let fruitIdx = 0, glowIdx = 0;
    plantedCells.forEach((cell, i) => {
      const plot = plots[cell.id];
      const p = progress(plot, now);
      const crop = CROPS[plot.crop] || CROPS.rau;
      const h = 0.3 + p * 1.25;
      pos.set(cell.x, 0.22 + h / 2, cell.z); scl.set(1, h, 1); q.identity();
      m4.compose(pos, q, scl); d.stems.setMatrixAt(i, m4);
      const leafScale = 0.5 + p * 1.55;
      pos.set(cell.x, 0.35 + h, cell.z); scl.set(leafScale, leafScale * (0.75 + p * 0.45), leafScale);
      m4.compose(pos, q, scl); d.leaves.setMatrixAt(i, m4);
      d.leaves.setColorAt(i, new THREE.Color(crop.color));
      for (let k = 0; k < 3; k++) {
        const show = p >= 0.72;
        const a = k * 2.1 + cell.i;
        pos.set(cell.x + Math.cos(a) * 0.42 * leafScale, 0.35 + h + Math.sin(a * 2) * 0.18, cell.z + Math.sin(a) * 0.42 * leafScale);
        const s = show ? 0.7 + (p - 0.72) * 1.4 : 0.0001;
        scl.set(s, s, s); m4.compose(pos, q, scl);
        d.fruits.setMatrixAt(fruitIdx, m4); d.fruits.setColorAt(fruitIdx, new THREE.Color(crop.fruit));
        fruitIdx++;
      }
      if (p >= 1) {
        pos.set(cell.x, 1.95 + Math.sin(now * 2 + cell.i) * 0.12, cell.z); scl.set(1, 1, 1);
        m4.compose(pos, q, scl); d.readyGlow.setMatrixAt(glowIdx++, m4);
      }
    });
    d.cropCells = plantedCells;
    d.stems.count = plantedCells.length; d.leaves.count = plantedCells.length;
    d.fruits.count = fruitIdx; d.readyGlow.count = glowIdx;
    [d.stems, d.leaves, d.fruits, d.readyGlow].forEach(x => { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; });

    const sel = cells.find(c => c.id === selectedId);
    d.highlight.visible = !!sel;
    if (sel) d.highlight.position.set(sel.x, 0.32, sel.z);

    d.buildingObjs.house.visible = true;
    d.buildingObjs.barn.visible = (animals?.ga || 0) + (animals?.bo || 0) > 0;
    ['may_xay', 'bep', 'xuong_rang'].forEach(k => { d.buildingObjs[k].visible = !!buildings?.[k]; });
    let ga = 0, bo = 0;
    d.flock.forEach(a => {
      if (a.kind === 'ga') a.obj.visible = ga++ < (animals?.ga || 0);
      else a.obj.visible = bo++ < (animals?.bo || 0);
    });

    // Ngày đêm theo giờ địa phương thật tại vườn.
    const offset = weather?.utcOffset ?? 25200;
    const localSec = ((now + offset) % 86400 + 86400) % 86400;
    const hour = localSec / 3600;
    const sunAngle = ((hour - 6) / 12) * Math.PI; // 6h mọc, 18h lặn
    const dayness = THREE.MathUtils.clamp(Math.sin(sunAngle), 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(Math.sin(sunAngle)) * 2.4, 0, 1) * (hour > 4.5 && hour < 19.5 ? 1 : 0);
    const skyDay = new THREE.Color(0x9fd3e8), skyNight = new THREE.Color(0x16233f), skyDusk = new THREE.Color(0xf2a56b);
    const sky = skyNight.clone().lerp(skyDay, Math.pow(dayness, 0.55)).lerp(skyDusk, dusk * 0.45);
    const raining = (weather?.precip || 0) > 0.2 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(weather?.code);
    if (raining) sky.lerp(new THREE.Color(0x6b7c8c), 0.45);
    d.scene.background = sky;
    d.scene.fog.color.copy(sky);
    d.hemi.intensity = 0.28 + dayness * 0.75;
    d.sun.intensity = dayness * (raining ? 0.7 : 2.2);
    d.sun.position.set(bounds.cx + Math.cos(sunAngle) * span * 1.6, Math.max(4, Math.sin(sunAngle) * span * 1.5), bounds.cz + span * 0.7);
    d.sun.target.position.set(bounds.cx, 0, bounds.cz);
    d.sun.color.setHex(dusk > 0.35 ? 0xffb37a : 0xfff2d9);
    d.stars.material.opacity = THREE.MathUtils.clamp(1 - dayness * 2.2, 0, 0.95);
    const moonAngle = ((hour - 18 + 24) % 24) / 12 * Math.PI;
    d.moon.visible = dayness < 0.35;
    d.moon.position.set(bounds.cx + Math.cos(moonAngle) * span * 2.6, Math.max(span * 0.35, Math.sin(moonAngle) * span * 1.7), bounds.cz - span * 1.8);
    d.lamps.forEach(l => { l.intensity = dayness < 0.25 ? span * 1.4 : 0; });
    d.rain.visible = raining;
    const cloudy = raining || [2, 3, 45, 48].includes(weather?.code);
    d.clouds.visible = cloudy || dayness > 0.1;
    d.cloudMat.opacity = raining ? 0.95 : cloudy ? 0.85 : 0.45;
    d.cloudMat.color.setHex(raining ? 0x8d99a6 : 0xffffff);
  }, [layout, farm, plots, buildings, animals, weather, now, selectedId]);

  if (!layout) return null;
  return <div ref={mountRef} className="farm3d" aria-label="Nông trại 3D trên mảnh vườn thật" />;
}
