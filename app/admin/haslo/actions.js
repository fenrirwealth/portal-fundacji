'use server';
import { redirect } from 'next/navigation';
import { wymagajRedakcji } from '../../../lib/admin';
import { db } from '../../../lib/db';
import { zakodujHaslo } from '../../../lib/haslo.mjs';
import { KONTA_STALE, zarzadzaHaslami } from '../../../lib/konta-fundacji.mjs';

export async function ustawHasloKonta(formData) {
  const konto = await wymagajRedakcji('/admin/haslo');
  if (!zarzadzaHaslami(konto)) redirect('/admin/haslo?blad=Brak+uprawnień.');
  const email = String(formData.get('konto') || '');
  const haslo = String(formData.get('haslo') || '');
  if (!KONTA_STALE.includes(email) || haslo.length < 12 || haslo.length > 128 || haslo !== formData.get('powtorz')) {
    redirect('/admin/haslo?blad=' + encodeURIComponent('Wybierz konto i wpisz dwa jednakowe hasła o długości od 12 do 128 znaków.'));
  }
  const passwordHash = await zakodujHaslo(haslo);
  // Sprawdzamy adres i bieżące uprawnienia także przy zapisie. Formularz nie
  // tworzy kont, nie nadaje ról ani nie zatwierdza adresów e-mail.
  const wynik = await db.user.updateMany({
    where: { email, emailVerified: { not: null }, rola: { in: ['REDAKCJA', 'ZARZAD'] } },
    data: { passwordHash, passwordFailures: 0, passwordWindow: null },
  });
  if (wynik.count !== 1) redirect('/admin/haslo?blad=' + encodeURIComponent('Konto musi mieć potwierdzony adres e-mail i dostęp do panelu Fundacji.'));
  redirect('/admin/haslo?zapisane=1');
}
