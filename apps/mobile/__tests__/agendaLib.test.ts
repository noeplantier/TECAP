import {
  applyAgendaFilter,
  dayKey,
  dayLabel,
  groupByDay,
  venuesInRange,
  eventDays,
  monthGrid,
  nextInterest,
  NO_FILTER,
  rangeWindow,
  type AgendaEvent,
} from '../src/lib/agenda';

const event = (id: string, start: Date, over: Partial<AgendaEvent> = {}): AgendaEvent => ({
  id,
  name: id,
  description: '',
  info: '',
  startsAt: start.toISOString(),
  endsAt: new Date(start.getTime() + 5 * 3600 * 1000).toISOString(),
  venueId: 'v1',
  venueName: 'Le Chai',
  category: 'bar',
  ...over,
});

// Wednesday 9 December 2026, 15:00.
const now = new Date(2026, 11, 9, 15, 0);

describe('agenda filters', () => {
  const tonight = event('tonight', new Date(2026, 11, 9, 21));
  const friday = event('friday', new Date(2026, 11, 11, 22), { category: 'club' });
  const sunday = event('sunday', new Date(2026, 11, 13, 20));
  const nextWeek = event('next-week', new Date(2026, 11, 18, 21));
  const past = event('past', new Date(2026, 11, 8, 10));
  const all = [nextWeek, friday, past, tonight, sunday];

  it('lists upcoming events only, soonest first', () => {
    expect(applyAgendaFilter(all, NO_FILTER, now).map((e) => e.id)).toEqual([
      'tonight',
      'friday',
      'sunday',
      'next-week',
    ]);
  });

  it('keeps tonight, including a party that runs past midnight', () => {
    const late = event('late', new Date(2026, 11, 9, 23), {
      endsAt: new Date(2026, 11, 10, 3).toISOString(),
    });
    const ids = applyAgendaFilter([late, friday], { ...NO_FILTER, range: 'today' }, now).map(
      (e) => e.id,
    );
    expect(ids).toEqual(['late']);
  });

  it('keeps the weekend from Friday evening to Sunday night', () => {
    const ids = applyAgendaFilter(all, { ...NO_FILTER, range: 'weekend' }, now).map((e) => e.id);
    expect(ids).toEqual(['friday', 'sunday']);
  });

  it('keeps the next seven days', () => {
    const ids = applyAgendaFilter(all, { ...NO_FILTER, range: 'week' }, now).map((e) => e.id);
    expect(ids).toEqual(['tonight', 'friday', 'sunday']);
  });

  it('filters by category and by the picked day, and they combine', () => {
    expect(
      applyAgendaFilter(all, { ...NO_FILTER, category: 'club' }, now).map((e) => e.id),
    ).toEqual(['friday']);
    expect(
      applyAgendaFilter(all, { ...NO_FILTER, day: dayKey(new Date(2026, 11, 13)) }, now).map(
        (e) => e.id,
      ),
    ).toEqual(['sunday']);
    expect(
      applyAgendaFilter(all, { range: 'week', category: 'club', day: '2026-12-13' }, now),
    ).toEqual([]);
  });

  it('marks the days that have events, from the start day', () => {
    expect([...eventDays([tonight, friday])].sort()).toEqual(['2026-12-09', '2026-12-11']);
  });

  it('puts the weekend of a Saturday right now from now on, and a Monday on the next one', () => {
    const saturday = new Date(2026, 11, 12, 14);
    expect(rangeWindow('weekend', saturday)!.from).toEqual(saturday);
    const monday = new Date(2026, 11, 14, 12);
    expect(rangeWindow('weekend', monday)!.from).toEqual(new Date(2026, 11, 18, 18));
    expect(rangeWindow('all', now)).toBeNull();
  });
});

describe('calendar grid', () => {
  it('starts on a Monday and covers the whole month', () => {
    const weeks = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(weeks[0]![0]!.key).toBe('2026-11-30');
    expect(weeks[0]![1]!.key).toBe('2026-12-01');
    const inMonth = weeks.flat().filter((cell) => cell.inMonth);
    expect(inMonth).toHaveLength(31);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('does not add an empty last week', () => {
    // February 2027 starts on a Monday and has 28 days: exactly four weeks.
    expect(monthGrid(2027, 1)).toHaveLength(4);
  });
});

describe('days of the list', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour);

  it('names tonight and tomorrow, and dates the others', () => {
    expect(dayLabel('2026-12-09', now)).toBe('Ce soir');
    expect(dayLabel('2026-12-10', now)).toBe('Demain');
    expect(dayLabel('2026-12-18', now)).toContain('18');
  });

  it('gathers the events under the day they begin', () => {
    const groups = groupByDay([
      event('a', at(9, 19)),
      event('b', at(9, 22)),
      event('c', at(10, 21)),
    ]);
    expect(groups.map((group) => [group.key, group.events.map((e) => e.id)])).toEqual([
      ['2026-12-09', ['a', 'b']],
      ['2026-12-10', ['c']],
    ]);
  });

  it('gives each venue with an event in the range its soonest one', () => {
    const found = venuesInRange(
      [
        event('later', at(9, 23)),
        event('first', at(9, 20)),
        event('other', at(20, 20), { venueId: 'v2' }),
      ],
      'today',
      now,
    );
    expect([...found.entries()].map(([venue, e]) => [venue, e.id])).toEqual([['v1', 'first']]);
  });
});

describe('one state per event', () => {
  it('sets, replaces and clears', () => {
    expect(nextInterest(null, 'interested')).toBe('interested');
    expect(nextInterest(undefined, 'going')).toBe('going');
    expect(nextInterest('interested', 'going')).toBe('going');
    expect(nextInterest('going', 'going')).toBeNull();
  });
});
