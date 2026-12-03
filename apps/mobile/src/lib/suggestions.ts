import type { PoiCategory, TecapPoi } from './mapData';

/**
 * "What could I do tonight?" — picks existing places, events and offers that match the plan the
 * person selected. It only ranks what it is given: with nothing relevant the result is empty.
 * Pure, so the whole rule can be tested.
 */
type PlanProfile = { categories: PoiCategory[]; keywords: string[] };

const PLAN_PROFILES: Record<string, PlanProfile> = {
  'Verre / bar': {
    categories: ['bar'],
    keywords: ['bar', 'verre', 'apero', 'cocktail', 'vin', 'pub'],
  },
  Restaurant: { categories: ['restaurant'], keywords: ['restaurant', 'diner', 'repas', 'brunch'] },
  Concert: { categories: ['concert'], keywords: ['concert', 'live', 'musique', 'jam'] },
  Club: {
    categories: ['club', 'tecap_event'],
    keywords: ['club', 'dj', 'electro', 'house', 'danse'],
  },
  Match: { categories: [], keywords: ['match', 'foot', 'rugby'] },
  Plage: { categories: [], keywords: ['plage', 'mer', 'surf'] },
  Chill: { categories: ['bar'], keywords: ['chill', 'terrasse', 'calme', 'lounge'] },
  'Entre amis': {
    categories: ['bar', 'restaurant', 'tecap_event'],
    keywords: ['amis', 'quiz', 'jeux'],
  },
};

/** "Autre" has no profile: it only surfaces what is happening tonight. */
const ANY_TONIGHT = 'Autre';

export type SuggestionEvent = {
  id: string;
  name: string;
  venue: string;
  city: string;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  venue_id?: string | null;
};

export type SuggestionPartnerItem = {
  kind: 'event' | 'offer';
  id: string;
  title: string;
  description: string;
  venueName: string;
  when: string;
  promoted: boolean;
  photoUrl?: string;
};

export type Suggestion = {
  key: string;
  kind: 'venue' | 'event' | 'offer';
  title: string;
  /** Venue and, for events and offers, when. */
  detail: string;
  reason: string;
  venueName: string;
  label?: 'Partenaire' | 'Sponsorisé';
  photoUrl?: string;
  category?: PoiCategory;
  /** Aggregated number of people with a shared plan there; never who they are. */
  people: number;
  score: number;
};

const normalize = (value: string) =>
  value.toLocaleLowerCase('fr-FR').normalize('NFD').replace(/[̀-ͯ]/g, '');

function mentions(text: string, keywords: string[]): boolean {
  const haystack = normalize(text);
  return keywords.some((keyword) => new RegExp(`(^|[^a-z])${keyword}s?($|[^a-z])`).test(haystack));
}

/** "Tonight" ends at 6 in the morning. */
export function endOfTonight(now: Date): Date {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0);
  if (now.getTime() >= end.getTime()) end.setDate(end.getDate() + 1);
  return end;
}

const clock = (date: Date) =>
  date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function suggestForTonight({
  plan,
  city,
  pois,
  events,
  partnerItems,
  now = new Date(),
  limit = 5,
}: {
  plan: string;
  city: string;
  pois: TecapPoi[];
  events: SuggestionEvent[];
  partnerItems: SuggestionPartnerItem[];
  now?: Date;
  limit?: number;
}): Suggestion[] {
  const profile = PLAN_PROFILES[plan];
  const anyTonight = plan === ANY_TONIGHT;
  if (!profile && !anyTonight) return [];
  const tonightEnd = endOfTonight(now).getTime();
  const keywords = profile?.keywords ?? [];
  const categories = profile?.categories ?? [];

  const judge = (text: string, category?: PoiCategory) => {
    const byCategory = Boolean(category && categories.includes(category));
    const byKeyword = mentions(text, keywords);
    return {
      byCategory,
      byKeyword,
      score: (byCategory ? 3 : 0) + (byKeyword ? 2 : 0),
      reason: byCategory
        ? `Correspond à ton plan « ${plan} »`
        : byKeyword
          ? `Proche de ton plan « ${plan} »`
          : `Ce soir à ${city}`,
    };
  };

  const found: Suggestion[] = [];

  for (const poi of pois) {
    if (poi.city !== city) continue;
    const match = judge(`${poi.name} ${poi.subtitle} ${poi.description}`, poi.category);
    if (!match.score) continue;
    found.push({
      key: `poi-${poi.id}`,
      kind: poi.category === 'tecap_event' ? 'event' : 'venue',
      title: poi.name,
      detail: poi.startsAt ? `${poi.subtitle} · ${poi.startsAt}` : poi.subtitle,
      reason: match.reason,
      venueName: poi.name,
      photoUrl: poi.photoUrl,
      category: poi.category,
      people: poi.participantCount,
      score: match.score,
    });
  }

  for (const event of events) {
    // Partner events come from the partner feed, which labels them.
    if (event.venue_id || event.city !== city) continue;
    const starts = new Date(event.starts_at);
    if (starts.getTime() >= tonightEnd || new Date(event.ends_at).getTime() <= now.getTime())
      continue;
    const match = judge(`${event.name} ${event.description ?? ''}`);
    if (!match.score && !anyTonight) continue;
    found.push({
      key: `event-${event.id}`,
      kind: 'event',
      title: event.name,
      detail: `${event.venue} · ${clock(starts)}`,
      reason: match.reason,
      venueName: event.venue,
      people: 0,
      score: match.score + 2,
    });
  }

  for (const item of partnerItems) {
    const when = new Date(item.when);
    if (item.kind === 'event' && when.getTime() >= tonightEnd) continue;
    if (item.kind === 'offer' && when.getTime() <= now.getTime()) continue;
    const match = judge(`${item.title} ${item.description} ${item.venueName}`);
    if (!match.score && !(anyTonight && item.kind === 'event')) continue;
    found.push({
      key: `partner-${item.kind}-${item.id}`,
      kind: item.kind,
      title: item.title,
      detail:
        item.kind === 'event'
          ? `${item.venueName} · ${clock(when)}`
          : `${item.venueName} · offre exclusive`,
      reason: match.reason,
      venueName: item.venueName,
      label: item.promoted ? 'Sponsorisé' : 'Partenaire',
      photoUrl: item.photoUrl,
      people: 0,
      // Spotlight only breaks ties: it never makes irrelevant content relevant.
      score: match.score + (item.kind === 'event' ? 2 : 0) + (item.promoted ? 0.5 : 0),
    });
  }

  const seen = new Set<string>();
  return found
    .sort(
      (a, b) => b.score - a.score || b.people - a.people || a.title.localeCompare(b.title, 'fr'),
    )
    .filter((item) => {
      const id = `${normalize(item.title)}|${normalize(item.venueName)}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, limit);
}
