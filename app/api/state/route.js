import { NextResponse } from 'next/server';
import { readSession, getUserById, loadState, saveState, nowSec, usingTurso } from '../../../lib/db';
import { defaultState } from '../../../lib/game';

export async function GET(req) {
  const userId = readSession(req);
  if (!userId) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  const user = await getUserById(userId);
  if (!user) return NextResponse.json({ user: null, usingTurso, serverNow: nowSec() });
  let state = await loadState(userId);
  if (!state) { state = defaultState(); await saveState(userId, state); }
  return NextResponse.json({ user, state, usingTurso, serverNow: nowSec() });
}
