'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import Farm2D from '../components/Farm2D';
import { CROPS, PRODUCTS, ITEMS, ANIMALS, STRUCTURES, LEVEL_UNLOCKS, ACHIEVEMENTS, FARMER_ROLES, LONG_GOALS, STORY_CHAPTERS, UPGRADES, PETS, foodNeed, foodStock, salaryNeed, farmStats, progress, gameClock } from '../lib/game';
import SatelliteMap from '../components/SatelliteMap';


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
  // Ô mở khóa đầu tiên nằm giữa vườn, mở rộng dần ra rìa như game nông trại.
  cells.sort((a, b) => ((a.lat - center.lat) ** 2 + (a.lng - center.lng) ** 2) - ((b.lat - center.lat) ** 2 + (b.lng - center.lng) ** 2));
  return { center, areaM2: area, cells };
}
const distKm = (a, b) => {
  if (!a || !b) return null;
  const R = 6371, p = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * p / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin((b.lng - a.lng) * p / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
};
const fmtTime = sec => sec >= 3600 ? `${Math.floor(sec / 3600)} giờ ${Math.floor(sec % 3600 / 60)} phút` : sec >= 120 ? `${Math.ceil(sec / 60)} phút` : `${Math.max(0, sec)} giây`;

export default function Home() {
  const [user, setUser] = useState(null);
  const [state, setState] = useState(null);
  const [usingTurso, setUsingTurso] = useState(false);
  const [msg, setMsg] = useState('');
  const [auth, setAuth] = useState({ mode: 'login', email: '', username: '', password: '' });
  const [center, setCenter] = useState({ lat: 11.9404, lng: 108.4583 });
  const [zoom, setZoom] = useState(17);
  const [worldCenter, setWorldCenter] = useState({ lat: 11.9404, lng: 108.4583 });
  const [worldZoom, setWorldZoom] = useState(14);
  const [points, setPoints] = useState([]);
  const [crop, setCrop] = useState('rau');
  const [tool, setTool] = useState('plant');
  const [mode, setMode] = useState('farm'); // 'farm' trồng trọt | 'build' xây dựng/phân vùng
  const [buildTool, setBuildTool] = useState('field');
  const [tab, setTab] = useState('farm');
  const [social, setSocial] = useState({ neighbors: [], market: [], players: [] });
  const [selectedCell, setSelectedCell] = useState(null);
  const [bulkSelect, setBulkSelect] = useState(false);
  const [bulkCells, setBulkCells] = useState([]);
  const [moveFrom, setMoveFrom] = useState(null);
  const [selectedStructure, setSelectedStructure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [visit, setVisit] = useState(null);
  const [search, setSearch] = useState('');
  const [showGuide, setShowGuide] = useState(true);
  const offsetRef = useRef(0);
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/state'); const d = await r.json();
      if (d.serverNow) offsetRef.current = d.serverNow - Math.floor(Date.now() / 1000);
      setUser(prev => JSON.stringify(prev)===JSON.stringify(d.user) ? prev : d.user); setState(prev => JSON.stringify(prev)===JSON.stringify(d.state||null) ? prev : (d.state||null)); setUsingTurso(d.usingTurso);
    } catch { /* giữ trạng thái cũ */ }
  }, []);
  const loadSocial = useCallback(async () => {
    try {
      const r = await fetch('/api/social'); const d = await r.json();
      if (r.ok) setSocial(prev => JSON.stringify(prev)===JSON.stringify(d) ? prev : d);
    } catch { /* giữ dữ liệu cũ */ }
  }, []);

  useEffect(() => {
    load();
    const tick = setInterval(() => setNow(Math.floor(Date.now() / 1000) + offsetRef.current), 2000);
    const poll = setInterval(() => { if (!document.hidden) load(); }, 60000); // cập nhật âm thầm, không nhảy màn hình
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [load]);
  useEffect(() => {
    if (!user) return;
    loadSocial();
    const poll = setInterval(() => { if (!document.hidden) loadSocial(); }, 60000);
    return () => clearInterval(poll);
  }, [user, loadSocial]);
  useEffect(() => {
    if (state?.farm?.center) { setCenter(state.farm.center); setWorldCenter(state.farm.center); }
  }, [state?.farm?.center?.lat]); // eslint-disable-line
  useEffect(() => { try { if (localStorage.getItem('rwf-guide-done')) setShowGuide(false); } catch {} }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4500); return () => clearTimeout(t); }, [msg]);

  async function act(body, okMsg = 'Xong rồi ạ Sếp.') {
    const r = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error || 'Có lỗi ạ.'); return null; }
    if (d.serverNow) offsetRef.current = d.serverNow - Math.floor(Date.now() / 1000);
    setState(d.state); setMsg(okMsg); loadSocial();
    return d;
  }
  async function doAuth(e) {
    e.preventDefault();
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error); return; }
    setMsg('Đăng nhập thành công ạ Sếp.'); load();
  }
  async function finishFarm() {
    if (points.length < 1) { setMsg('Sếp chạm một điểm vườn trên bản đồ giúp em ạ.'); return; }
    const c = points[0], dLat = 40 / 111320, dLng = 40 / (111320 * Math.cos(c.lat * Math.PI / 180));
    const square = [{lat:c.lat-dLat,lng:c.lng-dLng},{lat:c.lat-dLat,lng:c.lng+dLng},{lat:c.lat+dLat,lng:c.lng+dLng},{lat:c.lat+dLat,lng:c.lng-dLng}];
    const built = buildCells(square); built.center = c;
    if (!built.cells.length) { setMsg('Vườn nhỏ quá, chưa chia được ô 2m ạ. Sếp khoanh rộng hơn giúp em.'); return; }
    const ok = await act({ type: 'setFarm', polygon: square, ...built }, `Đã chốt vườn thật ${Math.round(built.areaM2).toLocaleString('vi-VN')} m², chia ${built.cells.length} ô đất ạ.`);
    if (ok) { setPoints([]); setTab('farm'); }
  }
  async function cellClick(cell, index) {
    setSelectedCell(cell.id);
    if (!state.farm || index >= state.farm.unlocked) { setMsg('Ô này chưa mở khóa ạ Sếp. Lên cấp 2 rồi mở thêm đất nhé ạ.'); return; }
    const structure = state.structures?.[cell.id];
    if (structure) { setSelectedStructure(structure); setTimeout(() => document.getElementById('animal-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100); }
    if (mode === 'build' && buildTool === 'move') {
      if (!moveFrom) {
        if (!structure) { setMsg('Sếp chạm vào công trình muốn di chuyển trước ạ.'); return; }
        setMoveFrom(cell.id); setMsg(`Đã chọn ${STRUCTURES[structure].name}, Sếp chạm ô đích để chuyển tới ạ.`); return;
      }
      const ok = await act({ type: 'moveStructure', cellId: moveFrom, toCellId: cell.id }, 'Đã di chuyển công trình ạ.');
      if (ok) setMoveFrom(null);
      return;
    }
    if (mode === 'build' && bulkSelect) {
      setBulkCells(prev => prev.includes(cell.id) ? prev.filter(id => id !== cell.id) : [...prev, cell.id]);
      return;
    }
    if (mode === 'build') {
      if (buildTool === 'demolish') {
        if (!structure) { setMsg('Ô này chưa có công trình để phá dỡ ạ.'); return; }
        await act({ type: 'removeStructure', cellId: cell.id }, `Đã phá dỡ ${STRUCTURES[structure].name.toLowerCase()}, hoàn 30% vật liệu ạ.`);
      } else if (structure) setMsg(`Ô này đang là ${STRUCTURES[structure].icon} ${STRUCTURES[structure].name} ạ. Sếp chọn phá dỡ nếu muốn xây lại nhé ạ.`);
      else await act({ type: 'placeStructure', structure: buildTool, cellId: cell.id },
        `Đã xây ${STRUCTURES[buildTool].icon} ${STRUCTURES[buildTool].name} ạ. Nông trại của Sếp ngày càng ra dáng thị trấn nhỏ rồi ạ.`);
      return;
    }
    const plot = state.plots[cell.id];
    if (structure && structure !== 'field' && !plot) {
      setMsg(Object.values(ANIMALS).some(a => a.home === structure) ? `Ô này là ${STRUCTURES[structure].icon} ${STRUCTURES[structure].name} ạ. Bảng mua vật nuôi hiện ngay bên dưới ạ Sếp.` : `Ô này là ${STRUCTURES[structure].icon} ${STRUCTURES[structure].name} ạ. Sếp sang chế độ Xây dựng để phá dỡ hoặc xây thêm nhé ạ.`);
      return;
    }
    if (plot && progress(plot, now) >= 1) await act({ type: 'harvest', cellIds: [cell.id] }, `Thu hoạch ${CROPS[plot.crop].name} xong ạ.`);
    else if (!plot) await act({ type: 'plant', crop, cellIds: [cell.id] }, `Đã gieo ${CROPS[crop].name} ạ.`);
    else if (tool === 'water') await act({ type: 'care', kind: 'water', cellId: cell.id }, 'Đã tưới, cây lớn nhanh thêm ạ.');
    else if (tool === 'fertilize') await act({ type: 'care', kind: 'fertilize', cellId: cell.id }, 'Đã bón phân hữu cơ, tốc độ x2 ạ.');
    else setMsg(`${CROPS[plot.crop].icon} ${CROPS[plot.crop].name} đang lớn ${Math.round(progress(plot, now) * 100)}%, còn khoảng ${fmtTime(Math.ceil(CROPS[plot.crop].growSec * (1 - progress(plot, now))))} ạ.`);
  }
  async function searchPlace() {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(search)}`);
    const d = await r.json();
    if (d[0]) { setCenter({ lat: Number(d[0].lat), lng: Number(d[0].lon) }); setZoom(17); }
    else setMsg('Chưa tìm thấy địa điểm này ạ.');
  }
  async function openVisit(player) {
    setSelectedPlayer(player);
    const r = await fetch(`/api/player?id=${encodeURIComponent(player.userId)}`);
    const d = await r.json();
    if (r.ok) setVisit(d); else setMsg(d.error || 'Chưa xem được vườn này ạ.');
  }

  if (!user || !state) return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <h1>🌾 Real-World Farm Pixel</h1>
        <p>Nông trại pixel dễ thương dựng trên đúng mảnh vườn thật của Sếp: khoanh vùng trên bản đồ vệ tinh, quy hoạch ruộng, đường, nhà, chuồng, xưởng như một thị trấn nhỏ, nhịp ngày game riêng sáng đẹp, mọi người chơi cùng hiện trên bản đồ tổng.</p>
        <div className="auth-feats"><span>🛰️ Vườn thật</span><span>🏡 Nông trại pixel</span><span>🏗️ Xây dựng & phân vùng</span><span>🐔 Chăn nuôi</span><span>🗺️ Bản đồ tổng</span><span>🌞 Ngày game 6 phút</span></div>
      </div>
      <div className="card auth-card">
        <h2>{auth.mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}</h2>
        <form onSubmit={doAuth} style={{ display: 'grid', gap: 10 }}>
          {auth.mode === 'register' && <input placeholder="Tên nông dân" value={auth.username} onChange={e => setAuth({ ...auth, username: e.target.value })} />}
          <input placeholder="Email" type="email" required value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })} />
          <input placeholder="Mật khẩu (từ 6 ký tự)" type="password" required value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })} />
          <button className="big">{auth.mode === 'login' ? '▶ Vào nông trại' : '🌱 Đăng ký và chơi'}</button>
        </form>
        <p><button className="ghost" onClick={() => setAuth({ ...auth, mode: auth.mode === 'login' ? 'register' : 'login' })}>{auth.mode === 'login' ? 'Chưa có tài khoản, đăng ký ạ' : 'Đã có tài khoản, đăng nhập ạ'}</button></p>
        {msg && <p className="err">{msg}</p>}
        <p className="note">{usingTurso ? 'Dữ liệu đang lưu trên Turso ạ.' : 'Bản chạy thử cục bộ, chưa nối Turso ạ.'} Không pay-to-win ạ.</p>
      </div>
    </div>
  );

  const farm = state.farm;
  const clock = gameClock(now); // nhịp game riêng, không phải giờ thật tại vườn
  const readyIds = farm ? farm.cells.slice(0, farm.unlocked).filter(c => state.plots[c.id] && progress(state.plots[c.id], now) >= 1).map(c => c.id) : [];
  const emptyIds = farm ? farm.cells.slice(0, farm.unlocked).filter(c => !state.plots[c.id] && (!state.structures?.[c.id] || state.structures[c.id] === 'field')).map(c => c.id) : [];
  const stats = farmStats(state);
  const xpBase = 50 * (state.profile.level - 1) ** 2, xpNext = 50 * state.profile.level ** 2;
  const players = (social.players || []).map(p => ({ ...p, mine: p.userId === user.id }));
  const selPlot = selectedCell ? state.plots[selectedCell] : null;

  return (
    <div className="game-shell">
      <header className="hud">
        <div className="hud-brand">🌾 <b>Real-World Farm Pixel</b></div>
        <div className="hud-res">
          <span className="res">👨‍🌾 {user.username}</span>
          <span className="res level">⭐ Cấp {state.profile.level}
            <span className="xpbar"><i style={{ width: `${Math.min(100, (state.profile.xp - xpBase) / Math.max(1, xpNext - xpBase) * 100)}%` }} /></span>
            {state.profile.xp} XP</span>
          <span className="res coins">🪙 {state.profile.coins.toLocaleString('vi-VN')} xu</span>
          <span className="res">♻️ {state.inventory.phan_huu_co || 0} phân</span>
          {farm && <span className="res hide-m">👥 {stats.residents} nông dân</span>}
          {farm && <span className="res hide-m">😊 Hạnh phúc {stats.happiness}%</span>}
          {farm && <span className="res weather hide-m">{clock.icon} {clock.label} · 1 ngày game = 6 phút</span>}
          <button className="ghost small" onClick={async () => { await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'logout' }) }); setUser(null); setState(null); }}>Đăng xuất</button>
        </div>
      </header>

      {msg && <div className="toast">{msg}</div>}

      <main className="game-main">
        {tab === 'farm' && <>
          {!farm && <div className="card">
            <h2>📍 Chọn điểm vườn của Sếp</h2>
            <p className="note">Chạm một điểm trên bản đồ để đặt vườn. Bản đồ tổng chỉ thể hiện điểm vườn của Sếp, không cần chọn ranh giới. Vào farm rồi Sếp tự quy hoạch đất và xây dựng theo ý mình ạ.</p>
            <div className="row">
              <input style={{ flex: 1, minWidth: 200 }} placeholder="Tìm địa điểm, ví dụ: Cầu Đất, Đà Lạt" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && searchPlace()} />
              <button onClick={searchPlace}>Tìm</button>
              <button className="ghost" onClick={() => navigator.geolocation?.getCurrentPosition(p => { setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }); setZoom(18); })}>📍 Vị trí của tôi</button>
            </div>
            <SatelliteMap center={center} setCenter={setCenter} zoom={zoom} setZoom={setZoom}
              drawPoints={points.slice(0,1)} onMapClick={(lat, lng) => setPoints([{ lat, lng }])} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="big" onClick={finishFarm}>🏡 Dựng farm tại điểm này</button>
              <button className="ghost" onClick={() => setPoints(p => p.slice(0, -1))}>Bỏ điểm</button>
              <button className="warn" onClick={() => setPoints([])}>Làm lại</button>
            </div>
          </div>}

          {farm && <>
            <div className="farm-stage">
              <Farm2D farm={farm} plots={state.plots} structures={state.structures} buildings={state.buildings} animals={state.animals}
                now={now} selectedId={selectedCell} selectedCells={bulkCells} onCell={cellClick} ownerName={user.username}
                buildTool={mode === 'build' ? buildTool : null} />
              <div className="stage-badge">
                🛰️ Vườn thật {farm.areaM2.toLocaleString('vi-VN')} m² · {farm.cells.length} ô 2m×2m · mở {farm.unlocked} ô
                {readyIds.length > 0 && <> · ✨ {readyIds.length} ô chín</>}
              </div>
              {showGuide && !visit && <div className="guide-card">
                <b>🌱 Cách chơi nhanh</b>
                <span>1. Chọn hạt giống ở thanh dưới, hoặc bấm 🏗️ Xây dựng để quy hoạch ruộng, đường, nhà, chuồng như thị trấn nhỏ</span>
                <span>2. Bấm ô đất để gieo, ô chín lấp lánh vàng thì bấm để thu hoạch; khu ruộng quy hoạch thu hoạch thêm 1 sản phẩm</span>
                <span>3. Kéo cảnh, phóng to thu nhỏ; cây lớn theo nhịp ngày game riêng (1 ngày game = 6 phút), không theo giờ thật</span>
                <button className="small" onClick={() => { setShowGuide(false); try { localStorage.setItem('rwf-guide-done', '1'); } catch {} }}>Đã hiểu ạ</button>
              </div>}
              <div className="stage-hint">Kéo để di chuyển cảnh · lăn chuột hoặc chụm hai ngón để phóng · bấm ô đất để gieo / chăm / thu hoạch / xây dựng</div>
            </div>

            <div className="toolbar card">
              <div className="mode-tabs">
                <button className={mode === 'farm' ? 'on' : ''} onClick={() => setMode('farm')}>🌱 Trồng trọt & chăn nuôi</button>
                <button className={mode === 'build' ? 'on' : ''} onClick={() => setMode('build')}>🏗️ Xây dựng & phân vùng</button>
              </div>
              {mode === 'build' && <>
                <div className="town-stats">
                  <span>👥 <b>{stats.residents}</b> nông dân</span>
                  <span>🏠 <b>{stats.buildings}</b> công trình</span>
                  <span>🗺️ <b>{stats.total}</b> ô đã quy hoạch</span>
                  <span>✨ Thu hút <b>{stats.appeal}</b></span>
                  <span>😊 Hạnh phúc <b>{stats.happiness}%</b></span>
                  <span>🌱 Đang trồng <b>{stats.planted}</b> ô</span>
                  <span>🐔🐄 <b>{stats.animals}</b> vật nuôi</span>
                  <span>📐 Đất mở <b>{farm.unlocked}/{farm.cells.length}</b> ô</span>
                </div>
                <div className="row">
                  <button className={bulkSelect ? 'on' : 'ghost'} onClick={() => { setBulkSelect(v => !v); setBulkCells([]); }}>{bulkSelect ? '✓ Đang chọn hàng loạt' : '☑️ Chọn nơi xây hàng loạt'}</button>
                  {bulkSelect && <><span className="note">Đã chọn {bulkCells.length} ô, chạm ô để chọn/bỏ chọn ạ.</span>
                    <button disabled={!bulkCells.length || !STRUCTURES[buildTool]} onClick={async () => { const ok = await act({ type: 'placeStructures', structure: buildTool, cellIds: bulkCells }, `Đã xây hàng loạt ${bulkCells.length} ô ạ.`); if (ok) setBulkCells([]); }}>🏗️ Xây {STRUCTURES[buildTool]?.name || 'công trình'} trên {bulkCells.length} ô đã chọn</button>
                    <button className="warn" disabled={!bulkCells.length} onClick={async () => { const ok = await act({ type: 'removeStructures', cellIds: bulkCells }, 'Đã phá dỡ hàng loạt, hoàn 30% vật liệu ạ.'); if (ok) setBulkCells([]); }}>🧨 Phá dỡ hàng loạt</button>
                    <button className="ghost" onClick={() => setBulkCells([])}>Xóa chọn</button></>}
                </div>
                {bulkSelect && bulkCells.length > 0 && <div className="card" style={{ margin: '10px 0', padding: 12 }}>
                  <b>🏗️ Đã chọn {bulkCells.length} ô (màu cam ✓) — Sếp chọn xây gì ạ?</b>
                  <p className="note">Chạm một công trình bên dưới rồi bấm nút Xây ở trên. Công trình lớn chiếm nhiều ô: số ô đã chọn sẽ chia thành từng công trình, chỉ xây trong đúng phần ô Sếp đã chọn ạ.</p>
                  <div className="seed-row build-row">
                    {Object.entries(STRUCTURES).map(([k, v]) => {
                      const locked = state.profile.level < v.level;
                      const count = Math.floor(bulkCells.length / (v.size || 1));
                      return (
                        <button key={k} className={`seed build ${buildTool === k ? 'on' : ''} ${locked || !count ? 'dim' : ''}`}
                          title={v.desc} onClick={() => setBuildTool(k)}>
                          <span className="seed-icon">{v.icon}</span>{v.name}
                          <small>{v.size || 1} ô/cái · xây được {count} cái · {count * v.cost} xu{locked ? ` · cần cấp ${v.level}` : ''}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>}
                <div className="card" style={{ margin: '10px 0', padding: 12 }}>
                  <b>⭐ Cấp {state.profile.level} · càng lên cấp càng mở khóa chức năng hay hơn</b>
                  <div className="row" style={{ marginTop: 8 }}>{LEVEL_UNLOCKS.map(u => <span key={u.level} className="res" style={{ opacity: state.profile.level >= u.level ? 1 : .45 }}>{state.profile.level >= u.level ? '✓' : '🔒'} Cấp {u.level}: {u.icon} {u.name}</span>)}</div>
                </div>
                <p className="note">Chọn một vùng/công trình rồi bấm lên ô đất đã mở khóa để xây ạ. Đường, cây xanh và hoa làm nông dân hạnh phúc hơn; nhà thêm nông dân; khu ruộng thu hoạch thêm 1 sản phẩm. Phá dỡ hoàn 30% vật liệu ạ.</p>
                <div className="seed-row build-row">
                  {Object.entries(STRUCTURES).map(([k, v]) => {
                    const locked = state.profile.level < v.level;
                    const afford = state.profile.coins >= v.cost;
                    return (
                      <button key={k} className={`seed build ${buildTool === k ? 'on' : ''} ${locked || !afford ? 'dim' : ''}`}
                        title={v.desc} onClick={() => setBuildTool(k)}>
                        <span className="seed-icon">{v.icon}</span>{v.name}
                        <small>{v.zone} · {v.size || 1} ô · {v.cost} xu{locked ? ` · cần cấp ${v.level}` : ''}</small>
                      </button>
                    );
                  })}
                  <button className={`seed build demolish ${buildTool === 'demolish' ? 'on' : ''}`} onClick={() => setBuildTool('demolish')}>
                    <span className="seed-icon">🧨</span>Phá dỡ<small>hoàn 30% vật liệu</small>
                  </button>
                  <button className={`seed build ${buildTool === 'move' ? 'on' : ''}`} onClick={() => { setBuildTool('move'); setMoveFrom(null); }}>
                    <span className="seed-icon">🚚</span>Di chuyển công trình<small>chạm công trình rồi chạm ô đích</small>
                  </button>
                </div>
              </>}
              {mode === 'farm' && <div className="seed-row">
                {Object.entries(CROPS).map(([k, v]) => (
                  <button key={k} className={`seed ${crop === k && tool === 'plant' ? 'on' : ''}`}
                    onClick={() => { setCrop(k); setTool('plant'); }}>
                    <span className="seed-icon">{v.icon}</span>{v.name}
                    <small>{state.profile.level < (v.level || 1) ? `🔒 cấp ${v.level}` : `${v.seedCost} xu · ${fmtTime(v.growSec)}`}</small>
                  </button>
                ))}
                <button className={`seed ${tool === 'water' ? 'on' : ''}`} onClick={() => setTool('water')}><span className="seed-icon">💧</span>Tưới<small>+20% lớn</small></button>
                <button className={`seed ${tool === 'fertilize' ? 'on' : ''}`} onClick={() => setTool('fertilize')}><span className="seed-icon">♻️</span>Bón phân<small>tốc độ x2</small></button>
              </div>}
              {mode === 'farm' && <>
              <div className="card" style={{ margin: '10px 0', padding: 12 }}>
                <p className="note">🍚 Áp lực lương thực: mỗi ngày cần {foodNeed(state).total} phần ăn ({foodNeed(state).farmers} cho nông dân, {foodNeed(state).animals} cho vật nuôi). Kho thức ăn hiện có {foodStock(state)} phần{state.foodShortage ? `, đang thiếu ${state.foodShortage} phần` : ''}. 💰 Lương nông dân: {salaryNeed(state)} xu/ngày{state.salaryShortage ? `, đang thiếu lương ${state.salaryShortage} xu` : ''}. Nông dân và vật nuôi càng nhiều càng phải trồng nhiều thức ăn và kiếm đủ tiền trả lương ạ.</p>
                <div className="row spread"><b>👨‍🌾 NPC nông dân tự vận hành</b>
                  <button className={state.npc?.enabled ? 'on' : 'ghost'} onClick={() => act({ type: 'setNpc', enabled: !state.npc?.enabled, crop }, state.npc?.enabled ? 'Đã cho NPC nghỉ ạ.' : 'NPC bắt đầu tự trồng, chăm sóc, thu hoạch và bán nông sản ạ.')}>{state.npc?.enabled ? '✓ Đang làm việc' : 'Bật NPC'}</button></div>
                <p className="note">Nhân vật NPC tự làm việc hoàn toàn: tự chọn cây luân canh sinh sôi theo khu ruộng Sếp quy hoạch, tự gieo, tưới, thu hoạch rồi bán, thu trứng/sữa/len rồi bán, kể cả khi Sếp vắng mặt. Mỗi nông dân chăm tối đa 12 ô, xây thêm nhà dân để tăng sức làm. Sếp chỉ quy hoạch đất và xây farm theo ý mình ạ.</p>
                <div className="row"><button className={state.npc?.crop === 'auto' ? 'on' : 'ghost'} onClick={() => act({ type: 'setNpc', enabled: true, crop: 'auto' }, 'NPC tự chọn cây luân canh ạ.')}>🤖 Tự chọn cây</button>{Object.entries(CROPS).map(([k, v]) => <button key={k} className={state.npc?.crop === k ? 'on' : 'ghost'} onClick={() => { setCrop(k); act({ type: 'setNpc', enabled: !!state.npc?.enabled, crop: k }, `NPC sẽ trồng ${v.name.toLowerCase()} ạ.`); }}>{v.icon} {v.name}</button>)}</div>
                {state.npc?.log && <p className="note">🕐 {state.npc.log}</p>}
              </div>
              <div className="row">
                <button disabled={!readyIds.length} onClick={() => act({ type: 'harvest', cellIds: readyIds }, `Thu hoạch ${readyIds.length} ô chín xong ạ.`)}>✨ Thu hoạch hết ({readyIds.length})</button>
                <button className="ghost" disabled={!emptyIds.length} onClick={() => act({ type: 'plant', crop, cellIds: emptyIds.slice(0, 100) }, `Đã gieo ${CROPS[crop].name} khắp ô trống ạ.`)}>🌱 Gieo hết ô trống ({emptyIds.length})</button>
                <button className="warn" onClick={() => act({ type: 'unlock' })}>Mở thêm 10 ô đất</button>
                {Object.entries(ANIMALS).map(([k, a]) => {
                  const count = state.animals?.[k] || 0;
                  const readyAt = state.animalReadyAt?.[k] || 0;
                  const ready = count > 0 && now >= readyAt;
                  return <button key={k} className={ready ? '' : 'ghost'} disabled={!count}
                    onClick={() => act({ type: 'collectAnimal', animal: k }, `Thu ${a.productName.toLowerCase()} từ ${count} ${a.name.toLowerCase()} xong ạ.`)}>
                    {a.icon} {a.name} ×{count} · {ready ? `thu ${a.productName.toLowerCase()} ngay` : count ? `còn ${fmtTime(readyAt - now)}` : 'chưa nuôi'}
                  </button>;
                })}
                <button className="ghost" onClick={() => { if (confirm('Khoanh lại vườn mới ạ Sếp? Cây đang trồng sẽ mất ạ.')) act({ type: 'clearFarm' }, 'Sếp khoanh vườn mới giúp em ạ.'); }}>🛰️ Khoanh vườn khác</button>
              </div>
              </>}
              {mode === 'build' && <div className="row">
                <button className="warn" onClick={() => act({ type: 'unlock' })}>Mở thêm 10 ô đất</button>
                <button className="ghost" onClick={() => { if (confirm('Khoanh lại vườn mới ạ Sếp? Cây đang trồng sẽ mất ạ.')) act({ type: 'clearFarm' }, 'Sếp khoanh vườn mới giúp em ạ.'); }}>🛰️ Khoanh vườn khác</button>
              </div>}
              {mode === 'build' && selectedCell && state.structures?.[selectedCell] && <p className="note">{STRUCTURES[state.structures[selectedCell]].icon} Ô đang chọn: {STRUCTURES[state.structures[selectedCell]].name} · {STRUCTURES[state.structures[selectedCell]].desc}</p>}
              {selectedCell && state.structures?.[selectedCell] && Object.values(ANIMALS).some(a => a.home === state.structures[selectedCell]) && (() => {
                const home = state.structures[selectedCell];
                const homeCount = Object.values(state.structures).filter(v => v === home).length;
                const perHome = home === 'pond' ? 10 : 1;
                return <div id="animal-panel" className="card" style={{ margin: '10px 0', padding: 12, border: '3px solid #f59e0b' }}>
                  <b>{STRUCTURES[home].icon} {STRUCTURES[home].name} · {homeCount} công trình, mỗi công trình chứa {perHome} con</b>
                  <p className="note">Nhấn vào chuồng là mua, cho ăn và thu sản phẩm ngay tại đây ạ. Thức ăn đang có: {state.inventory.thuc_an || 0}. Vật nuôi chưa được cho ăn sẽ chưa cho kết quả ạ.</p>
                  <div className="grid">{Object.entries(ANIMALS).filter(([, a]) => a.home === home).map(([k, a]) => {
                    const count = state.animals?.[k] || 0;
                    const readyAt = state.animalReadyAt?.[k] || 0;
                    return <div key={k} className="stat">{a.icon} {a.name}<b>{count} con</b>
                      <span className="note">{state.profile.level < (a.level || 1) ? `Mở khóa ở cấp ${a.level}` : `Cho ${a.productName.toLowerCase()} mỗi ${fmtTime(a.cycleSec)}${count ? (now >= readyAt ? ' · sẵn sàng thu' : ` · còn ${fmtTime(readyAt - now)}`) : ''}`}</span>
                      <div className="row">
                        <button onClick={() => act({ type: 'buyAnimal', animal: k }, `Đã mua thêm ${a.name.toLowerCase()} ạ.`)}>Mua · {a.cost} xu</button>
                        <button className="ghost" disabled={!count} onClick={() => act({ type: 'feedAnimal', animal: k }, `Đã cho đàn ${a.name.toLowerCase()} ăn ạ.`)}>Cho ăn</button>
                        <button className="ghost" disabled={!count || now < readyAt} onClick={() => act({ type: 'collectAnimal', animal: k }, `Thu ${a.productName.toLowerCase()} xong ạ.`)}>Thu {a.productName.toLowerCase()}</button>
                      </div>
                    </div>;
                  })}</div>
                  <div className="row" style={{ marginTop: 10 }}>
                    <button className="ghost" onClick={() => act({ type: 'craftFeed' }, 'Đã chế 3 thức ăn vật nuôi ạ.')}>🌾 Chế 3 thức ăn (1 rau xanh + 1 ngô)</button>
                  </div>
                </div>;
              })()}
              {mode === 'farm' && selPlot && <p className="note">{CROPS[selPlot.crop].icon} Ô đang chọn: {CROPS[selPlot.crop].name} lớn {Math.round(progress(selPlot, now) * 100)}%
                {selPlot.watered ? ' · đã tưới' : ''}{selPlot.boostUntil > now ? ' · đang bón phân x2' : ''}</p>}
            </div>
          </>}
        </>}

        {tab === 'world' && <div className="card">
          <h2>🗺️ Bản đồ tổng — mọi người chơi trên vườn thật</h2>
          <p className="note">Mỗi ghim là một nông trại thật của người chơi, cập nhật âm thầm mỗi phút. Bấm ghim để xem nông trại pixel của họ và ghé tưới giúp ạ. Hiện có <b>{players.length}</b> nông trại trên bản đồ.</p>
          <div className="row">
            <button className="ghost" onClick={() => { if (farm) { setWorldCenter(farm.center); setWorldZoom(14); } }}>🏡 Về vườn của Sếp</button>
            <button className="ghost" onClick={() => { setWorldCenter({ lat: 15.9, lng: 107.8 }); setWorldZoom(6); }}>🇻🇳 Xem cả Việt Nam</button>
            <button className="ghost" onClick={loadSocial}>↻ Làm mới ngay</button>
          </div>
          <SatelliteMap center={worldCenter} setCenter={setWorldCenter} zoom={worldZoom} setZoom={setWorldZoom}
            players={players} selectedPlayerId={selectedPlayer?.userId} onPlayer={openVisit} heightClass="world-map" />
          {selectedPlayer && <div className="player-card">
            <div>
              <b>{selectedPlayer.mine ? '🏡' : '👨‍🌾'} {selectedPlayer.username}</b> · Cấp {selectedPlayer.level}
              {farm && !selectedPlayer.mine ? ` · cách vườn Sếp ${distKm(farm.center, selectedPlayer.center)} km` : ''}
              <div className="note">Vườn thật {Number(selectedPlayer.areaM2 || 0).toLocaleString('vi-VN')} m² · {selectedPlayer.cells} ô đất · đang trồng {selectedPlayer.planted} ô · 🏗️ {selectedPlayer.structures || 0} công trình · 🐔 {selectedPlayer.animals?.ga || 0} · 🐄 {selectedPlayer.animals?.bo || 0}</div>
            </div>
            <div className="row">
              <button onClick={() => openVisit(selectedPlayer)}>🏡 Xem nông trại pixel</button>
              {!selectedPlayer.mine && <button className="ghost" onClick={() => act({ type: 'helpNeighbor', targetId: selectedPlayer.userId }, `Đã ghé tưới giúp vườn ${selectedPlayer.username} ạ.`)}>💧 Ghé tưới giúp</button>}
            </div>
          </div>}
          <div className="player-list">
            {players.map(p => (
              <button key={p.userId} className={`player-row ${selectedPlayer?.userId === p.userId ? 'on' : ''}`}
                onClick={() => { setWorldCenter(p.center); setWorldZoom(z => Math.max(z, 15)); openVisit(p); }}>
                <span>{p.mine ? '🏡' : '👨‍🌾'} <b>{p.username}</b>{p.mine ? ' (Sếp)' : ''} · Lv{p.level}</span>
                <span className="note">{Number(p.areaM2 || 0).toLocaleString('vi-VN')} m² · 🌱 {p.planted} ô{farm && !p.mine ? ` · ${distKm(farm.center, p.center)} km` : ''}</span>
              </button>
            ))}
            {!players.length && <p className="note">Chưa ai khoanh vườn ạ. Sếp khoanh vườn đầu tiên để hiện trên bản đồ tổng nhé ạ.</p>}
          </div>
        </div>}

        {tab === 'inventory' && <div className="card"><h2>🎒 Kho chứa</h2>
          {(() => { const total = Object.entries(ITEMS).reduce((s, [k, it]) => s + (state.inventory[k] || 0) * it.sell, 0); return total > 0 && <div className="row" style={{ marginBottom: 10 }}>
            <button onClick={() => { if (confirm(`Bán nhanh toàn bộ kho lấy ${total} xu ạ Sếp?`)) act({ type: 'sellAll' }, `Đã bán nhanh toàn bộ kho, nhận ${total} xu ạ.`); }}>⚡ Bán nhanh tất cả · {total} xu</button>
          </div>; })()}
          <div className="grid">{Object.entries(state.inventory).map(([k, v]) => (
            <div key={k} className="stat">{ITEMS[k]?.icon || '♻️'} {ITEMS[k]?.name || 'Phân hữu cơ'}<b>{v}</b>
              {ITEMS[k] && v > 0 && <div className="row">
                <button onClick={() => act({ type: 'sell', item: k, qty: 1 })}>Bán 1</button>
                {v >= 10 && <button onClick={() => act({ type: 'sell', item: k, qty: 10 })}>Bán 10</button>}
                <button onClick={() => act({ type: 'sell', item: k, qty: 'all' }, `Đã bán hết ${v} ${ITEMS[k].name.toLowerCase()}, nhận ${v * ITEMS[k].sell} xu ạ.`)}>Bán hết · {v * ITEMS[k].sell} xu</button>
                <button className="ghost" onClick={() => act({ type: 'listMarket', item: k, qty: 1, price: ITEMS[k].sell })}>Đăng chợ</button></div>}
            </div>))}
          </div>
          <h2>🐔 Chăn nuôi</h2>
          <div className="grid">{Object.entries(ANIMALS).map(([k, a]) => {
            const count = state.animals?.[k] || 0;
            const readyAt = state.animalReadyAt?.[k] || 0;
            return <div key={k} className="stat">{a.icon} {a.name}<b>{count} con</b>
              <span className="note">Cho {a.productName.toLowerCase()} mỗi {fmtTime(a.cycleSec)}{count ? (now >= readyAt ? ' · sẵn sàng thu' : ` · còn ${fmtTime(readyAt - now)}`) : ''}</span>
              <div className="row">
                <button onClick={() => act({ type: 'buyAnimal', animal: k }, `Đã mua thêm ${a.name.toLowerCase()} ạ.`)}>Mua · {a.cost} xu</button>
                <button className="ghost" disabled={!count || now < readyAt} onClick={() => act({ type: 'collectAnimal', animal: k })}>Thu {a.productName.toLowerCase()}</button>
              </div>
            </div>;
          })}</div>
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
          {social.neighbors.length === 0 && <p className="note">Chưa có hàng xóm nào gần vườn của Sếp ạ. Mời bạn bè cùng khoanh vườn thật, hoặc xem mọi người trên bản đồ tổng nhé ạ.</p>}
          {social.neighbors.map(n => <div key={n.userId} className="row spread">
            <span>👨‍🌾 {n.username} · Cấp {n.level}{n.distanceKm != null ? ` · cách ${n.distanceKm} km` : ''} · {Object.keys(n.plots).length} ô đang trồng</span>
            <span className="row">
              <button className="ghost" onClick={() => { setTab('world'); openVisit(players.find(p => p.userId === n.userId) || n); }}>Xem vườn 2D</button>
              <button onClick={() => act({ type: 'helpNeighbor', targetId: n.userId })}>💧 Ghé tưới giúp</button>
            </span></div>)}
          <h2>🛒 Chợ nông sản</h2>
          {social.market.length === 0 && <p className="note">Chợ chưa có món nào ạ. Sếp đăng bán từ kho chứa nhé ạ.</p>}
          {social.market.map(m => <div key={m.id} className="row spread">
            <span>{ITEMS[m.item_id]?.icon} {ITEMS[m.item_id]?.name} × {m.quantity} · {m.price} xu/món · của {m.seller_name}</span>
            <button onClick={() => act({ type: 'buyMarket', listingId: m.id }).then(loadSocial)}>Mua</button></div>)}
        </div>}

        <p className="note center">{usingTurso ? 'Dữ liệu lưu trên Turso qua máy chủ ạ.' : 'Đang chạy thử cục bộ, chưa nối Turso ạ.'} Cây lớn theo nhịp ngày game riêng tính bằng giờ máy chủ (1 ngày game = 6 phút), không theo giờ hay thời tiết thật, chỉnh giờ điện thoại không gian lận được ạ.</p>
      </main>

      {visit && <div className="visit-overlay" onClick={() => setVisit(null)}>
        <div className="visit-panel" onClick={e => e.stopPropagation()}>
          <div className="row spread">
            <h2>🏡 Nông trại của {visit.username} · Cấp {visit.level}</h2>
            <button className="ghost" onClick={() => setVisit(null)}>✕ Đóng</button>
          </div>
          <p className="note">Vườn thật {Number(visit.farm.areaM2 || 0).toLocaleString('vi-VN')} m² tại vị trí của họ, cây đang lớn theo nhịp ngày game riêng. Kéo để di chuyển cảnh, lăn chuột để phóng ạ.</p>
          <Farm2D farm={visit.farm} plots={visit.plots} structures={visit.structures} buildings={visit.buildings} animals={visit.animals}
            now={now} readOnly ownerName={visit.username} />
          {visit.userId !== user.id && <div className="row" style={{ marginTop: 10 }}>
            <button onClick={() => act({ type: 'helpNeighbor', targetId: visit.userId }, `Đã ghé tưới giúp vườn ${visit.username} ạ.`)}>💧 Ghé tưới giúp vườn này</button>
          </div>}
        </div>
      </div>}

      <nav className="bottom-nav">
        {[['farm', '🏡', 'Nông trại pixel'], ['world', '🗺️', `Bản đồ tổng${players.length ? ` (${players.length})` : ''}`], ['inventory', '🎒', 'Kho & nuôi'], ['social', '🛒', 'Chợ & hàng xóm']].map(([k, icon, label]) =>
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{icon}</span>{label}</button>)}
      </nav>
    </div>
  );
}
