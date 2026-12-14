import { NextResponse } from 'next/server';
import { readSession, getUserById, loadState, saveState, nowSec, usingTurso } from '../../../lib/db';
import { defaultState, ensureState, runNpc } from '../../../lib/game';

// Game chạy nhịp riêng (ngày game 6 phút), không lấy giờ/thời tiết thật nữa.
export async function GET(req) {
  const userId = readSession(req);
  if (!userId) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  const user = await getUserById(userId);
  if (!user) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  let state = await loadState(userId);
  if (!state) { state = defaultState(); await saveState(userId, state); }
  // Dữ liệu cũ còn weather/speedFactor thì dọn một lần rồi lưu lại êm,
  // vườn, xu và cây đang trồng giữ nguyên.
  const hadLegacyWeather = 'weather' in state || Object.values(state.plots || {}).some(pl => pl && 'speedFactor' in pl);
  state = ensureState(state);
  const npcChanged = runNpc(state, nowSec());
  if (hadLegacyWeather || npcChanged) await saveState(userId, state);
  return NextResponse.json({ user, state, usingTurso, serverNow: nowSec() });
}
