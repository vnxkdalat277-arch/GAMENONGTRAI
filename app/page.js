'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import Farm2D from '../components/Farm2D';
import SatelliteMap from '../components/SatelliteMap';
import {
  CROPS, PRODUCTS, ITEMS, ANIMALS, STRUCTURES, STRUCTURE_CATEGORIES,
  LEVEL_UNLOCKS, ACHIEVEMENTS, FARMER_ROLES, UPGRADES, PETS,
  foodNeed, foodStock, salaryNeed, farmStats, progress, gameClock,
  getHomeCapacityInfo, getFarmModifiers, effectiveBuildCost,
  achievementValue, evaluateStory,
} from '../lib/game';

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
  for (let y = Math.floor(minY / 2) * 2; y < maxY; y += 2) {
    for (let x = Math.floor(minX / 2) * 2; x < maxX; x += 2) {
      const c = { lat: center.lat + (y + 1) / mLat, lng: center.lng + (x + 1) / mLng };
      if (pointInPolygon(c, polygon)) cells.push({ id: `${Math.round(x)}_${Math.round(y)}`, lat: c.lat, lng: c.lng });
      if (cells.length >= 5000) break;
    }
  }
  cells.sort((a, b) => ((a.lat - center.lat) ** 2 + (a.lng - center.lng) ** 2) - ((b.lat - center.lat) ** 2 + (b.lng - center.lng) ** 2));
  return { center, areaM2: area, cells };
}
const distKm = (a, b) => {
  if (!a || !b) return null;
  const R = 6371, p = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * p / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin((b.lng - a.lng) * p / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
};
const fmtTime = sec => {
  const s = Math.max(0, Math.ceil(sec));
  if (s >= 3600) return `${Math.floor(s / 3600)}g ${Math.floor((s % 3600) / 60)}p`;
  if (s >= 120) return `${Math.ceil(s / 60)} phút`;
  return `${s} giây`;
};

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
  const [mode, setMode] = useState('farm');
  const [buildCat, setBuildCat] = useState('all');
  const [buildTool, setBuildTool] = useState('field');
  const [tab, setTab] = useState('farm');
  const [social, setSocial] = useState({ neighbors: [], market: [], players: [] });
  const [selectedCell, setSelectedCell] = useState(null);
  const [bulkSelect, setBulkSelect] = useState(false);
  const [bulkCells, setBulkCells] = useState([]);
  const [moveFrom, setMoveFrom] = useState(null);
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
      setUser(prev => JSON.stringify(prev) === JSON.stringify(d.user) ? prev : d.user);
      setState(prev => JSON.stringify(prev) === JSON.stringify(d.state || null) ? prev : (d.state || null));
      setUsingTurso(d.usingTurso);
    } catch {}
  }, []);

  const loadSocial = useCallback(async () => {
    try {
      const r = await fetch('/api/social'); const d = await r.json();
      if (r.ok) setSocial(prev => JSON.stringify(prev) === JSON.stringify(d) ? prev : d);
    } catch {}
  }, []);

  useEffect(() => {
    load();
    const tick = setInterval(() => setNow(Math.floor(Date.now() / 1000) + offsetRef.current), 1500);
    const poll = setInterval(() => { if (!document.hidden) load(); }, 60000);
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
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4200); return () => clearTimeout(t); }, [msg]);

  async function act(body, okMsg = 'Đã cập nhật!') {
    const r = await fetch('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error || 'Có lỗi xảy ra.'); return null; }
    if (d.serverNow) offsetRef.current = d.serverNow - Math.floor(Date.now() / 1000);
    setState(d.state);
    setMsg(typeof okMsg === 'function' ? okMsg(d) : okMsg);
    loadSocial();
    return d;
  }

  async function doAuth(e) {
    e.preventDefault();
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error); return; }
    setMsg('Chào mừng bạn về nông trại cao nguyên!');
    load();
  }

  async function finishFarm() {
    if (points.length < 1) { setMsg('Hãy chạm một điểm trên bản đồ vệ tinh để chọn vị trí mảnh vườn.'); return; }
    const c = points[0], dLat = 40 / 111320, dLng = 40 / (111320 * Math.cos(c.lat * Math.PI / 180));
    const square = [
      { lat: c.lat - dLat, lng: c.lng - dLng },
      { lat: c.lat - dLat, lng: c.lng + dLng },
      { lat: c.lat + dLat, lng: c.lng + dLng },
      { lat: c.lat + dLat, lng: c.lng - dLng },
    ];
    const built = buildCells(square); built.center = c;
    if (!built.cells.length) { setMsg('Vườn chưa đủ ô 2m×2m, hãy chọn lại điểm khác.'); return; }
    const ok = await act({ type: 'setFarm', polygon: square, ...built }, `Đã dựng mảnh vườn thật ${Math.round(built.areaM2).toLocaleString('vi-VN')} m² (mở sẵn 64 ô đầu tiên)!`);
    if (ok) { setPoints([]); setTab('farm'); }
  }

  async function cellClick(cell, index) {
    setSelectedCell(cell.id);
    if (!state.farm || index >= state.farm.unlocked) {
      setMsg('Ô đất này còn hoang, bấm nút "Khai hoang +16 ô" để mở rộng vườn nhé.');
      return;
    }
    const structure = state.structures?.[cell.id];
    const isPen = structure && (STRUCTURES[structure]?.openAir);
    if (isPen && mode === 'farm') {
      setTimeout(() => document.getElementById('animal-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }

    if (mode === 'build' && buildTool === 'move') {
      if (!moveFrom) {
        if (!structure) { setMsg('Chạm vào công trình muốn di chuyển trước nhé.'); return; }
        setMoveFrom(cell.id);
        setMsg(`Đã chọn ${STRUCTURES[structure].name}, giờ chạm vị trí mới để đặt.`);
        return;
      }
      const ok = await act({ type: 'moveStructure', cellId: moveFrom, toCellId: cell.id }, 'Đã di chuyển công trình gọn gàng!');
      if (ok) setMoveFrom(null);
      return;
    }

    if (mode === 'build' && bulkSelect) {
      setBulkCells(prev => prev.includes(cell.id) ? prev.filter(id => id !== cell.id) : [...prev, cell.id]);
      return;
    }

    if (mode === 'build') {
      if (buildTool === 'demolish') {
        if (!structure) { setMsg('Ô này chưa có công trình để phá dỡ.'); return; }
        await act({ type: 'removeStructure', cellId: cell.id }, `Đã phá dỡ ${STRUCTURES[structure].name.toLowerCase()} và hoàn lại vật liệu.`);
      } else if (structure) {
        setMsg(`Ô này đang là ${STRUCTURES[structure].icon} ${STRUCTURES[structure].name}. Chọn Di chuyển hoặc Phá dỡ nếu muốn đổi chỗ.`);
      } else {
        const def = STRUCTURES[buildTool];
        await act({ type: 'placeStructure', structure: buildTool, cellId: cell.id }, `Đã xây ${def.icon} ${def.name} (${def.w * 2}m×${def.h * 2}m)!`);
      }
      return;
    }

    const plot = state.plots[cell.id];
    const mods = getFarmModifiers(state);
    if (structure && structure !== 'field' && !plot) {
      if (isPen) {
        setMsg(`${STRUCTURES[structure].icon} ${STRUCTURES[structure].name}: quản lý mua, cho ăn và thu sản phẩm ngay bên dưới.`);
      } else {
        setMsg(`${STRUCTURES[structure].icon} ${STRUCTURES[structure].name}: ${STRUCTURES[structure].desc}`);
      }
      return;
    }
    if (plot && progress(plot, now, mods.growthSpeed) >= 1) {
      await act({ type: 'harvest', cellIds: [cell.id] }, `Thu hoạch ${CROPS[plot.crop].name} vào kho!`);
    } else if (!plot) {
      await act({ type: 'plant', crop, cellIds: [cell.id] }, `Đã gieo ${CROPS[crop].name}.`);
    } else if (tool === 'water') {
      await act({ type: 'care', kind: 'water', cellId: cell.id }, 'Đã tưới nước, cây lớn nhanh thêm +20%!');
    } else if (tool === 'fertilize') {
      await act({ type: 'care', kind: 'fertilize', cellId: cell.id }, 'Đã bón phân hữu cơ, tốc độ x2 và tăng sức khỏe đất!');
    } else {
      const pr = progress(plot, now, mods.growthSpeed);
      const rem = Math.ceil((CROPS[plot.crop].growSec / mods.growthSpeed) * (1 - pr));
      setMsg(`${CROPS[plot.crop].icon} ${CROPS[plot.crop].name} đang lớn ${Math.round(pr * 100)}%, còn khoảng ${fmtTime(rem)}.`);
    }
  }

  async function searchPlace() {
    if (!search.trim()) return;
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(search)}`);
    const d = await r.json();
    if (d[0]) { setCenter({ lat: Number(d[0].lat), lng: Number(d[0].lon) }); setZoom(17); }
    else setMsg('Chưa tìm thấy địa điểm này.');
  }

  async function openVisit(player) {
    setSelectedPlayer(player);
    const r = await fetch(`/api/player?id=${encodeURIComponent(player.userId)}`);
    const d = await r.json();
    if (r.ok) setVisit(d); else setMsg(d.error || 'Chưa xem được nông trại này.');
  }

  if (!user || !state) return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <h1>🌾 Real-World Farm Pixel</h1>
        <p>Thừa kế mảnh vườn thật trên bản đồ vệ tinh, dựng nông trại pixel pastel dễ thương: cày luống rau, dựng chuồng rào thoáng đón nắng, thuê nông dân, giao đơn hàng và cùng hàng xóm xây nên thị trấn cao nguyên xanh mát.</p>
        <div className="auth-feats">
          <span>🛰️ Vườn thật vệ tinh</span>
          <span>🐾 Chuồng mở không mái</span>
          <span>📖 Cốt truyện 4 chương</span>
          <span>👨‍🌾 Đội nông dân phân vai</span>
          <span>🌞 Ngày game 6 phút</span>
        </div>
      </div>
      <div className="card auth-card">
        <h2>{auth.mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}</h2>
        <form onSubmit={doAuth} style={{ display: 'grid', gap: 10 }}>
          {auth.mode === 'register' && <input placeholder="Tên chủ nông trại" value={auth.username} onChange={e => setAuth({ ...auth, username: e.target.value })} />}
          <input placeholder="Email" type="email" required value={auth.email} onChange={e => setAuth({ ...auth, email: e.target.value })} />
          <input placeholder="Mật khẩu (từ 6 ký tự)" type="password" required value={auth.password} onChange={e => setAuth({ ...auth, password: e.target.value })} />
          <button className="big">{auth.mode === 'login' ? '▶ Vào nông trại' : '🌱 Đăng ký & nhận mảnh vườn'}</button>
        </form>
        <p><button className="ghost" onClick={() => setAuth({ ...auth, mode: auth.mode === 'login' ? 'register' : 'login' })}>{auth.mode === 'login' ? 'Chưa có tài khoản? Đăng ký ngay' : 'Đã có tài khoản? Đăng nhập'}</button></p>
        {msg && <p className="err">{msg}</p>}
        <p className="note">{usingTurso ? 'Dữ liệu lưu đồng bộ trên máy chủ Turso.' : 'Đang chạy cục bộ (bộ nhớ tạm).'} Không pay-to-win.</p>
      </div>
    </div>
  );

  const farm = state.farm;
  const clock = gameClock(now);
  const mods = getFarmModifiers(state);
  const stats = farmStats(state);
  const stories = evaluateStory(state);
  const activeStory = stories.find(c => c.unlocked && !c.done) || stories[stories.length - 1];
  const claimableStoryCount = stories.filter(c => c.unlocked && c.ready && !c.done).length;
  const claimableAchCount = ACHIEVEMENTS.filter(a => !state.claimed.includes(a.id) && achievementValue(state, a.id) >= a.target).length;
  const todayStr = new Date(now * 1000).toISOString().slice(0, 10);
  const canDaily = state.dailyClaimed !== todayStr;
  const questBadge = claimableStoryCount + claimableAchCount + (canDaily ? 1 : 0);

  const readyIds = farm ? farm.cells.slice(0, farm.unlocked).filter(c => state.plots[c.id] && progress(state.plots[c.id], now, mods.growthSpeed) >= 1).map(c => c.id) : [];
  const emptyIds = farm ? farm.cells.slice(0, farm.unlocked).filter(c => !state.plots[c.id] && (!state.structures?.[c.id] || state.structures[c.id] === 'field')).map(c => c.id) : [];
  const unlockCost = farm ? 50 + Math.floor(farm.unlocked / 16) * 20 : 50;
  const xpBase = 50 * (state.profile.level - 1) ** 2, xpNext = 50 * state.profile.level ** 2;
  const players = (social.players || []).map(p => ({ ...p, mine: p.userId === user.id }));
  const selPlot = selectedCell ? state.plots[selectedCell] : null;
  const selStructKey = selectedCell ? state.structures?.[selectedCell] : null;
  const selPenHome = selStructKey && STRUCTURES[selStructKey]?.openAir
    ? (selStructKey === 'khu_chan_nuoi' ? 'barn' : selStructKey)
    : null;
  const sellPct = Math.round((mods.sellMultiplier - 1) * 100);
  const growPct = Math.round((mods.growthSpeed - 1) * 100);

  const filteredStructures = Object.entries(STRUCTURES).filter(([, v]) => buildCat === 'all' || v.cat === buildCat);

  return (
    <div className="game-shell">
      <header className="hud">
        <div className="hud-brand">🌾 <b>Real-World Farm Pixel</b></div>
        <div className="hud-res">
          <span className="res">👨‍🌾 {user.username}</span>
          <span className="res level">⭐ Cấp {state.profile.level}
            <span className="xpbar"><i style={{ width: `${Math.min(100, (state.profile.xp - xpBase) / Math.max(1, xpNext - xpBase) * 100)}%` }} /></span>
            {state.profile.xp} XP
          </span>
          <span className="res coins">🪙 {state.profile.coins.toLocaleString('vi-VN')} xu</span>
          <span className="res">🌿 Đất {Math.round(state.soilHealth ?? 85)}%</span>
          {farm && <span className="res hide-m">👥 {stats.residents} cư dân</span>}
          {farm && <span className="res hide-m">😊 {stats.happiness}%</span>}
          {farm && <span className="res hide-m">{clock.icon} {clock.label}</span>}
          <button className="ghost small" onClick={async () => { await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'logout' }) }); setUser(null); setState(null); }}>Đăng xuất</button>
        </div>
      </header>

      {msg && <div className="toast">{msg}</div>}

      <main className="game-main">
        {tab === 'farm' && <>
          {!farm && <div className="card">
            <h2>📍 Chọn vị trí mảnh vườn thật của bạn</h2>
            <p className="note">Chạm một điểm trên bản đồ vệ tinh (hoặc tìm địa danh Đà Lạt / quê nhà của bạn) để khởi tạo mảnh đất 80m×80m chia lưới 2m×2m. Bạn được mở sẵn 64 ô trung tâm và có thể khai hoang mở rộng dần.</p>
            <div className="row">
              <input style={{ flex: 1, minWidth: 200 }} placeholder="Tìm địa điểm, ví dụ: Cầu Đất, Đà Lạt" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && searchPlace()} />
              <button onClick={searchPlace}>Tìm</button>
              <button className="ghost" onClick={() => navigator.geolocation?.getCurrentPosition(p => { setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }); setZoom(18); })}>📍 Vị trí của tôi</button>
            </div>
            <SatelliteMap center={center} setCenter={setCenter} zoom={zoom} setZoom={setZoom}
              drawPoints={points.slice(0, 1)} onMapClick={(lat, lng) => setPoints([{ lat, lng }])} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="big" onClick={finishFarm}>🏡 Dựng nông trại tại điểm này</button>
              <button className="ghost" onClick={() => setPoints([])}>Chọn lại</button>
            </div>
          </div>}

          {farm && <>
            {/* Thanh dẫn cốt truyện siêu gọn */}
            {activeStory && <div className={`story-strip ${activeStory.ready && !activeStory.done ? 'ready' : ''}`}>
              <div className="story-strip-text">
                <b>{activeStory.icon} {activeStory.name}</b>
                <span>
                  {activeStory.done
                    ? '🎉 Đã hoàn thành toàn bộ nhật ký của ông!'
                    : activeStory.ready
                      ? `✨ Đã đủ điều kiện nhận thưởng (${activeStory.rewardText})!`
                      : activeStory.tasks.map(t => `${t.done ? '✓' : '•'} ${t.label} (${Math.min(t.cur, t.target)}/${t.target})`).join(' · ')}
                </span>
              </div>
              {activeStory.ready && !activeStory.done
                ? <button className="small" onClick={() => act({ type: 'claimStory', id: activeStory.id }, `Hoàn thành ${activeStory.name}! ${activeStory.rewardText}`)}>🎁 Nhận thưởng</button>
                : <button className="ghost small" onClick={() => setTab('village')}>📖 Nhật ký & Làng</button>}
            </div>}

            <div className="farm-stage">
              <Farm2D
                farm={farm} plots={state.plots} structures={state.structures} structureGroups={state.structureGroups}
                buildings={state.buildings} animals={state.animals} farmers={state.farmers} pet={state.pet}
                upgrades={state.upgrades} soilHealth={state.soilHealth}
                now={now} selectedId={selectedCell} selectedCells={bulkCells} onCell={cellClick}
                ownerName={user.username} buildTool={mode === 'build' ? buildTool : null} moveFrom={moveFrom}
              />
              <div className="stage-badge">
                🛰️ {farm.areaM2.toLocaleString('vi-VN')} m² · mở {farm.unlocked}/{farm.cells.length} ô
                {readyIds.length > 0 && <> · ✨ {readyIds.length} ô chín</>}
                {growPct !== 0 && <> · ⚡ Cây {growPct > 0 ? `+${growPct}%` : `${growPct}%`}</>}
              </div>
              {showGuide && !visit && <div className="guide-card">
                <b>🌱 Bắt đầu mảnh vườn của ông</b>
                <span>1. Vào <b>🏗️ Xây dựng</b> để đặt vài ô <b>Khu ruộng</b>, <b>Đường mòn</b> và <b>Sân rào gà vịt mở (4×4m)</b>.</span>
                <span>2. Chạm trực tiếp vào chuồng mở để mua, cho ăn và nhìn đàn thú đi lại ngay trong rào!</span>
                <span>3. Mở tab <b>📖 Làng & Nhiệm vụ</b> để đọc thư của ông, giao đơn hàng và thuê thêm nông dân.</span>
                <button className="small" onClick={() => { setShowGuide(false); try { localStorage.setItem('rwf-guide-done', '1'); } catch {} }}>Bắt đầu ngay</button>
              </div>}
              <div className="stage-hint">Kéo di chuyển · lăn chuột phóng to/nhỏ · chạm chuồng mở để nuôi thú · chạm ô đất để gieo/thu/xây</div>
            </div>

            <div className="toolbar card">
              <div className="mode-tabs">
                <button className={mode === 'farm' ? 'on' : ''} onClick={() => { setMode('farm'); setMoveFrom(null); }}>🌱 Trồng trọt & Chăn nuôi</button>
                <button className={mode === 'build' ? 'on' : ''} onClick={() => setMode('build')}>🏗️ Xây dựng & Chuồng mở</button>
              </div>

              {mode === 'build' && <>
                <div className="town-stats">
                  <span>👥 <b>{stats.residents}</b> cư dân</span>
                  <span>🏠 <b>{stats.buildings}</b> công trình</span>
                  <span>🐾 <b>{stats.animals}</b> vật nuôi</span>
                  <span>✨ Thu hút <b>{stats.appeal}</b></span>
                  <span>😊 Hạnh phúc <b>{stats.happiness}%</b></span>
                  <span>📐 Đất mở <b>{farm.unlocked}/{farm.cells.length}</b></span>
                  {mods.builderDiscount > 0 && <span>🛠️ Giảm giá xây <b>-{Math.round(mods.builderDiscount * 100)}%</b></span>}
                </div>

                {/* Bộ lọc danh mục công trình cho gọn gàng */}
                <div className="cat-pills">
                  {STRUCTURE_CATEGORIES.map(c => (
                    <button key={c.id} className={buildCat === c.id ? 'on' : 'ghost'} onClick={() => setBuildCat(c.id)}>
                      {c.icon} {c.name}
                    </button>
                  ))}
                  <button className={bulkSelect ? 'on' : 'ghost'} onClick={() => { setBulkSelect(v => !v); setBulkCells([]); }}>
                    {bulkSelect ? `✓ Chọn nhiều (${bulkCells.length})` : '☑️ Chọn nhiều ô'}
                  </button>
                </div>

                {bulkSelect && <div className="row" style={{ marginBottom: 10 }}>
                  <span className="note">Chạm các ô trên sân để chọn ({bulkCells.length} ô).</span>
                  <button disabled={!bulkCells.length || !STRUCTURES[buildTool]} onClick={async () => {
                    const ok = await act({ type: 'placeStructures', structure: buildTool, cellIds: bulkCells }, `Đã xây ${STRUCTURES[buildTool]?.name} trên vùng chọn!`);
                    if (ok) setBulkCells([]);
                  }}>🏗️ Xây {STRUCTURES[buildTool]?.name || 'công trình'}</button>
                  <button className="warn" disabled={!bulkCells.length} onClick={async () => {
                    const ok = await act({ type: 'removeStructures', cellIds: bulkCells }, 'Đã phá dỡ vùng chọn và hoàn vật liệu.');
                    if (ok) setBulkCells([]);
                  }}>🧨 Phá dỡ chọn</button>
                  <button className="ghost" onClick={() => setBulkCells([])}>Bỏ chọn</button>
                </div>}

                <div className="seed-row build-row">
                  {filteredStructures.map(([k, v]) => {
                    const locked = state.profile.level < v.level;
                    const cost = effectiveBuildCost(state, k);
                    const afford = state.profile.coins >= cost;
                    return (
                      <button key={k} className={`seed build ${buildTool === k ? 'on' : ''} ${locked || !afford ? 'dim' : ''}`}
                        title={v.desc} onClick={() => { setBuildTool(k); setMoveFrom(null); }}>
                        <span className="seed-icon">{v.icon}</span>
                        <b>{v.name}</b>
                        <small>{v.w * 2}×{v.h * 2}m · {cost} xu{v.capacity ? ` · ${v.capacity} con` : v.residents ? ` · +${v.residents} dân` : ''}{locked ? ` · 🔒Lv${v.level}` : ''}</small>
                      </button>
                    );
                  })}
                  <button className={`seed build ${buildTool === 'move' ? 'on' : ''}`} onClick={() => { setBuildTool('move'); setMoveFrom(null); }}>
                    <span className="seed-icon">🚚</span><b>Di chuyển</b><small>chạm nhà → chạm ô mới</small>
                  </button>
                  <button className={`seed build demolish ${buildTool === 'demolish' ? 'on' : ''}`} onClick={() => { setBuildTool('demolish'); setMoveFrom(null); }}>
                    <span className="seed-icon">🧨</span><b>Phá dỡ</b><small>hoàn {Math.round(mods.refundRate * 100)}% xu</small>
                  </button>
                </div>

                {STRUCTURES[buildTool] && <p className="note" style={{ marginTop: 6 }}>
                  {STRUCTURES[buildTool].icon} <b>{STRUCTURES[buildTool].name}</b> ({STRUCTURES[buildTool].w}×{STRUCTURES[buildTool].h} ô = {STRUCTURES[buildTool].w * 2}m×{STRUCTURES[buildTool].h * 2}m{STRUCTURES[buildTool].openAir ? ' · Chuồng mở không mái' : ''}): {STRUCTURES[buildTool].desc}
                </p>}

                <div className="row" style={{ marginTop: 10 }}>
                  <button className="warn" disabled={farm.unlocked >= farm.cells.length} onClick={() => act({ type: 'unlock' }, 'Đã khai hoang thêm 16 ô đất mới!')}>
                    🌱 Khai hoang +16 ô ({unlockCost} xu)
                  </button>
                  <button className="ghost" onClick={() => { if (confirm('Đổi vị trí mảnh vườn mới? Cây và công trình hiện tại sẽ xóa.')) act({ type: 'clearFarm' }, 'Hãy chọn vị trí vườn mới trên bản đồ.'); }}>🛰️ Đổi vị trí vườn</button>
                </div>
              </>}

              {mode === 'farm' && <>
                <div className="seed-row">
                  {Object.entries(CROPS).map(([k, v]) => {
                    const locked = state.profile.level < (v.level || 1);
                    return (
                      <button key={k} className={`seed ${crop === k && tool === 'plant' ? 'on' : ''} ${locked ? 'dim' : ''}`}
                        onClick={() => { setCrop(k); setTool('plant'); }}>
                        <span className="seed-icon">{v.icon}</span>{v.name}
                        <small>{locked ? `🔒 Cấp ${v.level}` : `${v.seedCost}→${v.sell} xu · ${fmtTime(v.growSec / mods.growthSpeed)}`}</small>
                      </button>
                    );
                  })}
                  <button className={`seed ${tool === 'water' ? 'on' : ''}`} onClick={() => setTool('water')}><span className="seed-icon">💧</span>Tưới nước<small>+20% nhanh</small></button>
                  <button className={`seed ${tool === 'fertilize' ? 'on' : ''}`} onClick={() => setTool('fertilize')}><span className="seed-icon">♻️</span>Bón phân<small>có {state.inventory.phan_huu_co || 0} · x2</small></button>
                </div>

                <div className="row" style={{ marginBottom: 10 }}>
                  <button disabled={!readyIds.length} onClick={() => act({ type: 'harvest', cellIds: readyIds }, `Thu hoạch ${readyIds.length} ô chín vào kho!`)}>✨ Thu hoạch hết ({readyIds.length})</button>
                  <button className="ghost" disabled={!emptyIds.length} onClick={() => act({ type: 'plant', crop, cellIds: emptyIds.slice(0, 100) }, `Đã gieo ${CROPS[crop].name} vào ô trống!`)}>🌱 Gieo nhanh ({emptyIds.length})</button>
                  <button className="ghost" onClick={() => act({ type: 'craftFeed' }, 'Đã chế thức ăn vật nuôi vào kho!')}>🌾 Chế thức ăn (1 rau + 1 lúa/ngô)</button>
                  <button className="warn" disabled={farm.unlocked >= farm.cells.length} onClick={() => act({ type: 'unlock' }, 'Đã khai hoang thêm 16 ô đất mới!')}>
                    +16 ô đất ({unlockCost} xu)
                  </button>
                </div>

                {/* Bảng NPC cân bằng */}
                <div className="subpanel">
                  <div className="row spread" style={{ borderBottom: 0, padding: '0 0 6px' }}>
                    <b>👨‍🌾 Đội nông dân tự vận hành ({state.farmers?.length || 1} người)</b>
                    <button className={state.npc?.enabled ? 'small' : 'ghost small'} onClick={() => act({ type: 'setNpc', enabled: !state.npc?.enabled, crop: state.npc?.crop || 'auto', mode: state.npc?.mode || 'balanced' }, state.npc?.enabled ? 'Đội nông dân tạm nghỉ.' : 'Đội nông dân đã bắt đầu làm việc!')}>
                      {state.npc?.enabled ? '✓ Đang làm việc' : 'Bật tự động'}
                    </button>
                  </div>
                  <div className="row" style={{ marginBottom: 6 }}>
                    {[
                      ['balanced', '⚖️ Cân bằng (chừa kho + bán)'],
                      ['stock', '🎒 Tích kho 100%'],
                      ['sell', '🪙 Bán hết lấy xu'],
                    ].map(([mKey, label]) => (
                      <button key={mKey} className={(state.npc?.mode || 'balanced') === mKey ? 'small' : 'ghost small'}
                        onClick={() => act({ type: 'setNpc', enabled: true, crop: state.npc?.crop || 'auto', mode: mKey }, `Đã đổi chế độ NPC: ${label}`)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="note" style={{ margin: '4px 0' }}>
                    🍚 Lương thực/ngày: cần <b>{foodNeed(state).total}</b> (kho có <b>{foodStock(state)}</b>){state.foodShortage ? ` · ⚠️ thiếu ${state.foodShortage}` : ' · ổn định'}
                    {' · '}💰 Lương thuê/ngày: <b>{salaryNeed(state)} xu</b>{state.salaryShortage ? ` · ⚠️ thiếu ${state.salaryShortage} xu` : ''}
                    {sellPct > 0 ? ` · 📈 Giá bán +${sellPct}%` : ''}
                  </p>
                  {state.npc?.log && <p className="note" style={{ margin: '2px 0 0' }}>🕐 {state.npc.log}</p>}
                </div>
              </>}

              {/* Thẻ quản lý Chuồng Mở khi bấm trực tiếp vào chuồng trên sân */}
              {selPenHome && (() => {
                const cap = getHomeCapacityInfo(state, selPenHome);
                const homeDef = STRUCTURES[selPenHome];
                const speciesList = Object.entries(ANIMALS).filter(([, a]) => a.home === selPenHome);
                return (
                  <div id="animal-panel" className="subpanel highlight-pen">
                    <div className="row spread" style={{ borderBottom: 0, padding: '0 0 6px' }}>
                      <b>{homeDef.icon} {homeDef.name} (Chuồng mở {homeDef.w * 2}×{homeDef.h * 2}m) · {cap.used}/{cap.capacity} con</b>
                      <span className="note">🌾 Thức ăn trong kho: <b>{state.inventory.thuc_an || 0}</b></span>
                    </div>
                    <div className="grid">
                      {speciesList.map(([k, a]) => {
                        const count = state.animals?.[k] || 0;
                        const readyAt = state.animalReadyAt?.[k] || 0;
                        const fedLeft = (state.fedUntil?.[k] || 0) - now;
                        const fed = fedLeft > 0;
                        const ready = count > 0 && fed && now >= readyAt;
                        const feedCost = Math.max(1, Math.ceil(count / 2));
                        return (
                          <div key={k} className="stat">
                            <div>{a.icon} <b>{a.name}</b> · {count} con</div>
                            <span className="note">
                              {state.profile.level < a.level
                                ? `🔒 Mở khóa cấp ${a.level}`
                                : count === 0
                                  ? `Ra ${a.productName.toLowerCase()} mỗi ${fmtTime(a.cycleSec / mods.animalSpeed)}`
                                  : !fed
                                    ? `🥣 Đang đói · cần ${feedCost} thức ăn`
                                    : ready
                                      ? `✨ Sẵn sàng thu ${a.productName.toLowerCase()}!`
                                      : `😋 No (${fmtTime(fedLeft)}) · còn ${fmtTime(readyAt - now)}`}
                            </span>
                            <div className="row">
                              <button className="small" disabled={state.profile.level < a.level || cap.free < 1} onClick={() => act({ type: 'buyAnimal', animal: k }, `Đã thả thêm 1 ${a.name.toLowerCase()} vào ${homeDef.name.toLowerCase()}!`)}>+ Mua ({a.cost} xu)</button>
                              <button className="ghost small" disabled={!count} onClick={() => act({ type: 'feedAnimal', animal: k }, `Đã cho đàn ${a.name.toLowerCase()} ăn no 1 giờ!`)}>🥣 Cho ăn ({feedCost})</button>
                              <button className={ready ? 'small' : 'ghost small'} disabled={!ready} onClick={() => act({ type: 'collectAnimal', animal: k }, `Đã thu ${a.productName.toLowerCase()} vào kho!`)}>🧺 Thu</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {mode === 'farm' && selPlot && <p className="note" style={{ marginTop: 8 }}>
                {CROPS[selPlot.crop].icon} Ô đang chọn: <b>{CROPS[selPlot.crop].name}</b> — lớn {Math.round(progress(selPlot, now, mods.growthSpeed) * 100)}%
                {selPlot.watered ? ' · 💧 đã tưới' : ''}{selPlot.boostUntil > now ? ' · ♻️ đang bón phân x2' : ''}
              </p>}
            </div>
          </>}
        </>}

        {/* TAB MỚI: LÀNG, CỐT TRUYỆN 4 CHƯƠNG, ĐƠN HÀNG, ĐỘI NÔNG DÂN, NÂNG CẤP & THÚ CƯNG */}
        {tab === 'village' && <>
          <div className="card">
            <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
              <h2>📖 Nhật ký của Ông — Cốt truyện 4 chương</h2>
              <div className="row">
                <button className={canDaily ? '' : 'ghost'} disabled={!canDaily} onClick={() => act({ type: 'dailyReward' }, 'Đã nhận quà điểm danh hôm nay (xu + phân + thức ăn)!')}>
                  {canDaily ? `🎁 Điểm danh (chuỗi ${state.streak || 0})` : '✓ Đã điểm danh hôm nay'}
                </button>
                <button className="ghost" onClick={() => act({ type: 'luckySpin' }, d => `🎡 Vòng quay may mắn: bạn nhận được ${d.prize} xu!`)}>🎡 Quay may mắn (20 xu)</button>
              </div>
            </div>
            <div className="story-grid">
              {stories.map(ch => (
                <div key={ch.id} className={`story-card ${ch.done ? 'done' : ch.unlocked ? 'open' : 'locked'}`}>
                  <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
                    <b>{ch.icon} {ch.name}</b>
                    <span className="badge">{ch.done ? '✓ Hoàn thành' : ch.ready && ch.unlocked ? '✨ Sẵn sàng' : ch.unlocked ? 'Đang làm' : '🔒 Khóa'}</span>
                  </div>
                  <p className="story-letter">{ch.letter}</p>
                  <ul className="story-tasks">
                    {ch.tasks.map((t, i) => (
                      <li key={i} className={t.done ? 'done' : ''}>{t.done ? '✅' : '⬜'} {t.label}: <b>{Math.min(t.cur, t.target)}/{t.target}</b></li>
                    ))}
                  </ul>
                  <div className="row spread" style={{ borderBottom: 0, padding: '6px 0 0' }}>
                    <span className="note">Thưởng: {ch.rewardText}</span>
                    {ch.unlocked && !ch.done && (
                      <button className="small" disabled={!ch.ready} onClick={() => act({ type: 'claimStory', id: ch.id }, `Chúc mừng hoàn thành ${ch.name}!`)}>
                        🎁 Nhận thưởng
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
              <h2>📦 Đơn hàng thương lái (Thưởng xu & XP cao)</h2>
              <button className="ghost small" onClick={() => act({ type: 'refreshOrders' }, 'Đã đổi 3 đơn hàng mới phù hợp cấp độ!')}>↻ Đổi đơn mới</button>
            </div>
            <div className="grid" style={{ marginTop: 10 }}>
              {(state.orders || []).map(o => {
                const it = ITEMS[o.item];
                const have = state.inventory[o.item] || 0;
                const enough = have >= o.qty;
                return (
                  <div key={o.id} className="stat">
                    <div>{it?.icon || '📦'} <b>{it?.name || o.item}</b> × {o.qty}</div>
                    <span className="note">Trong kho: <b>{have}</b> · Thưởng <b>{o.reward} xu</b> + {o.xp} XP</span>
                    <button className={enough ? 'small' : 'ghost small'} disabled={!enough} onClick={() => act({ type: 'fulfillOrder', orderId: o.id }, `Đã giao đơn ${it?.name}, nhận ${o.reward} xu!`)}>
                      {enough ? '🚚 Giao đơn ngay' : `Thiếu ${o.qty - have} món`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
              <h2>👨‍🌾 Đội nông dân & Phân vai ({state.farmers.length}/{Math.max(3, stats.housingResidents + 2)} chỗ ở)</h2>
              <button className="small" onClick={() => act({ type: 'hireFarmer', role: 'trong_trot' }, 'Đã đón thêm một nông dân mới về làng!')}>
                + Mời nông dân ({45 + (state.farmers.length - 1) * 25} xu)
              </button>
            </div>
            <p className="note">Mỗi vai trò mang lợi ích thật: Trồng trọt tăng số ô chăm, Chăn nuôi tự cho thú ăn & tăng sản lượng, Bán hàng tăng giá bán, Xây dựng giảm giá xây & hoàn 45% khi phá dỡ.</p>
            <div className="grid" style={{ marginTop: 8 }}>
              {state.farmers.map((f, idx) => (
                <div key={idx} className="stat">
                  <div><b>{FARMER_ROLES[f.role]?.icon} {f.name}</b> {f.founder ? <span className="badge">Chủ trại</span> : ''}</div>
                  <span className="note">Tuổi {f.age} · Tay nghề Lv{f.skill} · {f.founder ? 'Miễn lương' : `Lương ${8 + f.skill * 2} xu/ngày`}</span>
                  <select value={f.role} onChange={e => act({ type: 'setFarmerRole', index: idx, role: e.target.value }, `Đã chuyển ${f.name} sang ${FARMER_ROLES[e.target.value].name}.`)}>
                    {Object.entries(FARMER_ROLES).map(([rk, rv]) => <option key={rk} value={rk}>{rv.icon} {rv.name} — {rv.desc}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>🌿 Sức khỏe đất, Nâng cấp & Thú cưng</h2>
            <div className="soil-box">
              <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
                <b>🌿 Sức khỏe đất: {Math.round(state.soilHealth ?? 85)}%</b>
                <div className="row">
                  <button className={state.farmStyle === 'ben_vung' ? 'small' : 'ghost small'} onClick={() => act({ type: 'setFarmStyle', style: 'ben_vung' }, 'Chế độ Bền vững: đất khỏe ≥80% tăng +10% tốc độ & +12% giá bán!')}>🌱 Canh tác bền vững</button>
                  <button className={state.farmStyle === 'tang_toc' ? 'warn small' : 'ghost small'} onClick={() => act({ type: 'setFarmStyle', style: 'tang_toc' }, 'Chế độ Tăng tốc: +22% giá bán nhưng đất hao mòn nhanh hơn.')}>⚡ Canh tác tăng tốc</button>
                </div>
              </div>
              <div className="soil-bar"><i style={{ width: `${Math.round(state.soilHealth ?? 85)}%`, background: state.soilHealth >= 75 ? '#4ea854' : state.soilHealth >= 40 ? '#f0ad4e' : '#d9534f' }} /></div>
              <p className="note">Trồng thêm Cây ăn quả, bón phân hữu cơ hoặc mua Tưới tự động để đất luôn trên 80% và nhận thưởng năng suất.</p>
            </div>

            <h3>🛠️ Nâng cấp nông trại</h3>
            <div className="grid">
              {Object.entries(UPGRADES).map(([k, u]) => {
                const owned = !!state.upgrades?.[k];
                return (
                  <div key={k} className="stat">
                    <div>{u.icon} <b>{u.name}</b></div>
                    <span className="note">{u.desc}</span>
                    <button className={owned ? 'ghost small' : 'small'} disabled={owned} onClick={() => act({ type: 'buyUpgrade', upgrade: k }, `Đã mở khóa ${u.name}!`)}>
                      {owned ? '✓ Đã sở hữu' : `Mua · ${u.cost} xu`}
                    </button>
                  </div>
                );
              })}
            </div>

            <h3>🐾 Thú cưng đồng hành (đi dạo trên sân pixel)</h3>
            <div className="grid">
              {Object.entries(PETS).map(([k, p]) => {
                const active = state.pet === k;
                return (
                  <div key={k} className="stat">
                    <div>{p.icon} <b>{p.name}</b></div>
                    <span className="note">{p.desc}</span>
                    <button className={active ? 'ghost small' : 'small'} disabled={active} onClick={() => act({ type: 'buyPet', pet: k }, `${p.icon} ${p.name} đã chạy lon ton ra sân nông trại!`)}>
                      {active ? '✓ Đang nuôi' : `Đón về · ${p.cost} xu`}
                    </button>
                  </div>
                );
              })}
            </div>

            <h3>🏆 Thành tựu & Lộ trình mở khóa</h3>
            <div className="grid">
              {ACHIEVEMENTS.map(a => {
                const cur = achievementValue(state, a.id);
                const claimed = state.claimed.includes(a.id);
                const ready = cur >= a.target;
                return (
                  <div key={a.id} className="stat">
                    <div>{a.icon} <b>{a.name}</b></div>
                    <span className="note">Tiến độ: {Math.min(cur, a.target)}/{a.target} · Thưởng {a.reward} xu</span>
                    <button className={claimed || !ready ? 'ghost small' : 'small'} disabled={claimed || !ready} onClick={() => act({ type: 'claimAchievement', id: a.id }, `Nhận thưởng thành tựu +${a.reward} xu!`)}>
                      {claimed ? '✓ Đã nhận' : ready ? '🎁 Nhận thưởng' : 'Chưa đạt'}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              {LEVEL_UNLOCKS.map(u => (
                <span key={u.level} className="unlock-pill" style={{ opacity: state.profile.level >= u.level ? 1 : 0.5 }}>
                  {state.profile.level >= u.level ? '✓' : '🔒'} <b>Lv{u.level}</b> {u.icon} {u.name}
                </span>
              ))}
            </div>
          </div>
        </>}

        {tab === 'inventory' && <div className="card">
          <div className="row spread" style={{ borderBottom: 0, padding: 0 }}>
            <h2>🎒 Kho nông sản {sellPct > 0 ? `(Giá bán +${sellPct}%)` : ''}</h2>
            {(() => {
              const total = Object.entries(ITEMS).reduce((s, [k, it]) => k === 'thuc_an' ? s : s + Math.round((state.inventory[k] || 0) * it.sell * mods.sellMultiplier), 0);
              return total > 0 && (
                <button onClick={() => { if (confirm(`Bán nhanh nông sản trong kho (giữ lại thức ăn thú) lấy ${total.toLocaleString('vi-VN')} xu?`)) act({ type: 'sellAll' }, `Đã bán nông sản thu về ${total.toLocaleString('vi-VN')} xu!`); }}>
                  ⚡ Bán nhanh nông sản · {total.toLocaleString('vi-VN')} xu
                </button>
              );
            })()}
          </div>
          <div className="grid" style={{ marginTop: 10 }}>
            {Object.entries(state.inventory).filter(([, v]) => v > 0 || true).map(([k, v]) => {
              if (!v && !['rau', 'lua', 'ngo', 'thuc_an', 'phan_huu_co', 'trung'].includes(k)) return null;
              const it = ITEMS[k];
              const unitSell = it ? Math.round(it.sell * mods.sellMultiplier) : 0;
              return (
                <div key={k} className="stat">
                  <div>{it?.icon || '♻️'} {it?.name || 'Phân hữu cơ'}</div>
                  <b>{v}</b>
                  {it && v > 0 && <div className="row">
                    <button className="small" onClick={() => act({ type: 'sell', item: k, qty: 1 }, `Đã bán 1 ${it.name.toLowerCase()} (+${unitSell} xu).`)}>Bán 1</button>
                    {v >= 10 && <button className="small" onClick={() => act({ type: 'sell', item: k, qty: 10 }, `Đã bán 10 ${it.name.toLowerCase()}.`)}>Bán 10</button>}
                    <button className="small" onClick={() => act({ type: 'sell', item: k, qty: 'all' }, `Đã bán hết ${v} ${it.name.toLowerCase()} (+${v * unitSell} xu).`)}>Hết · {v * unitSell} xu</button>
                    <button className="ghost small" onClick={() => act({ type: 'listMarket', item: k, qty: 1, price: it.sell }, 'Đã đăng bán lên chợ nông sản!')}>Đăng chợ</button>
                  </div>}
                </div>
              );
            })}
          </div>

          <h2>🐾 Chăn nuôi (Chuồng mở không mái)</h2>
          <div className="row" style={{ marginBottom: 8 }}>
            <button className="ghost" onClick={() => act({ type: 'craftFeed' }, 'Đã chế thức ăn vật nuôi!')}>🌾 Chế thức ăn (1 rau + 1 lúa = 3, hoặc 1 rau + 1 ngô = 4) · Kho có {state.inventory.thuc_an || 0}</button>
          </div>
          <div className="grid">
            {Object.entries(ANIMALS).map(([k, a]) => {
              const count = state.animals?.[k] || 0;
              const readyAt = state.animalReadyAt?.[k] || 0;
              const fedLeft = (state.fedUntil?.[k] || 0) - now;
              const fed = fedLeft > 0;
              const ready = count > 0 && fed && now >= readyAt;
              const cap = getHomeCapacityInfo(state, a.home);
              const feedCost = Math.max(1, Math.ceil(count / 2));
              return (
                <div key={k} className="stat">
                  <div>{a.icon} <b>{a.name}</b> · {count} con</div>
                  <span className="note">
                    {STRUCTURES[a.home]?.name}: {cap.used}/{cap.capacity} chỗ ·{' '}
                    {state.profile.level < a.level ? `🔒 Cấp ${a.level}` : count === 0 ? `${a.cost} xu` : !fed ? `🥣 Đói (cần ${feedCost})` : ready ? '✨ Sẵn sàng thu' : `còn ${fmtTime(readyAt - now)}`}
                  </span>
                  <div className="row">
                    <button className="small" disabled={state.profile.level < a.level || cap.free < 1} onClick={() => act({ type: 'buyAnimal', animal: k }, `Đã mua thêm 1 ${a.name.toLowerCase()}!`)}>Mua · {a.cost} xu</button>
                    <button className="ghost small" disabled={!count} onClick={() => act({ type: 'feedAnimal', animal: k }, `Đã cho đàn ${a.name.toLowerCase()} ăn!`)}>🥣 Cho ăn</button>
                    <button className={ready ? 'small' : 'ghost small'} disabled={!ready} onClick={() => act({ type: 'collectAnimal', animal: k }, `Đã thu ${a.productName.toLowerCase()}!`)}>🧺 Thu</button>
                  </div>
                </div>
              );
            })}
          </div>

          <h2>🏭 Xưởng chế biến nông sản</h2>
          <p className="note">Bạn có thể đặt xưởng ngay trên nông trại (tab Xây dựng) hoặc mở khóa nhanh tại đây.</p>
          <div className="row">
            {[['may_xay', '⚙️ Cối xay gió (Lv2)', 140], ['bep', '🍳 Bếp nông trại (Lv3)', 240], ['xuong_rang', '☕ Xưởng rang (Lv5)', 380]].map(([bk, label]) => (
              <button key={bk} disabled={state.buildings[bk]} onClick={() => act({ type: 'build', building: bk }, `Đã mở ${STRUCTURES[bk].name}!`)}>
                {label} · {effectiveBuildCost(state, bk)} xu {state.buildings[bk] ? '✓' : ''}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            {Object.entries(PRODUCTS).map(([k, v]) => (
              <button key={k} className="ghost" onClick={() => act({ type: 'process', product: k }, `Đã chế biến 1 ${v.name}!`)}>
                {v.icon} Làm {v.name} ({v.need} {ITEMS[v.from].name} → {Math.round(v.sell * mods.sellMultiplier)} xu)
              </button>
            ))}
          </div>
        </div>}

        {tab === 'world' && <div className="card">
          <h2>🗺️ Bản đồ tổng — Mọi nông trại trên vườn thật</h2>
          <p className="note">Mỗi ghim là một mảnh vườn thật ngoài đời. Bấm ghim để ghé thăm sân pixel và tưới giúp hàng xóm (nhận +15 xu & +5 XP mỗi giờ). Hiện có <b>{players.length}</b> nông trại.</p>
          <div className="row">
            <button className="ghost" onClick={() => { if (farm) { setWorldCenter(farm.center); setWorldZoom(14); } }}>🏡 Về vườn của mình</button>
            <button className="ghost" onClick={() => { setWorldCenter({ lat: 15.9, lng: 107.8 }); setWorldZoom(6); }}>🇻🇳 Xem cả Việt Nam</button>
            <button className="ghost" onClick={loadSocial}>↻ Làm mới</button>
          </div>
          <SatelliteMap center={worldCenter} setCenter={setWorldCenter} zoom={worldZoom} setZoom={setWorldZoom}
            players={players} selectedPlayerId={selectedPlayer?.userId} onPlayer={openVisit} heightClass="world-map" />
          {selectedPlayer && <div className="player-card">
            <div>
              <b>{selectedPlayer.mine ? '🏡' : '👨‍🌾'} {selectedPlayer.username}</b> · Cấp {selectedPlayer.level}
              {farm && !selectedPlayer.mine ? ` · cách ${distKm(farm.center, selectedPlayer.center)} km` : ''}
              <div className="note">Vườn {Number(selectedPlayer.areaM2 || 0).toLocaleString('vi-VN')} m² · 🌱 {selectedPlayer.planted} ô cây · 🏗️ {selectedPlayer.structures || 0} công trình · 🐾 {selectedPlayer.totalAnimals || 0} vật nuôi</div>
            </div>
            <div className="row">
              <button onClick={() => openVisit(selectedPlayer)}>🏡 Thăm vườn pixel</button>
              {!selectedPlayer.mine && <button className="ghost" onClick={() => act({ type: 'helpNeighbor', targetId: selectedPlayer.userId }, `Đã tưới giúp ${selectedPlayer.username} (+15 xu, +5 XP)!`)}>💧 Tưới giúp</button>}
            </div>
          </div>}
          <div className="player-list">
            {players.map(p => (
              <button key={p.userId} className={`player-row ${selectedPlayer?.userId === p.userId ? 'on' : ''}`}
                onClick={() => { setWorldCenter(p.center); setWorldZoom(z => Math.max(z, 15)); openVisit(p); }}>
                <span>{p.mine ? '🏡' : '👨‍🌾'} <b>{p.username}</b>{p.mine ? ' (Bạn)' : ''} · Lv{p.level}</span>
                <span className="note">{Number(p.areaM2 || 0).toLocaleString('vi-VN')} m² · 🌱 {p.planted} ô · 🐾 {p.totalAnimals || 0}{farm && !p.mine ? ` · ${distKm(farm.center, p.center)} km` : ''}</span>
              </button>
            ))}
            {!players.length && <p className="note">Chưa có nông trại nào trên bản đồ. Hãy đặt mảnh vườn đầu tiên nhé!</p>}
          </div>
        </div>}

        {tab === 'social' && <div className="card">
          <h2>🏡 Hàng xóm trong bán kính 20km</h2>
          {social.neighbors.length === 0 && <p className="note">Chưa có hàng xóm gần vườn của bạn. Mời bạn bè cùng đặt vườn thật hoặc xem ở Bản đồ tổng nhé.</p>}
          {social.neighbors.map(n => (
            <div key={n.userId} className="row spread">
              <span>👨‍🌾 <b>{n.username}</b> · Cấp {n.level}{n.distanceKm != null ? ` · cách ${n.distanceKm} km` : ''} · {Object.keys(n.plots).length} ô đang trồng</span>
              <span className="row">
                <button className="ghost small" onClick={() => { setTab('world'); openVisit(players.find(p => p.userId === n.userId) || n); }}>Thăm vườn</button>
                <button className="small" onClick={() => act({ type: 'helpNeighbor', targetId: n.userId }, `Đã tưới giúp vườn ${n.username} (+15 xu, +5 XP)!`)}>💧 Tưới giúp</button>
              </span>
            </div>
          ))}
          <h2>🛒 Chợ nông sản cộng đồng</h2>
          {social.market.length === 0 && <p className="note">Chợ đang trống. Bạn có thể đăng bán nông sản từ tab Kho.</p>}
          {social.market.map(m => (
            <div key={m.id} className="row spread">
              <span>{ITEMS[m.item_id]?.icon} <b>{ITEMS[m.item_id]?.name}</b> × {m.quantity} · {m.price} xu/món · của {m.seller_name}</span>
              <button className="small" onClick={() => act({ type: 'buyMarket', listingId: m.id }, 'Đã mua hàng từ chợ vào kho!').then(loadSocial)}>
                {m.seller_id === user.id ? 'Thu hồi' : `Mua (${Number(m.price) * Number(m.quantity)} xu)`}
              </button>
            </div>
          ))}
        </div>}

        <p className="note center">
          {usingTurso ? 'Đồng bộ Turso.' : 'Chế độ chạy thử cục bộ.'} Nhịp ngày game 6 phút tính theo giờ máy chủ · Không pay-to-win.
        </p>
      </main>

      {visit && <div className="visit-overlay" onClick={() => setVisit(null)}>
        <div className="visit-panel" onClick={e => e.stopPropagation()}>
          <div className="row spread">
            <h2>🏡 Nông trại của {visit.username} · Cấp {visit.level}</h2>
            <button className="ghost" onClick={() => setVisit(null)}>✕ Đóng</button>
          </div>
          <p className="note">Vườn thật {Number(visit.farm.areaM2 || 0).toLocaleString('vi-VN')} m² · kéo để tham quan, lăn chuột để phóng to.</p>
          <Farm2D
            farm={visit.farm} plots={visit.plots} structures={visit.structures} structureGroups={visit.structureGroups}
            buildings={visit.buildings} animals={visit.animals} farmers={visit.farmers} pet={visit.pet} upgrades={visit.upgrades}
            now={now} readOnly ownerName={visit.username}
          />
          {visit.userId !== user.id && <div className="row" style={{ marginTop: 10 }}>
            <button onClick={() => act({ type: 'helpNeighbor', targetId: visit.userId }, `Đã tưới giúp vườn ${visit.username} (+15 xu, +5 XP)!`)}>💧 Ghé tưới giúp (+15 xu)</button>
          </div>}
        </div>
      </div>}

      <nav className="bottom-nav">
        {[
          ['farm', '🏡', 'Nông trại'],
          ['village', '📖', `Làng & Quest${questBadge ? ` (${questBadge})` : ''}`],
          ['inventory', '🎒', 'Kho & Nuôi'],
          ['world', '🗺️', `Bản đồ${players.length ? ` (${players.length})` : ''}`],
          ['social', '🛒', 'Chợ'],
        ].map(([k, icon, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{icon}</span>{label}</button>
        ))}
      </nav>
    </div>
  );
}
