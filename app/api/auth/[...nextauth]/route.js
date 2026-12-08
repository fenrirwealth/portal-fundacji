import { handlers } from "../../../../auth";
import { db } from "../../../../lib/db";
import { staleLogowanie, SESJA_STALA_COOKIE, nazwaCookieSesji } from "../../../../lib/konta-fundacji.mjs";

// Auth.js standardowo ponownie ustawia krótki termin ciasteczka przy odczycie
// sesji. Dla zatwierdzonych kont przedłużamy je dopiero po weryfikacji tokenu.
async function odnowStaleCookie(request, handler) {
  const response = await handler(request);
  const name = nazwaCookieSesji();
  const ustawiane = response.headers.getSetCookie();
  const nowe = ustawiane.find(cookie => cookie.startsWith(name + '='));
  const token = nowe ? nowe.slice(name.length + 1).split(';')[0] : null;
  // Puste ciasteczko oznacza wylogowanie lub brak ważnej sesji.
  if (!token) return response;
  const sesja = await db.session.findUnique({ where: { sessionToken: token }, select: { user: { select: { email: true } } } });
  if (!staleLogowanie(sesja?.user.email)) return response;
  const expires = new Date(Date.now() + SESJA_STALA_COOKIE * 1000).toUTCString();
  response.headers.delete('set-cookie');
  for (const cookie of ustawiane) {
    response.headers.append('set-cookie', cookie.startsWith(name + '=')
      ? cookie.replace(/; Expires=[^;]*/i, '') + '; Expires=' + expires
      : cookie);
  }
  return response;
}

export async function GET(request) { return odnowStaleCookie(request, handlers.GET); }
export async function POST(request) { return odnowStaleCookie(request, handlers.POST); }
