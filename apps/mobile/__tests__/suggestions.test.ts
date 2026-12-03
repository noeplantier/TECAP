import { demoPois } from '../src/lib/mapData';
import { endOfTonight, suggestForTonight } from '../src/lib/suggestions';

const NOW = new Date(2026, 11, 3, 18, 0);
const iso = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();
const base = {
  city: 'Saint-Brieuc',
  pois: demoPois,
  events: [],
  partnerItems: [],
  now: NOW,
};
const event = (over = {}) => ({
  id: 'e1',
  name: 'Concert live au port',
  venue: 'La Passerelle',
  city: 'Saint-Brieuc',
  starts_at: iso(3, 21),
  ends_at: iso(3, 23),
  ...over,
});
const partner = (over = {}) => ({
  kind: 'event' as const,
  id: 'p1',
  title: 'Soirée cocktails',
  description: '',
  venueName: 'Le Chai',
  when: iso(3, 22),
  promoted: false,
  ...over,
});

describe('suggestForTonight', () => {
  it('ends "tonight" at six in the morning', () => {
    expect(endOfTonight(NOW)).toEqual(new Date(2026, 11, 4, 6, 0));
    expect(endOfTonight(new Date(2026, 11, 4, 2, 0))).toEqual(new Date(2026, 11, 4, 6, 0));
  });

  it('puts places of the chosen plan first and says why', () => {
    const [first] = suggestForTonight({ ...base, plan: 'Restaurant' });
    expect(first).toMatchObject({
      title: 'La Verrière',
      reason: 'Correspond à ton plan « Restaurant »',
    });
  });

  it('returns nothing rather than something irrelevant', () => {
    expect(suggestForTonight({ ...base, plan: 'Match' })).toEqual([]);
    expect(suggestForTonight({ ...base, plan: 'Concert', city: 'Guingamp' })).toEqual([]);
    expect(suggestForTonight({ ...base, plan: 'Inconnu' })).toEqual([]);
  });

  it('keeps events of tonight in the city, not past, later or elsewhere ones', () => {
    const result = suggestForTonight({
      ...base,
      pois: [],
      plan: 'Concert',
      events: [
        event(),
        event({ id: 'later', name: 'Concert demain', starts_at: iso(4, 21), ends_at: iso(4, 23) }),
        event({ id: 'past', name: 'Concert passé', starts_at: iso(2, 21), ends_at: iso(2, 23) }),
        event({ id: 'other', name: 'Concert ailleurs', city: 'Guingamp' }),
      ],
    });
    expect(result.map((item) => item.title)).toEqual(['Concert live au port']);
  });

  it('labels partner content, and a spotlight never makes irrelevant content appear', () => {
    const result = suggestForTonight({
      ...base,
      pois: [],
      plan: 'Verre / bar',
      partnerItems: [
        partner(),
        partner({ id: 'p2', title: 'Soirée cocktails VIP', promoted: true }),
        partner({
          id: 'p3',
          title: 'Tournoi de pétanque',
          venueName: 'Boulodrome',
          promoted: true,
        }),
      ],
    });
    expect(result.map((item) => [item.title, item.label])).toEqual([
      ['Soirée cocktails VIP', 'Sponsorisé'],
      ['Soirée cocktails', 'Partenaire'],
    ]);
  });

  it('matches whole words only', () => {
    const result = suggestForTonight({
      ...base,
      pois: [],
      plan: 'Verre / bar',
      events: [event({ name: 'Barbecue des vingt ans', venue: 'Parc' })],
    });
    expect(result).toEqual([]);
  });

  it('shows what happens tonight for « Autre », and offers only while valid', () => {
    const any = suggestForTonight({ ...base, pois: [], plan: 'Autre', events: [event()] });
    expect(any).toHaveLength(1);
    expect(any[0]!.reason).toBe('Ce soir à Saint-Brieuc');
    const expired = suggestForTonight({
      ...base,
      pois: [],
      plan: 'Verre / bar',
      partnerItems: [partner({ kind: 'offer', title: 'Verre offert', when: iso(3, 17) })],
    });
    expect(expired).toEqual([]);
  });
});
