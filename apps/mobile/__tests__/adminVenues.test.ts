import { emptyVenueInput, statusLabel, validateVenueInput } from '../src/lib/adminVenues';

describe('venue form', () => {
  const ok = { ...emptyVenueInput('guingamp'), name: 'Le Chai' };
  it('starts as an unpublished prospect without a plan', () => {
    expect(emptyVenueInput('guingamp')).toMatchObject({
      status: 'prospect',
      plan: null,
      isPublished: false,
    });
  });
  it('accepts a name and a city; the contact stays optional', () => {
    expect(validateVenueInput(ok)).toEqual({});
  });
  it('refuses a name that is too short or too long, and a missing city', () => {
    expect(validateVenueInput({ ...ok, name: ' a ' }).name).toBeDefined();
    expect(validateVenueInput({ ...ok, name: 'x'.repeat(81) }).name).toBeDefined();
    expect(validateVenueInput({ ...ok, citySlug: '' }).citySlug).toBeDefined();
  });
  it('checks the contact only when it is filled in', () => {
    expect(validateVenueInput({ ...ok, contactEmail: 'pas-un-mail' }).contactEmail).toBeDefined();
    expect(validateVenueInput({ ...ok, contactEmail: 'bar@example.test' })).toEqual({});
    expect(validateVenueInput({ ...ok, contactPhone: 'abc' }).contactPhone).toBeDefined();
    expect(validateVenueInput({ ...ok, contactPhone: '02 96 00 00 00' })).toEqual({});
  });
  it('labels the statuses', () => {
    expect(statusLabel('active')).toBe('Partenaire actif');
  });
});
