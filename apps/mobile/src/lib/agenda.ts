import type { EventInterestKind, VenueCategory } from '@tecap/supabase-types';

/** A published event of a published venue, as the agenda shows it. */
export type AgendaEvent = {
  id: string;
  name: string;
  description: string;
  info: string;
  startsAt: string;
  endsAt: string;
  venueId: string;
  venueName: string;
  category: VenueCategory | null;
};

export type DateRange = 'all' | 'today' | 'weekend' | 'week';

export const DATE_RANGES: readonly { key: DateRange; label: string }[] = [
  { key: 'all', label: 'Tout' },
  { key: 'today', label: 'Aujourd’hui' },
  { key: 'weekend', label: 'Ce week-end' },
  { key: 'week', label: '7 jours' },
];

export type AgendaFilter = {
  range: DateRange;
  category: VenueCategory | 'all';
  /** A day picked in the calendar ("2026-12-12", local time), or null. */
  day: string | null;
};

export const NO_FILTER: AgendaFilter = { range: 'all', category: 'all', day: null };

const pad = (value: number) => String(value).padStart(2, '0');

/** "2026-12-12" in local time: the day an event is listed under. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Nights run past midnight: a day lasts until 6 am the next morning. */
const NIGHT_END_HOUR = 6;

/** The window [from, to) of a date range, relative to `now`. `all` has no bound. */
export function rangeWindow(range: DateRange, now: Date): { from: Date; to: Date } | null {
  if (range === 'all') return null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === 'today') {
    return {
      from: now,
      to: new Date(
        startOfToday.getFullYear(),
        startOfToday.getMonth(),
        startOfToday.getDate() + 1,
        NIGHT_END_HOUR,
      ),
    };
  }
  if (range === 'week') return { from: now, to: new Date(now.getTime() + 7 * 24 * 3600 * 1000) };
  // Weekend: Friday 18:00 to Monday 06:00, or from now when it has already begun.
  const weekday = startOfToday.getDay(); // 0 = Sunday
  const sinceFriday = (weekday + 2) % 7; // Fri 0, Sat 1, Sun 2, Mon 3 … Thu 6
  const friday = new Date(
    startOfToday.getFullYear(),
    startOfToday.getMonth(),
    startOfToday.getDate() - (sinceFriday <= 2 ? sinceFriday : sinceFriday - 7),
    18,
  );
  const monday = new Date(
    friday.getFullYear(),
    friday.getMonth(),
    friday.getDate() + 3,
    NIGHT_END_HOUR,
  );
  if (now >= monday) {
    friday.setDate(friday.getDate() + 7);
    monday.setDate(monday.getDate() + 7);
  }
  return { from: now > friday ? now : friday, to: monday };
}

/** Upcoming events only, filtered by date range, category and picked day, soonest first. */
export function applyAgendaFilter(
  events: readonly AgendaEvent[],
  filter: AgendaFilter,
  now: Date = new Date(),
): AgendaEvent[] {
  const window = rangeWindow(filter.range, now);
  return events
    .filter((event) => {
      const start = new Date(event.startsAt);
      const end = new Date(event.endsAt);
      if (end < now) return false;
      if (filter.category !== 'all' && event.category !== filter.category) return false;
      if (filter.day && dayKey(start) !== filter.day) return false;
      if (window && !(start < window.to && end >= window.from)) return false;
      return true;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** Days (local) that have at least one event, to put a dot in the calendar. */
export function eventDays(events: readonly AgendaEvent[]): Set<string> {
  return new Set(events.map((event) => dayKey(new Date(event.startsAt))));
}

export type CalendarCell = { key: string; date: Date; inMonth: boolean };

/** The weeks of a month, Monday first, padded with the days of the neighbouring months. */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - offset);
  const weeks: CalendarCell[][] = [];
  for (let week = 0; week < 6; week += 1) {
    const row: CalendarCell[] = [];
    for (let day = 0; day < 7; day += 1) {
      const date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + week * 7 + day,
      );
      row.push({ key: dayKey(date), date, inMonth: date.getMonth() === month });
    }
    if (week >= 4 && !row.some((cell) => cell.inMonth)) break;
    weeks.push(row);
  }
  return weeks;
}

export const MONTH_NAMES = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

/**
 * One state per event. Pressing the button of the state you already have clears it; pressing the
 * other one replaces it.
 */
export function nextInterest(
  current: EventInterestKind | null | undefined,
  pressed: EventInterestKind,
): EventInterestKind | null {
  return current === pressed ? null : pressed;
}

/** "Ce soir", "Demain", or the date, for the heading of a day of events. */
export function dayLabel(key: string, now: Date = new Date()): string {
  if (key === dayKey(now)) return 'Ce soir';
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (key === dayKey(tomorrow)) return 'Demain';
  const [year, month, day] = key.split('-').map(Number);
  const label = new Date(year!, month! - 1, day!).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.charAt(0).toLocaleUpperCase('fr-FR') + label.slice(1);
}

/** Events already sorted by start, gathered under the day they begin. */
export function groupByDay(
  events: readonly AgendaEvent[],
): { key: string; events: AgendaEvent[] }[] {
  const groups: { key: string; events: AgendaEvent[] }[] = [];
  for (const event of events) {
    const key = dayKey(new Date(event.startsAt));
    const last = groups[groups.length - 1];
    if (last?.key === key) last.events.push(event);
    else groups.push({ key, events: [event] });
  }
  return groups;
}

/** The venues with at least one event in a date range, with the soonest of them. */
export function venuesInRange(
  events: readonly AgendaEvent[],
  range: DateRange,
  now: Date = new Date(),
): Map<string, AgendaEvent> {
  const found = new Map<string, AgendaEvent>();
  for (const event of applyAgendaFilter(events, { ...NO_FILTER, range }, now)) {
    if (!found.has(event.venueId)) found.set(event.venueId, event);
  }
  return found;
}
