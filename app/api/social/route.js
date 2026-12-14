import { NextResponse } from 'next/server';
import { readSession, loadState, listNeighbors, listMarket, listPlayers, nowSec } from '../../../lib/db';

export async function GET(req) {
  const userId = readSession(req);
  if (!userId) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  const state = await loadState(userId);
  const center = state?.farm?.center;
  const [neighbors, market, players] = await Promise.all([
    listNeighbors(userId, center?.lat ?? null, center?.lng ?? null, 20),
    listMarket(),
    listPlayers(),
  ]);
  return NextResponse.json({ neighbors, market, players, serverNow: nowSec() });
}
