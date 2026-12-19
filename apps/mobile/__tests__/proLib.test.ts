import {
  formatFrenchDate,
  parseClock,
  directionsUrl,
  missingSheetParts,
  nudgePosition,
  parseCoordinates,
  parseEventDraft,
  parseFrenchDate,
  parseOfferDraft,
  PLAN_INFO,
  planLabel,
  validateVenue,
} from '../src/lib/pro';

describe('TÉCAP PRO plans', () => {
  it('are the three plans of the partner brochure, as labels', () => {
    expect(Object.values(PLAN_INFO).map((plan) => plan.label)).toEqual([
      'Partenaire Lancement',
      'Partenaire Premium',
      'Partenaire Soirées',
    ]);
    expect(planLabel('premium')).toBe('Partenaire Premium');
    expect(planLabel(null)).toBeNull();
  });

  it('carry no price and no payment wording', () => {
    const text = JSON.stringify(PLAN_INFO);
    expect(text).not.toMatch(/€|\beuros?\b|\bprix\b|\btarif|\babonnement\b|\bpaiement\b/i);
  });
});

describe('dates and clocks', () => {
  it('accepts real calendar dates only', () => {
    expect(parseFrenchDate('25/12/2026')?.getDate()).toBe(25);
    expect(parseFrenchDate('31/02/2026')).toBeNull();
    expect(parseFrenchDate('2026-12-25')).toBeNull();
    expect(formatFrenchDate(new Date(2026, 0, 5))).toBe('05/01/2026');
  });

  it('reads 21:30 and 21h30', () => {
    expect(parseClock('21:30')).toBe(21 * 60 + 30);
    expect(parseClock('21h30')).toBe(21 * 60 + 30);
    expect(parseClock('2h')).toBe(120);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('abc')).toBeNull();
  });
});

describe('event form', () => {
  const draft = {
    name: 'Soirée salsa',
    description: '',
    date: '12/12/2026',
    start: '21:00',
    end: '02:00',
    info: '',
    published: true,
  };

  it('ends on the next day when the end time is earlier than the start', () => {
    const parsed = parseEventDraft(draft);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const start = new Date(parsed.startsAt);
    const end = new Date(parsed.endsAt);
    expect(start.getDate()).toBe(12);
    expect(end.getDate()).toBe(13);
    expect(end.getHours()).toBe(2);
  });

  it('explains the first problem in French', () => {
    expect(parseEventDraft({ ...draft, name: ' ' })).toMatchObject({ ok: false });
    expect(parseEventDraft({ ...draft, date: 'demain' })).toEqual({
      ok: false,
      error: 'Date invalide. Format attendu : JJ/MM/AAAA.',
    });
    expect(parseEventDraft({ ...draft, start: '99:00' })).toMatchObject({ ok: false });
  });
});

describe('offer form', () => {
  const now = new Date(2026, 11, 3, 10, 0);
  const base = { description: '', kind: 'other' as const, eventId: null, published: true };
  it('is valid until the end of the chosen day, and not in the past', () => {
    const ok = parseOfferDraft({ ...base, title: 'Cocktail offert', until: '03/12/2026' }, now);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(new Date(ok.validUntil).getHours()).toBe(23);
    expect(
      parseOfferDraft({ ...base, title: 'Cocktail offert', until: '02/12/2026' }, now),
    ).toEqual({ ok: false, error: 'La date de fin doit être dans le futur.' });
    expect(parseOfferDraft({ ...base, title: 'ab', until: '03/12/2026' }, now)).toMatchObject({
      ok: false,
    });
  });

  it('needs an event for an event offer, and ignores a stale link for the other kinds', () => {
    const draft = { ...base, title: 'Entrée offerte', until: '10/12/2026' };
    expect(parseOfferDraft({ ...draft, kind: 'event' }, now)).toEqual({
      ok: false,
      error: 'Choisis l’événement concerné par cette offre.',
    });
    expect(parseOfferDraft({ ...draft, kind: 'event', eventId: 'e1' }, now)).toMatchObject({
      ok: true,
      eventId: 'e1',
    });
    expect(parseOfferDraft({ ...draft, kind: 'happy_hour', eventId: 'e1' }, now)).toMatchObject({
      ok: true,
      kind: 'happy_hour',
      eventId: null,
    });
  });
});

describe('venue position', () => {
  it('reads coordinates as a map application copies them, and refuses the rest', () => {
    expect(parseCoordinates('48.5142, -2.7658')).toEqual({ latitude: 48.5142, longitude: -2.7658 });
    expect(parseCoordinates(' 48.5142 -2.7658 ')).toEqual({
      latitude: 48.5142,
      longitude: -2.7658,
    });
    expect(parseCoordinates('12 rue du Port')).toBeNull();
    expect(parseCoordinates('95, 2')).toBeNull();
    expect(parseCoordinates('48.5, 200')).toBeNull();
  });

  it('moves a pin by metres', () => {
    const start = { latitude: 48.5, longitude: -2.7 };
    const moved = nudgePosition(start, 111.32, 0);
    expect(moved.latitude).toBeCloseTo(48.501, 5);
    expect(moved.longitude).toBe(-2.7);
    expect(nudgePosition(start, 0, 10).longitude).toBeGreaterThan(-2.7);
  });

  it('links to a map centred on the pin', () => {
    expect(directionsUrl(48.5, -2.7)).toBe(
      'https://www.openstreetmap.org/?mlat=48.5&mlon=-2.7#map=18/48.5/-2.7',
    );
  });
});

describe('sheet checklist', () => {
  it('lists only what is missing, and nothing for a complete sheet', () => {
    expect(
      missingSheetParts({ category: null, latitude: null, logo_path: null, photo_paths: [] }),
    ).toHaveLength(4);
    expect(
      missingSheetParts({
        category: 'bar',
        latitude: 48.5,
        logo_path: 'v/l.png',
        photo_paths: ['v/a.jpg'],
      }),
    ).toEqual([]);
    expect(
      missingSheetParts({
        category: 'bar',
        latitude: null,
        logo_path: 'v/l.png',
        photo_paths: ['v/a.jpg'],
      }),
    ).toEqual(['Place ton repère : sans lui, ton lieu n’apparaît pas sur la carte.']);
  });
});

describe('venue form', () => {
  it('needs a name and respects the length limits', () => {
    const base = {
      name: 'Le Chai',
      description: '',
      address: '',
      hours: '',
      vibe: '',
      category: null,
      phone: '',
      website: '',
      practicalInfo: '',
      latitude: null,
      longitude: null,
    };
    expect(validateVenue(base)).toBeNull();
    expect(validateVenue({ ...base, name: 'A' })).toMatch(/au moins 2/);
    expect(validateVenue({ ...base, description: 'x'.repeat(1001) })).toMatch(/1000/);
  });

  it('accepts only http(s) websites, and a position that is complete', () => {
    const base = {
      name: 'Le Chai',
      description: '',
      address: '',
      hours: '',
      vibe: '',
      category: 'bar' as const,
      phone: '',
      website: '',
      practicalInfo: '',
      latitude: null,
      longitude: null,
    };
    expect(validateVenue({ ...base, website: 'https://lechai.fr' })).toBeNull();
    expect(validateVenue({ ...base, website: 'javascript:alert(1)' })).toMatch(/http/);
    expect(validateVenue({ ...base, website: 'lechai.fr' })).toMatch(/http/);
    expect(validateVenue({ ...base, latitude: 48.51, longitude: -2.76 })).toBeNull();
    expect(validateVenue({ ...base, latitude: 48.51 })).toMatch(/position/);
  });
});
