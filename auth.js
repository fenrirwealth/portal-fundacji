import { staleLogowanie, SESJA_STALA_DO } from "./lib/konta-fundacji.mjs";
import NextAuth from "next-auth";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "./lib/db";
import { konfiguracjaSmtp, nadawca, utworzTransportSmtp } from "./lib/poczta";
import { cookies } from "next/headers";
import { COOKIE_ZAPAMIETAJ, dlugoscSesji } from "./lib/zasady-akcji.mjs";

// ------------------------------------------------------------
//  Logowanie linkiem jednorazowym
//
//  Brak hasel jest decyzja, nie uproszczeniem: nie ma czego wykrasc
//  i nie ma czego resetowac w grudniu. Darczynca podaje dzialajacy
//  adres: na niego trafiaja przypomnienia o kontakcie telefonicznym
//  i 48-godzinnym terminie potwierdzenia rozmowy przez Fundacje.
// ------------------------------------------------------------

// Adres e-mail jest tozsamoscia konta. Normalizujemy i sprawdzamy go
// PRZY KAZDYM wejsciu, nie tylko w formularzu. Walidacja po stronie
// przegladarki nie chroni endpointu Auth.js przed bezposrednim zadaniem.
// Przyjmujemy celowo tylko proste adresy ASCII: usuwa to komentarze,
// znaki sterujace i niejednoznaczne domeny IDN, ktore sa niepotrzebne
// w tej akcji, a bywaja zrodlem wstrzykniec do polecen SMTP.
export function normalizujEmail(email) {
  const wartosc = String(email || "").trim().toLowerCase();
  const czesci = wartosc.split("@");

  if (wartosc.length > 254 || czesci.length !== 2) {
    throw new Error("Nieprawidlowy adres e-mail.");
  }

  const [lokalna, domena] = czesci;
  const poprawnaLokalna =
    lokalna.length > 0 &&
    lokalna.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(lokalna) &&
    !lokalna.startsWith(".") &&
    !lokalna.endsWith(".") &&
    !lokalna.includes("..");

  const etykiety = domena.split(".");
  const poprawnaDomena =
    domena.length <= 253 &&
    etykiety.length >= 2 &&
    etykiety.every(
      (etykieta) =>
        etykieta.length > 0 &&
        etykieta.length <= 63 &&
        /^[a-z0-9-]+$/.test(etykieta) &&
        !etykieta.startsWith("-") &&
        !etykieta.endsWith("-")
    );

  if (!poprawnaLokalna || !poprawnaDomena) {
    throw new Error("Nieprawidlowy adres e-mail.");
  }

  return wartosc;
}

const bazowy = PrismaAdapter(db);

const adapter = {
  ...bazowy,
  async createUser(dane) {
    return bazowy.createUser({ ...dane, email: normalizujEmail(dane.email) });
  },
  async getUserByEmail(email) {
    return bazowy.getUserByEmail(normalizujEmail(email));
  },
  async createSession(dane) {
    const konto = await db.user.findUnique({ where: { id: dane.userId }, select: { email: true } });
    const stala = staleLogowanie(konto?.email);
    const zapamietana = (await cookies()).get(COOKIE_ZAPAMIETAJ)?.value === "1";
    return db.session.create({ data: {
      ...dane,
      expires: stala ? SESJA_STALA_DO : new Date(Date.now() + dlugoscSesji(zapamietana) * 1000),
      zapamietana,
      zgodaZapamietania: zapamietana ? new Date() : null,
    } });
  },
  async getSessionAndUser(sessionToken) {
    const wynik = await bazowy.getSessionAndUser(sessionToken);
    // Odnawiamy także istniejące sesje tych kont, zanim Auth.js sprawdzi termin.
    if (wynik && staleLogowanie(wynik.user.email) && wynik.session.expires < SESJA_STALA_DO) {
      wynik.session = await db.session.update({ where: { sessionToken }, data: { expires: SESJA_STALA_DO } });
    }
    return wynik;
  },
  async deleteSession(sessionToken) {
    // Stare ciasteczko może wskazywać sesję usuniętą wcześniej.
    // Jej ponowne usunięcie nie powinno blokować logowania do panelu.
    const poprzednia = await db.session.findUnique({ where: { sessionToken } });
    await db.session.deleteMany({ where: { sessionToken } });
    return poprzednia;
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(async () => ({
  adapter,
  session: {
    strategy: "database",
    maxAge: dlugoscSesji((await cookies()).get(COOKIE_ZAPAMIETAJ)?.value === "1"),
    // Stałe 30 dni od potwierdzenia, bez przesuwania terminu przy wizytach.
    updateAge: 31 * 24 * 60 * 60,
  },
  trustHost: true,
  pages: {
    signIn: "/zaloguj",
    verifyRequest: "/zaloguj/sprawdz-poczte",
    error: "/zaloguj/blad",
  },
  providers: [
    Nodemailer({
      server: konfiguracjaSmtp(),
      from: nadawca(),
      // 30 minut, nie domyslne 24 godziny. Link daje pelny dostep do
      // konta i lezy w skrzynce — doba to za dlugo, zwlaszcza przy
      // komputerach wspoldzielonych.
      maxAge: 30 * 60,
      normalizeIdentifier: normalizujEmail,
      async sendVerificationRequest({ identifier, url, provider }) {
        const wynik = await utworzTransportSmtp().sendMail({
          to: identifier,
          from: provider.from,
          subject: "Link do logowania w portalu Fundacji",
          text: [
            "Kliknij link, aby zalogować się do portalu Fundacji Lepszy Dom Lepsze Jutro:",
            url,
            "Link jest ważny przez 30 minut i działa tylko raz.",
            "Aby zarezerwować wybrany list, po zalogowaniu wróć na jego stronę i potwierdź rezerwację. Otrzymasz wtedy osobny e-mail z numerem listu.",
            "Jeśli nie prosisz o link do logowania, możesz zignorować tę wiadomość.",
          ].join("\n\n"),
        });
        if (!wynik.accepted.length || wynik.rejected.length || wynik.pending?.length) {
          throw new Error("Serwer pocztowy nie przyjął wiadomości z linkiem do logowania.");
        }
      },
    }),
  ],
  callbacks: {
    // Laczenie kont po adresie e-mail jest WYLACZONE. Gdy dodamy Google,
    // wlaczymy je swiadomie i wylacznie dla niego, pod warunkiem ze
    // zwroci email_verified: dostawca, ktory nie weryfikuje adresow,
    // pozwolilby przejac cudze konto przez samo podanie adresu.
    async signIn({ account, profile }) {
      if (account?.provider === "google" && profile?.email_verified !== true) {
        return false;
      }
      return true;
    },
    async session({ session, user }) {
      const daneUzytkownika = /** @type {any} */ (user);
      // Endpoint odnowienia udostępnia tylko dane potrzebne interfejsowi.
      return { ...session, user: {
        id: daneUzytkownika.id, email: user.email, name: user.name,
        image: user.image, rola: daneUzytkownika.rola,
      } };
    },
  },
}));
