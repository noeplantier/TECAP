import {
  formatFrenchDate,
  parseClock,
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
  it('is valid until the end of the chosen day, and not in the past', () => {
    const ok = parseOfferDraft(
      { title: 'Cocktail offert', description: '', until: '03/12/2026', published: true },
      now,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(new Date(ok.validUntil).getHours()).toBe(23);
    expect(
      parseOfferDraft(
        { title: 'Cocktail offert', description: '', until: '02/12/2026', published: true },
        now,
      ),
    ).toEqual({ ok: false, error: 'La date de fin doit être dans le futur.' });
    expect(
      parseOfferDraft({ title: 'ab', description: '', until: '03/12/2026', published: true }, now),
    ).toMatchObject({ ok: false });
  });
});

describe('venue form', () => {
  it('needs a name and respects the length limits', () => {
    const base = { name: 'Le Chai', description: '', address: '', hours: '', vibe: '' };
    expect(validateVenue(base)).toBeNull();
    expect(validateVenue({ ...base, name: 'A' })).toMatch(/au moins 2/);
    expect(validateVenue({ ...base, description: 'x'.repeat(1001) })).toMatch(/1000/);
  });
});
