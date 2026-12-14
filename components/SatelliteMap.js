'use client';
import { useEffect, useRef, useState } from 'react';

const TILE = 256;
export const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z * TILE;
export const latToY = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z * TILE; };
export const xToLon = (x, z) => x / (2 ** z * TILE) * 360 - 180;
export const yToLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (2 ** z * TILE)))) * 180 / Math.PI;

// Bản đồ vệ tinh dùng cho khoanh vườn và bản đồ tổng người chơi.
// players: [{userId, username, level, center, polygon, mine}] — ghim tên tại vườn thật, bấm để chọn.
// drawPoints: các góc vườn đang chấm. onMapClick(lat,lng) khi chạm bản đồ (chế độ khoanh).
export default function SatelliteMap({ center, setCenter, zoom, setZoom, players = [], selectedPlayerId, onPlayer, drawPoints = [], onMapClick, heightClass = '' }) {
  const mapRef = useRef(null);
  const dragRef = useRef(null);
  const [, force] = useState(0);
  useEffect(() => { const onR = () => force(x => x + 1); window.addEventListener('resize', onR); return () => window.removeEventListener('resize', onR); }, []);
  useEffect(() => { force(x => x + 1); }, []);

  const W = mapRef.current?.clientWidth || 900, H = mapRef.current?.clientHeight || 500;
  const cx = lonToX(center.lng, zoom), cy = latToY(center.lat, zoom);
  const toScreen = (lat, lng) => ({ x: lonToX(lng, zoom) - cx + W / 2, y: latToY(lat, zoom) - cy + H / 2 });
  const tiles = [];
  for (let tx = Math.floor((cx - W / 2) / TILE); tx <= Math.floor((cx + W / 2) / TILE); tx++)
    for (let ty = Math.floor((cy - H / 2) / TILE); ty <= Math.floor((cy + H / 2) / TILE); ty++)
      tiles.push({ tx, ty, left: tx * TILE - cx + W / 2, top: ty * TILE - cy + H / 2 });

  function click(e) {
    if (dragRef.current?.moved || !onMapClick) return;
    const rect = mapRef.current.getBoundingClientRect();
    const x = cx + (e.clientX - rect.left - W / 2), y = cy + (e.clientY - rect.top - H / 2);
    onMapClick(yToLat(y, zoom), xToLon(x, zoom));
  }
  const polyPoints = pts => pts.map(p => { const s = toScreen(p.lat, p.lng); return `${s.x},${s.y}`; }).join(' ');

  return (
    <div id="map" className={heightClass} ref={mapRef} onClick={click}
      onPointerDown={e => { dragRef.current = { x: e.clientX, y: e.clientY, center, moved: false }; }}
      onPointerMove={e => {
        const d = dragRef.current; if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) {
          d.moved = true;
          setCenter({ lat: yToLat(latToY(d.center.lat, zoom) - dy, zoom), lng: xToLon(lonToX(d.center.lng, zoom) - dx, zoom) });
        }
      }}
      onPointerUp={() => setTimeout(() => { dragRef.current = null; }, 60)}
      onWheel={e => setZoom(z => Math.max(3, Math.min(19, z + (e.deltaY < 0 ? 1 : -1))))}>
      {tiles.map(t => <img key={`${t.tx}_${t.ty}`} className="tile" alt="" draggable={false}
        src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${t.ty}/${t.tx}`}
        style={{ left: t.left, top: t.top }} />)}
      <svg className="map-overlay" width={W} height={H}>
        {players.filter(p => p.polygon?.length >= 3).map(p => (
          <polygon key={p.userId} points={polyPoints(p.polygon)}
            fill={p.mine ? 'rgba(255,217,77,.35)' : 'rgba(88,179,104,.35)'}
            stroke={p.mine ? '#ffd94d' : '#58b368'} strokeWidth="2" />
        ))}
        {drawPoints.length >= 2 && <polyline points={polyPoints(drawPoints)} fill="rgba(255,217,77,.25)" stroke="#ffd94d" strokeWidth="3" />}
        {drawPoints.length >= 3 && <polygon points={polyPoints(drawPoints)} fill="rgba(255,217,77,.18)" stroke="none" />}
      </svg>
      {drawPoints.map((p, i) => { const s = toScreen(p.lat, p.lng); return <div key={i} className="pin" style={{ left: s.x, top: s.y }} />; })}
      {players.map(p => {
        const s = toScreen(p.center.lat, p.center.lng);
        if (s.x < -80 || s.y < -60 || s.x > W + 80 || s.y > H + 60) return null;
        return (
          <button key={p.userId} type="button"
            className={`player-pin ${p.mine ? 'mine' : ''} ${selectedPlayerId === p.userId ? 'selected' : ''}`}
            style={{ left: s.x, top: s.y }}
            onClick={e => { e.stopPropagation(); onPlayer?.(p); }}
            title={`${p.username} · Cấp ${p.level}`}>
            <span className="player-pin-icon">{p.mine ? '🏡' : '👨‍🌾'}</span>
            <span className="player-pin-name">{p.username}{p.mine ? ' (Sếp)' : ''} · Lv{p.level}</span>
          </button>
        );
      })}
      <div className="map-zoom">
        <button type="button" onClick={e => { e.stopPropagation(); setZoom(z => Math.min(19, z + 1)); }}>＋</button>
        <button type="button" onClick={e => { e.stopPropagation(); setZoom(z => Math.max(3, z - 1)); }}>－</button>
      </div>
      <div className="map-credit">Ảnh vệ tinh Esri World Imagery</div>
    </div>
  );
}
