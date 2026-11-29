import { ageFromBirthDate, isAdult, parseBirthDate } from '../src/lib/age';
import { validateProfileSetup } from '../src/screens/ProfileSetupScreen';

const NOW = new Date(Date.UTC(2026, 10, 29));

describe('birth date', () => {
  it('parses French and ISO formats and rejects impossible dates', () => {
    expect(parseBirthDate('05/03/1999')).toBe('1999-03-05');
    expect(parseBirthDate('1999-03-05')).toBe('1999-03-05');
    expect(parseBirthDate('31/02/1999')).toBeNull();
    expect(parseBirthDate('hier')).toBeNull();
  });

  it('computes age on the birthday, not before', () => {
    expect(ageFromBirthDate('2008-11-29', NOW)).toBe(18);
    expect(ageFromBirthDate('2008-11-30', NOW)).toBe(17);
    expect(isAdult('2008-11-30', NOW)).toBe(false);
    expect(isAdult('2008-11-29', NOW)).toBe(true);
  });
});

describe('profile setup validation', () => {
  const base = { firstName: 'Camille', birthDate: '05/03/1999', confirmedAdult: true, now: NOW };

  it('accepts a complete adult profile', () => {
    expect(validateProfileSetup(base)).toBeNull();
  });

  it('refuses minors even if they tick the box', () => {
    expect(validateProfileSetup({ ...base, birthDate: '01/01/2012' })).toMatch(/18 ans/);
  });

  it('requires a first name, a valid date and the confirmation', () => {
    expect(validateProfileSetup({ ...base, firstName: '  ' })).toMatch(/prénom/i);
    expect(validateProfileSetup({ ...base, birthDate: '99/99/9999' })).toMatch(/JJ\/MM\/AAAA/);
    expect(validateProfileSetup({ ...base, confirmedAdult: false })).toMatch(/Confirme/);
  });
});
