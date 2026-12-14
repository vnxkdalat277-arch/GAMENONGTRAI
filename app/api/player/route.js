import { NextResponse } from 'next/server';
import { readSession, getPublicFarm, nowSec } from '../../../lib/db';

export async function GET(req) {
  const userId = readSession(req);
  if (!userId) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  const target = new URL(req.url).searchParams.get('id');
  if (!target) return NextResponse.json({ error: 'Thiếu người chơi ạ.' }, { status: 400 });
  const farm = await getPublicFarm(target);
  if (!farm) return NextResponse.json({ error: 'Người chơi này chưa khoanh vườn ạ.' }, { status: 404 });
  return NextResponse.json({ ...farm, serverNow: nowSec() });
}
