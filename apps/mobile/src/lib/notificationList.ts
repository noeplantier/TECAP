/** Day headings of the notification list. Order of the input (newest first) is kept. */
export function groupByDay<T extends { createdAt: number }>(
  items: T[],
  now: Date = new Date(),
): Array<{ label: 'Aujourd’hui' | 'Hier' | 'Plus anciennes'; items: T[] }> {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const labels = ['Aujourd’hui', 'Hier', 'Plus anciennes'] as const;
  const labelOf = (at: number) =>
    at >= today ? labels[0] : at >= yesterday ? labels[1] : labels[2];
  return labels
    .map((label) => ({ label, items: items.filter((item) => labelOf(item.createdAt) === label) }))
    .filter((group) => group.items.length > 0);
}

/** Time for today and yesterday, date and time for anything older. */
export function notificationTime(at: number, now: Date = new Date()): string {
  const date = new Date(at);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const clock = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return at >= yesterday
    ? clock
    : `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · ${clock}`;
}
