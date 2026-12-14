'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { CROPS, PRODUCTS, ITEMS, progress } from '../lib/game';

const TILE = 256;
const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z * TILE;
const latToY = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z * TILE; };
const xToLon = (x, z) => x / (2 ** z * TILE) * 360 - 180;
const yToLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (2 ** z * TILE)))) * 180 / Math.PI;
function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lng, yi = poly[i].lat, xj = poly[j].lng, yj = poly[j].lat;
    if (((yi > pt.lat) !== (yj > pt.lat)) && pt.lng < (xj - xi) * (pt.lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function buildCells(polygon) {
  const center = { lat: polygon.reduce((s, p) => s + p.lat, 0) / polygon.length, lng: polygon.reduce((s, p) => s + p.lng, 0) / polygon.length };
  const mLat = 111320, mLng = 111320 * Math.cos(center.lat * Math.PI / 180);
  const pts = polygon.map(p => ({ x: (p.lng - center.lng) * mLng, y: (p.lat - center.lat) * mLat }));
  let area = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y);
  area = Math.abs(area / 2);
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const cells = [];
  for (let y = Math.floor(minY / 2) * 2; y < maxY; y += 2) for (let x = Math.floor(minX / 2) * 2; x < maxX; x += 2) {
    const c = { lat: center.lat + (y + 1) / mLat, lng: center.lng + (x + 1) / mLng };
    if (pointInPolygon(c, polygon)) cells.push({ id: `${Math.round(x)}_${Math.round(y)}`, lat: c.lat, lng: c.lng });
    if (cells.length >= 5000) break;
  }
  return { center, areaM2: area, cells };
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [state, setState] = useState(null);
  const [usingTurso, setUsingTurso] = useState(false);
  const [msg, setMsg] = useState('');
  const [auth, setAuth] = useState({ mode: 'login', email: '', username: '', password: '' });
  const [center, setCenter] = useState({ lat: 11.9404, lng: 108.4583 });
  const [zoom, setZoom] = useState(17);
  const [points, setPoints] = useState([]);
  const [crop, setCrop] = useState('rau');
  const [tool, setTool] = useState('plant');
  const [tab, setTab] = useState('farm');
  const [weather, setWeather] = useState(null);
  const [social, setSocial] = useState({ neighbors: [], market: [] });
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));
  const [search, setSearch] = useState('');
  const mapRef = useRef(null);
  const dragRef = useRef(null);
  const [, force] = useState(0);

  const load = useCallback(async () => {
    const r = await fetch('/api/state'); const d = await r.json();
    setUser(d.user); setState(d.state || null); setUsingTurso(d.usingTurso);
    if (d.state?.farm?.center) setCenter(d.state.farm.center);
  }, []);
  useEffect(() => { load(); const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const onR = () => force(x => x + 1); window.addEventListener('resize', onR); return () => window.removeEventListener('resize', onR); }, []);
  useEffect(() => {
    const c = state?.farm?.center || center;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&timezone=auto`)
      .then(r => r.json()).then(d => setWeather(d.current)).catch(() => {});
  }, [state?.farm?.center?.lat]); // eslint-disable-line

  async function act(body) {
    const r = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error || 'Có lỗi ạ.'); return null; }
    setState(d.state); setMsg('Xong rồi ạ Sếp.'); return d;
  }
  async function doAuth(e) {
    e.preventDefault();
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error); return; }
    setMsg('Đăng nhập thành công ạ Sếp.'); load();
  }
  async function loadSocial() {
    const r = await fetch('/api/social'); const d = await r.json();
    if (r.ok) setSocial(d);
  }
  useEffect(() => { if (user && tab !== 'farm') loadSocial(); }, [tab, user]); // eslint-disable-line

  const mapEl = mapRef.current;
  const W = mapEl?.clientWidth || 900, H = mapEl?.clientHeight || 500;
  const cx = lonToX(center.lng, zoom), cy = latToY(center.lat, zoom);
  const toScreen = (lat, lng) => ({ x: lonToX(lng, zoom) - cx + W / 2, y: latToY(lat, zoom) - cy + H / 2 });
  const tiles = [];
  for (let tx = Math.floor((cx - W / 2) / TILE); tx <= Math.floor((cx + W / 2) / TILE); tx++)
    for (let ty = Math.floor((cy - H / 2) / TILE); ty <= Math.floor((cy + H / 2) / TILE); ty++)
      tiles.push({ tx, ty, left: tx * TILE - cx + W / 2, top: ty * TILE - cy + H / 2 });
  const cellPx = Math.max(10, (2 / (156543.03 * Math.cos(center.lat * Math.PI / 180) / 2 ** zoom)));

  function mapClick(e) {
    if (dragRef.current?.moved) return;
    const rect = mapRef.current.getBoundingClientRect();
    const x = cx + (e.clientX - rect.left - W / 2), y = cy + (e.clientY - rect.top - H / 2);
    if (!state?.farm) setPoints(p => [...p, { lat: yToLat(y, zoom), lng: xToLon(x, zoom) }]);
  }
  async function finishFarm() {
    if (points.length < 3) { setMsg('Sếp chấm ít nhất 3 góc vườn giúp em ạ.'); return; }
    const built = buildCells(points);
    if (!built.cells.length) { setMsg('Vườn nhỏ quá, chưa chia được ô 2m ạ. Sếp khoanh rộng hơn giúp em.'); return; }
    await act({ type: 'setFarm', polygon: points, ...built });
    setPoints([]);
  }
  async function cellClick(cell, index) {
    if (!state.farm || index >= state.farm.unlocked) { setMsg('Ô này chưa mở khóa ạ.'); return; }
    const plot = state.plots[cell.id];
    if (tool === 'plant' && !plot) await act({ type: 'plant', crop, cellIds: [cell.id] });
    else if (tool === 'water' && plot) await act({ type: 'care', kind: 'water', cellId: cell.id });
    else if (tool === 'fertilize' && plot) await act({ type: 'care', kind: 'fertilize', cellId: cell.id });
    else if (plot && progress(plot, now) >= 1) await act({ type: 'harvest', cellIds: [cell.id] });
    else if (plot) setMsg(`Cây đang lớn ${Math.round(progress(plot, now) * 100)}% ạ.`);
  }
  async function searchPlace() {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(search)}`);
    const d = await r.json();
    if (d[0]) { setCenter({ lat: Number(d[0].lat), lng: Number(d[0].lon) }); setZoom(17); }
    else setMsg('Chưa tìm thấy địa điểm này ạ.');
  }

  if (!user) return (
    <><header><h1>🌱 Real-World Farm</h1><span>Game nông trại bản đồ thật</span></header>
    <main><div className="card" style={{ maxWidth: 460, margin: '30px auto' }}>
      <h2>{auth.mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}</h2>
      <p className="note">Khoanh đúng mảnh vườn thật của Sếp trên bản đồ vệ tinh, chia lưới 2m × 2m, gieo trồng theo thời tiết thật, buôn bán với hàng xóm thật. Không pay-to-win ạ.</p>
      <form onSubmit={doAuth} style={{ display: 'grid', gap: 10 }}>
        {auth.mode === 'register' && <input placeholder="Tên nông dân" value={auth.username} onChange={e => setAuth({ ...auth, username: e.target.value })} />}
        <input placeholder="Email" type="email" required value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })} />
        <input placeholder="Mật khẩu (từ 6 ký tự)" type="password" required value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })} />
        <button>{auth.mode === 'login' ? 'Đăng nhập' : 'Đăng ký và chơi'}</button>
      </form>
      <p><button className="ghost" onClick={() => setAuth({ ...auth, mode: auth.mode === 'login' ? 'register' : 'login' })}>{auth.mode === 'login' ? 'Chưa có tài khoản, đăng ký ạ' : 'Đã có tài khoản, đăng nhập ạ'}</button></p>
      {msg && <p className="err">{msg}</p>}
      <p className="note">{usingTurso ? 'Dữ liệu đang lưu trên Turso ạ.' : 'Bản chạy thử cục bộ, chưa nối Turso ạ.'}</p>
    </div></main></>
  );

  const farm = state?.farm;
  return (
    <><header><h1>🌱 Real-World Farm</h1>
      <div className="row"><span>👨‍🌾 {user.username} · Cấp {state.profile.level} · 🪙 {state.profile.coins} xu · ⭐ {state.profile.xp} XP</span>
      <button className="ghost" onClick={async () => { await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'logout' }) }); load(); }}>Đăng xuất</button></div>
    </header>
    <main>
      {msg && <p className="ok">{msg}</p>}
      <div className="row tabs">
        {[['farm', '🌾 Nông trại'], ['inventory', '🎒 Kho & chế biến'], ['social', '🏡 Hàng xóm & chợ']].map(([k, label]) =>
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
        <span className="note">{weather ? `Thời tiết tại vườn: ${weather.temperature_2m}°C, ẩm ${weather.relative_humidity_2m}%, mưa ${weather.precipitation}mm` : 'Đang lấy thời tiết thật…'}</span>
      </div>

      {tab === 'farm' && <>
        <div className="card">
          <div className="row">
            <input style={{ flex: 1, minWidth: 200 }} placeholder="Tìm địa điểm, ví dụ: Cầu Đất, Đà Lạt" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && searchPlace()} />
            <button onClick={searchPlace}>Tìm</button>
            <button className="ghost" onClick={() => navigator.geolocation?.getCurrentPosition(p => { setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }); setZoom(18); })}>📍 Vị trí của tôi</button>
            <button className="ghost" onClick={() => setZoom(z => Math.min(19, z + 1))}>＋</button>
            <button className="ghost" onClick={() => setZoom(z => Math.max(14, z - 1))}>－</button>
          </div>
          <p className="note">{farm ? 'Bấm ô đất để gieo, chăm sóc hoặc thu hoạch khi cây chín ạ. Kéo bản đồ để di chuyển.' : 'Chạm lên bản đồ vệ tinh để chấm từng góc vườn thật của Sếp, ít nhất 3 điểm, rồi bấm chốt vườn ạ.'}</p>
          <div id="map" ref={mapRef} onClick={mapClick}
            onPointerDown={e => { dragRef.current = { x: e.clientX, y: e.clientY, center, moved: false }; }}
            onPointerMove={e => { const d = dragRef.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 6) { d.moved = true; setCenter({ lat: yToLat(latToY(d.center.lat, zoom) - dy, zoom), lng: xToLon(lonToX(d.center.lng, zoom) - dx, zoom) }); } }}
            onPointerUp={() => setTimeout(() => { dragRef.current = null; }, 50)}
            onWheel={e => setZoom(z => Math.max(14, Math.min(19, z + (e.deltaY < 0 ? 1 : -1))))}>
            {tiles.map(t => <img key={`${t.tx}_${t.ty}`} className="tile" alt="" src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${t.ty}/${t.tx}`} style={{ left: t.left, top: t.top }} />)}
            {points.map((p, i) => { const s = toScreen(p.lat, p.lng); return <div key={i} className="pin" style={{ left: s.x, top: s.y }} />; })}
            {farm?.cells.map((cell, i) => {
              const s = toScreen(cell.lat, cell.lng); const plot = state.plots[cell.id];
              const ready = plot && progress(plot, now) >= 1;
              return <div key={cell.id} className={`cell ${i >= farm.unlocked ? 'locked' : plot ? 'planted' : 'open'}`}
                style={{ left: s.x - cellPx / 2, top: s.y - cellPx / 2, width: cellPx, height: cellPx }}
                onClick={e => { e.stopPropagation(); cellClick(cell, i); }}>
                {plot ? (ready ? '✨' : CROPS[plot.crop].icon) : ''}
              </div>;
            })}
          </div>
          {!farm && <div className="row" style={{ marginTop: 10 }}>
            <button onClick={finishFarm}>Chốt vườn & chia lưới ({points.length} điểm)</button>
            <button className="ghost" onClick={() => setPoints(p => p.slice(0, -1))}>Hoàn tác điểm</button>
            <button className="warn" onClick={() => setPoints([])}>Làm lại</button>
          </div>}
          {farm && <div className="row" style={{ marginTop: 10 }}>
            <select value={crop} onChange={e => setCrop(e.target.value)}>{Object.entries(CROPS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.name} · {v.seedCost} xu · lớn {v.growSec >= 3600 ? `${v.growSec / 3600} giờ` : `${v.growSec / 60} phút`}</option>)}</select>
            {[['plant', '🌱 Gieo'], ['water', '💧 Tưới'], ['fertilize', '♻️ Bón phân x2']].map(([k, label]) =>
              <button key={k} className={tool === k ? '' : 'ghost'} onClick={() => setTool(k)}>{label}</button>)}
            <button className="warn" onClick={() => act({ type: 'unlock' })}>Mở thêm 10 ô đất</button>
            <button className="ghost" onClick={() => { if (confirm('Khoanh lại vườn mới ạ Sếp?')) act({ type: 'setFarm', polygon: [], cells: [] }).then(() => {}); }}>Khoanh vườn khác</button>
          </div>}
        </div>
        <div className="grid">
          <div className="stat">Diện tích thật<b>{farm ? `${farm.areaM2.toLocaleString('vi-VN')} m²` : '—'}</b></div>
          <div className="stat">Tổng ô 2m × 2m<b>{farm?.cells.length || 0}</b></div>
          <div className="stat">Ô đã mở khóa<b>{farm ? `${farm.unlocked} / ${farm.cells.length}` : '0 / 50'}</b></div>
          <div className="stat">Đã thu hoạch<b>{state.stats.harvested} ô</b></div>
        </div>
      </>}

      {tab === 'inventory' && <div className="card"><h2>🎒 Kho chứa</h2>
        <div className="grid">{Object.entries(state.inventory).map(([k, v]) => (
          <div key={k} className="stat">{ITEMS[k]?.icon || '♻️'} {ITEMS[k]?.name || 'Phân hữu cơ'}<b>{v}</b>
            {ITEMS[k] && v > 0 && <div className="row"><button onClick={() => act({ type: 'sell', item: k, qty: 1 })}>Bán 1 · {ITEMS[k].sell} xu</button>
            <button className="ghost" onClick={() => act({ type: 'listMarket', item: k, qty: 1, price: ITEMS[k].sell })}>Đăng chợ</button></div>}
          </div>))}
        </div>
        <h2>🏭 Chế biến</h2>
        <div className="row">
          <button disabled={state.buildings.may_xay} onClick={() => act({ type: 'build', building: 'may_xay' })}>Máy xay · 150 xu {state.buildings.may_xay ? '✓' : ''}</button>
          <button disabled={state.buildings.bep} onClick={() => act({ type: 'build', building: 'bep' })}>Bếp chế biến · 250 xu {state.buildings.bep ? '✓' : ''}</button>
          <button disabled={state.buildings.xuong_rang} onClick={() => act({ type: 'build', building: 'xuong_rang' })}>Xưởng rang · 400 xu {state.buildings.xuong_rang ? '✓' : ''}</button>
        </div>
        <div className="row" style={{ marginTop: 10 }}>{Object.entries(PRODUCTS).map(([k, v]) =>
          <button key={k} className="ghost" onClick={() => act({ type: 'process', product: k })}>{v.icon} Làm {v.name} ({v.need} {ITEMS[v.from].name})</button>)}</div>
      </div>}

      {tab === 'social' && <div className="card"><h2>🏡 Hàng xóm trong 20km</h2>
        {social.neighbors.length === 0 && <p className="note">Chưa có hàng xóm nào gần vườn của Sếp ạ. Mời bạn bè cùng khoanh vườn thật nhé ạ.</p>}
        {social.neighbors.map(n => <div key={n.userId} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid #eee', padding: '8px 0' }}>
          <span>👨‍🌾 {n.username} · Cấp {n.level}{n.distanceKm != null ? ` · cách ${n.distanceKm} km` : ''} · {Object.keys(n.plots).length} ô đang trồng</span>
          <button onClick={() => act({ type: 'helpNeighbor', targetId: n.userId })}>💧 Ghé tưới giúp</button></div>)}
        <h2>🛒 Chợ nông sản</h2>
        {social.market.length === 0 && <p className="note">Chợ chưa có món nào ạ. Sếp đăng bán từ kho chứa nhé ạ.</p>}
        {social.market.map(m => <div key={m.id} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid #eee', padding: '8px 0' }}>
          <span>{ITEMS[m.item_id]?.icon} {ITEMS[m.item_id]?.name} × {m.quantity} · {m.price} xu/món · của {m.seller_name}</span>
          <button onClick={() => act({ type: 'buyMarket', listingId: m.id }).then(() => loadSocial())}>Mua</button></div>)}
      </div>}
      <p className="note">{usingTurso ? 'Dữ liệu lưu trên Turso qua máy chủ ạ.' : 'Đang chạy thử cục bộ, chưa nối Turso ạ.'} Giờ trồng cây tính theo máy chủ, chỉnh giờ điện thoại không gian lận được ạ.</p>
    </main></>
  );
}
