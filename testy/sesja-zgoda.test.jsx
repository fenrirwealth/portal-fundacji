import { it, expect, vi, beforeEach } from 'vitest';
const { configFactory, cookie, createSession, findUser, findSession, updateSession } = vi.hoisted(() => ({
  findUser: vi.fn(), findSession: vi.fn(), updateSession: vi.fn(async ({data}) => data),
  configFactory: { value: null }, cookie: { value: undefined }, createSession: vi.fn(async ({data}) => data),
}));
vi.mock('next-auth', () => ({ default: (fn) => { configFactory.value=fn; return {}; } }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => cookie.value ? {value:cookie.value} : undefined }) }));
vi.mock('../lib/db', () => ({ db: { user: { findUnique: findUser }, session: { create: createSession, findUnique: findSession, update: updateSession, deleteMany: async () => ({count:0}) } } }));
vi.mock('../lib/poczta', () => ({ konfiguracjaSmtp: () => ({}), nadawca: () => 'test@example.invalid' }));
await import('../auth');
beforeEach(() => { vi.clearAllMocks(); cookie.value=undefined; findUser.mockResolvedValue({ email: 'inne@example.com' }); findSession.mockResolvedValue(null); });
it('bez zgody sesja ma 8 godzin i brak zapisu zgody', async () => {
  const config=await configFactory.value();
  const przed=Date.now();
  const s=await config.adapter.createSession({userId:'test',sessionToken:'test',expires:new Date()});
  expect(config.session.maxAge).toBe(28800);
  expect(s.zapamietana).toBe(false); expect(s.zgodaZapamietania).toBe(null);
  expect(s.expires.getTime()-przed).toBeGreaterThanOrEqual(28800000);
  expect(s.expires.getTime()-przed).toBeLessThan(28801000);
});
it('jawna zgoda daje stałe 30 dni i datę zgody w sesji', async () => {
  cookie.value='1';
  const config=await configFactory.value();
  const przed=Date.now();
  const s=await config.adapter.createSession({userId:'test',sessionToken:'test',expires:new Date()});
  expect(config.session.maxAge).toBe(2592000);
  expect(config.session.updateAge).toBeGreaterThan(config.session.maxAge);
  expect(s.zapamietana).toBe(true); expect(s.zgodaZapamietania).toBeInstanceOf(Date);
  expect(s.expires.getTime()-przed).toBeGreaterThanOrEqual(2592000000);
  expect(s.expires.getTime()-przed).toBeLessThan(2592001000);
});

it('brak starej sesji nie blokuje ponownego logowania', async () => {
  const config=await configFactory.value();
  await expect(config.adapter.deleteSession('nieistniejąca-sesja')).resolves.toBe(null);
});

it.each(['k.skuza@wp.pl', 'm.synal@gmail.com'])('trwała sesja bez zaznaczenia zgody: %s', async email => {
  findUser.mockResolvedValue({ email });
  const config = await configFactory.value();
  const sesja = await config.adapter.createSession({ userId: 'test', sessionToken: 'test', expires: new Date() });
  expect(sesja.expires.toISOString()).toBe('2199-01-01T00:00:00.000Z');
});
it('odnawia istniejącą sesję zatwierdzonego konta przed sprawdzeniem wygaśnięcia', async () => {
  findSession.mockResolvedValue({ sessionToken: 'test', userId: 'test', expires: new Date('2026-01-01'), user: { email: 'k.skuza@wp.pl' } });
  const config = await configFactory.value();
  const wynik = await config.adapter.getSessionAndUser('test');
  expect(wynik.session.expires.toISOString()).toBe('2199-01-01T00:00:00.000Z');
  expect(updateSession).toHaveBeenCalledOnce();
});
it('nie przywraca usuniętej sesji ani nie przedłuża sesji innych kont', async () => {
  const config = await configFactory.value();
  expect(await config.adapter.getSessionAndUser('brak')).toBeNull();
  findSession.mockResolvedValue({ expires: new Date('2026-01-01'), user: { email: 'inne@example.com' } });
  await config.adapter.getSessionAndUser('inne');
  expect(updateSession).not.toHaveBeenCalled();
});
it('odpowiedź sesji nie ujawnia skrótu hasła i danych wewnętrznych', async () => {
  const config = await configFactory.value();
  const user = { id: 'test', email: 'm.synal@gmail.com', name: 'Test', rola: 'ZARZAD', passwordHash: 'secret-hash', passwordFailures: 3 };
  const wynik = await config.callbacks.session({ session: { user }, user });
  expect(wynik.user.email).toBe(user.email);
  expect(wynik.user).not.toHaveProperty('passwordHash');
  expect(wynik.user).not.toHaveProperty('passwordFailures');
});
