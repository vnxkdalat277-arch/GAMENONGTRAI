import { NextResponse } from 'next/server';
import { createUser, getUserByEmail, verifyPassword, makeSession, sessionCookie, loadState, saveState, usingTurso } from '../../../lib/db';
import { defaultState } from '../../../lib/game';

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const { mode, email, username, password } = body;
  if (mode === 'logout') {
    const res = NextResponse.json({ ok: true });
    res.headers.set('Set-Cookie', sessionCookie('', 0));
    return res;
  }
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || String(password || '').length < 6)
    return NextResponse.json({ error: 'Email chưa đúng hoặc mật khẩu dưới 6 ký tự ạ.' }, { status: 400 });
  try {
    let user;
    if (mode === 'register') {
      if (await getUserByEmail(em)) return NextResponse.json({ error: 'Email này đã có tài khoản ạ.' }, { status: 409 });
      user = await createUser(em, String(username || em.split('@')[0]).slice(0, 40), password);
      await saveState(user.id, defaultState());
    } else {
      user = await getUserByEmail(em);
      if (!user || !verifyPassword(password, user.password_hash))
        return NextResponse.json({ error: 'Email hoặc mật khẩu chưa đúng ạ.' }, { status: 401 });
      if (!(await loadState(user.id))) await saveState(user.id, defaultState());
    }
    const res = NextResponse.json({ ok: true, user: { id: user.id, email: user.email, username: user.username }, usingTurso });
    res.headers.set('Set-Cookie', sessionCookie(makeSession(user.id)));
    return res;
  } catch (e) {
    return NextResponse.json({ error: 'Máy chủ bận, Sếp thử lại giúp em ạ.' }, { status: 500 });
  }
}
