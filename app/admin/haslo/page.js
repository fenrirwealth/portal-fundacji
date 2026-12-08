import Link from 'next/link';
import { wymagajRedakcji } from '../../../lib/admin';
import { ustawHaslo } from '../../zaloguj/haslo-actions';
import { ustawHasloKonta } from './actions';
import { KONTA_STALE, zarzadzaHaslami } from '../../../lib/konta-fundacji.mjs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Hasła do panelu', robots: { index: false, follow: false } };
export default async function Haslo({ searchParams }) {
  const konto = await wymagajRedakcji('/admin/haslo');
  const zarzadza = zarzadzaHaslami(konto);
  const p = await searchParams;
  return <div className="wrap sekcja"><div className="waski">
    <Link href="/admin">← Wróć do panelu</Link>
    <h1>{zarzadza ? 'Hasła do kont Fundacji' : 'Hasło administratora'}</h1>
    <p>{zarzadza ? 'Wybierz konto, dla którego chcesz ustawić nowe hasło do panelu.' : 'Ustaw własne hasło, aby kolejne logowania odbywały się bez linku z poczty.'}</p>
    {p?.blad && <p role="alert" className="blad">{p.blad}</p>}
    {p?.zapisane && <p role="status" className="sukces">Hasło zostało zapisane. Można go użyć przy kolejnym logowaniu.</p>}
    <form action={zarzadza ? ustawHasloKonta : ustawHaslo}>
      {zarzadza && <label className="pole">Konto<select className="pole-kontrolka" name="konto" defaultValue={konto.email} required>{KONTA_STALE.map(email => <option key={email} value={email}>{email}</option>)}</select></label>}
      <label className="pole">Nowe hasło (minimum 12 znaków)<input className="pole-kontrolka" name="haslo" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
      <label className="pole">Powtórz hasło<input className="pole-kontrolka" name="powtorz" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></label>
      <button className="btn" type="submit">Zapisz hasło</button>
    </form></div></div>;
}
