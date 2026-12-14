import { NextResponse } from 'next/server';
import { readSession, getUserById, loadState, saveState, nowSec, usingTurso } from '../../../lib/db';
import { defaultState, ensureState, weatherFactor } from '../../../lib/game';

// Thời tiết thật tại vườn (Open-Meteo), máy chủ lấy và lưu, 10 phút làm mới một lần.
async function refreshWeather(state) {
  const c = state.farm?.center;
  if (!c) return;
  if (state.weather && nowSec() - state.weather.updatedAt < 600) return;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,is_day&timezone=auto`, { signal: ctrl.signal });
    clearTimeout(t);
    const d = await r.json();
    if (d.current) {
      const w = {
        temp: d.current.temperature_2m, humidity: d.current.relative_humidity_2m,
        precip: d.current.precipitation, code: d.current.weather_code, isDay: d.current.is_day,
        utcOffset: d.utc_offset_seconds ?? 25200, updatedAt: nowSec(),
      };
      w.factor = weatherFactor(w);
      state.weather = w;
    }
  } catch { /* giữ thời tiết cũ */ }
}

export async function GET(req) {
  const userId = readSession(req);
  if (!userId) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  const user = await getUserById(userId);
  if (!user) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  let state = await loadState(userId);
  if (!state) { state = defaultState(); await saveState(userId, state); }
  state = ensureState(state);
  const before = state.weather?.updatedAt || 0;
  await refreshWeather(state);
  if ((state.weather?.updatedAt || 0) !== before) await saveState(userId, state);
  return NextResponse.json({ user, state, usingTurso, serverNow: nowSec() });
}
