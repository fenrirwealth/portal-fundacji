// Wyjątki zatwierdzone dla dwóch kont obsługujących akcję Fundacji.
export const KONTA_STALE = ['k.skuza@wp.pl', 'm.synal@gmail.com'];
export const SESJA_STALA_COOKIE = 400 * 24 * 60 * 60;
export const SESJA_STALA_DO = new Date('2199-01-01T00:00:00.000Z');

export function staleLogowanie(email) {
  return KONTA_STALE.includes(String(email || '').trim().toLowerCase());
}

export function zarzadzaHaslami(konto) {
  return konto?.email === 'm.synal@gmail.com' && ['REDAKCJA', 'ZARZAD'].includes(konto?.rola);
}

export function nazwaCookieSesji(secure = process.env.NODE_ENV === 'production') {
  return secure ? '__Secure-authjs.session-token' : 'authjs.session-token';
}

export function cookieSesji(sessionToken, expires, secure = process.env.NODE_ENV === 'production') {
  return { name: nazwaCookieSesji(secure), value: sessionToken, httpOnly: true, secure, sameSite: /** @type {const} */ ('lax'), path: '/', expires };
}
