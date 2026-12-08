import { beforeEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ wymagaj: vi.fn(), update: vi.fn(), hash: vi.fn() }));
vi.mock('../lib/admin', () => ({ wymagajRedakcji: mock.wymagaj }));
vi.mock('../lib/db', () => ({ db: { user: { updateMany: mock.update } } }));
vi.mock('../lib/haslo.mjs', () => ({ zakodujHaslo: mock.hash }));
vi.mock('next/navigation', () => ({ redirect: url => { throw new Error(url); } }));
import { ustawHasloKonta } from '../app/admin/haslo/actions';
function form(email = 'k.skuza@wp.pl', haslo = 'dlugie-testowe-haslo', powtorz = haslo) {
  const f = new FormData(); f.set('konto', email); f.set('haslo', haslo); f.set('powtorz', powtorz); return f;
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.wymagaj.mockResolvedValue({ email: 'm.synal@gmail.com', rola: 'ZARZAD' });
  mock.hash.mockResolvedValue('hash-test'); mock.update.mockResolvedValue({ count: 1 });
});
it('odrzuca niezalogowanego przed odczytem i zapisem hasła', async () => {
  mock.wymagaj.mockRejectedValue(new Error('Brak sesji'));
  await expect(ustawHasloKonta(form())).rejects.toThrow('Brak sesji');
  expect(mock.update).not.toHaveBeenCalled(); expect(mock.hash).not.toHaveBeenCalled();
});
it.each([{ email: 'k.skuza@wp.pl', rola: 'ZARZAD' }, { email: 'm.synal@gmail.com', rola: 'DARCZYNCA' }])('odrzuca operatora bez uprawnień: %j', async konto => {
  mock.wymagaj.mockResolvedValue(konto);
  await expect(ustawHasloKonta(form())).rejects.toThrow('Brak');
  expect(mock.update).not.toHaveBeenCalled(); expect(mock.hash).not.toHaveBeenCalled();
});
it.each([form('obce@example.com'), form('k.skuza@wp.pl', 'krotkie'), form('k.skuza@wp.pl', 'dlugie-testowe-haslo', 'inne')])('nie zapisuje niedozwolonego formularza', async f => {
  await expect(ustawHasloKonta(f)).rejects.toThrow('/admin/haslo?blad=');
  expect(mock.update).not.toHaveBeenCalled(); expect(mock.hash).not.toHaveBeenCalled();
});
it.each(['k.skuza@wp.pl', 'm.synal@gmail.com'])('zapisuje wyłącznie skrót hasła dla istniejącego zweryfikowanego konta: %s', async email => {
  await expect(ustawHasloKonta(form(email))).rejects.toThrow('/admin/haslo?zapisane=1');
  expect(mock.update).toHaveBeenCalledWith({ where: { email, emailVerified: { not: null }, rola: { in: ['REDAKCJA', 'ZARZAD'] } }, data: { passwordHash: 'hash-test', passwordFailures: 0, passwordWindow: null } });
});
it('nie zgłasza sukcesu, gdy konto nie spełnia warunków', async () => {
  mock.update.mockResolvedValue({ count: 0 });
  await expect(ustawHasloKonta(form())).rejects.toThrow('/admin/haslo?blad=');
});
