/** Parses "JJ/MM/AAAA" (or "JJ-MM-AAAA", "AAAA-MM-JJ") into an ISO date, or null when invalid. */
export function parseBirthDate(input: string): string | null {
  const value = input.trim();
  let day: number;
  let month: number;
  let year: number;
  const french = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (french) {
    day = Number(french[1]);
    month = Number(french[2]);
    year = Number(french[3]);
  } else if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Whole years between an ISO birth date and `now` (UTC calendar days). */
export function ageFromBirthDate(isoDate: string, now: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  let age = now.getUTCFullYear() - y;
  const beforeBirthday =
    now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

export function isAdult(isoDate: string, now: Date = new Date()): boolean {
  return ageFromBirthDate(isoDate, now) >= 18;
}
