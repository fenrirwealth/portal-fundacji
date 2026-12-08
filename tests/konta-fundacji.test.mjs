import test from 'node:test';
import assert from 'node:assert/strict';
import { staleLogowanie, zarzadzaHaslami, SESJA_STALA_COOKIE, cookieSesji } from '../lib/konta-fundacji.mjs';

test('trwałe logowanie dotyczy dokładnie zatwierdzonych kont', () => {
  for (const email of ['k.skuza@wp.pl', 'm.synal@gmail.com', ' M.SYNAL@gmail.com ']) assert.equal(staleLogowanie(email), true);
  for (const email of [null, '', 'inne@gmail.com', 'm.synal@gmail.com.evil', 'k.skuza@wp.pl.evil']) assert.equal(staleLogowanie(email), false);
});
test('tylko konto Michała z aktualną rolą panelu zarządza hasłami', () => {
  assert.equal(zarzadzaHaslami({ email: 'm.synal@gmail.com', rola: 'ZARZAD' }), true);
  for (const konto of [null, { email: 'm.synal@gmail.com', rola: 'DARCZYNCA' }, { email: 'k.skuza@wp.pl', rola: 'ZARZAD' }, { email: 'inne@example.com', rola: 'ZARZAD' }]) assert.equal(zarzadzaHaslami(konto), false);
});
test('ciasteczko produkcyjne chroni token i mieści się w limicie przeglądarek', () => {
  const cookie = cookieSesji('test-token', new Date(), true);
  assert.equal(cookie.name, '__Secure-authjs.session-token');
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.secure, true);
  assert.equal(cookie.sameSite, 'lax');
  assert.equal(SESJA_STALA_COOKIE, 400 * 86400);
});
