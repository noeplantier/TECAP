import { groupByDay, notificationTime } from '../src/lib/notificationList';

const NOW = new Date(2026, 11, 3, 15, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();

describe('notification list helpers', () => {
  it('groups by day, keeps the order and drops empty groups', () => {
    const groups = groupByDay(
      [
        { id: 'a', createdAt: at(3, 14) },
        { id: 'b', createdAt: at(3, 1) },
        { id: 'c', createdAt: at(1, 10) },
      ],
      NOW,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Aujourd’hui', ['a', 'b']],
      ['Plus anciennes', ['c']],
    ]);
  });

  it('shows the date for anything older than yesterday', () => {
    expect(notificationTime(at(2, 21), NOW)).toBe('21:00');
    expect(notificationTime(at(1, 21), NOW)).toMatch(/1.*· 21:00/);
  });
});
