// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ handler: vi.fn(), session: vi.fn() }));
vi.mock('../auth', () => ({ handlers: { GET: mock.handler, POST: mock.handler } }));
vi.mock('../lib/db', () => ({ db: { session: { findUnique: mock.session } } }));
import { GET, POST } from '../app/api/auth/[...nextauth]/route';
const cookie = 'authjs.session-token=opaque-token; Path=/; Expires=Wed, 09 Dec 2026 00:00:00 GMT; HttpOnly; SameSite=Lax';
beforeEach(() => {
  vi.clearAllMocks();
  mock.handler.mockResolvedValue(new Response('{}', { headers: { 'set-cookie': cookie } }));
  mock.session.mockResolvedValue({ user: { email: 'k.skuza@wp.pl' } });
});
it.each([GET, POST])('odnawia ciasteczko tylko na podstawie konta przypisanego do zweryfikowanego tokenu', async handler => {
  const res = await handler(new Request('http://localhost/api/auth/session'));
  const result = res.headers.getSetCookie()[0];
  expect(mock.session).toHaveBeenCalledWith({ where: { sessionToken: 'opaque-token' }, select: { user: { select: { email: true } } } });
  expect(result).toContain('HttpOnly'); expect(result).toContain('SameSite=Lax');
  const expiry = new Date(result.match(/Expires=([^;]+)/)[1]).getTime();
  expect(expiry - Date.now()).toBeGreaterThan(399 * 86400000);
});
it('nie przedłuża sesji innych kont na podstawie adresu w żądaniu', async () => {
  mock.session.mockResolvedValue({ user: { email: 'inne@example.com' } });
  const res = await GET(new Request('http://localhost/api/auth/session?email=m.synal@gmail.com'));
  expect(res.headers.getSetCookie()).toEqual([cookie]);
});
it('respektuje wylogowanie i nie odtwarza usuniętych sesji', async () => {
  const clear = 'authjs.session-token=; Path=/; Max-Age=0';
  mock.handler.mockResolvedValue(new Response('{}', { headers: { 'set-cookie': clear } }));
  expect((await POST(new Request('http://localhost/api/auth/signout'))).headers.getSetCookie()).toEqual([clear]);
  expect(mock.session).not.toHaveBeenCalled();
});
