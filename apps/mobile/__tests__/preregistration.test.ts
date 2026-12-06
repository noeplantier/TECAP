import {
  buildConfirmationLink,
  emptyValues,
  isValidEmail,
  isValidPhone,
  normalizeCode,
  parseAge,
  resolveMailMode,
  validatePreregistration,
  visitId,
  withConsistentConsents,
  type PreregistrationValues,
} from '../src/lib/preregistration';

const valid: PreregistrationValues = {
  ...emptyValues('saint-brieuc'),
  firstName: 'Léa',
  age: '24',
  email: 'lea@example.test',
  consentTerms: true,
};

describe('pre-registration form rules', () => {
  it('accepts a complete form with only the required consent', () => {
    expect(validatePreregistration(valid)).toEqual({});
  });

  it('ticks nothing for the person', () => {
    const empty = emptyValues('guingamp');
    expect(empty.consentTerms).toBe(false);
    expect(empty.consentLaunch).toBe(false);
    expect(empty.consentSms).toBe(false);
    expect(empty.consentPartners).toBe(false);
    expect(Object.keys(validatePreregistration(empty)).sort()).toEqual([
      'age',
      'email',
      'firstName',
      'terms',
    ]);
  });

  it('turns minors away with a clear sentence, and rejects non-numbers', () => {
    expect(validatePreregistration({ ...valid, age: '17' }).age).toMatch(/18 ans et plus/);
    expect(validatePreregistration({ ...valid, age: '18' }).age).toBeUndefined();
    expect(validatePreregistration({ ...valid, age: 'vingt' }).age).toMatch(/en chiffres/);
    expect(validatePreregistration({ ...valid, age: '121' }).age).toMatch(/en chiffres/);
    expect(parseAge(' 24 ')).toBe(24);
    expect(parseAge('2 4')).toBeNull();
  });

  it('checks the first name, the e-mail and the optional phone', () => {
    expect(validatePreregistration({ ...valid, firstName: '   ' }).firstName).toBeDefined();
    expect(
      validatePreregistration({ ...valid, firstName: 'x'.repeat(41) }).firstName,
    ).toBeDefined();
    expect(validatePreregistration({ ...valid, email: 'lea@' }).email).toMatch(/incorrecte/);
    expect(validatePreregistration({ ...valid, phone: '06 12 34 56 78' }).phone).toBeUndefined();
    expect(validatePreregistration({ ...valid, phone: 'abc' }).phone).toBeDefined();
    expect(isValidEmail('  Lea@Example.test ')).toBe(true);
    expect(isValidPhone('+33 (0)6 12 34 56 78')).toBe(true);
    expect(isValidPhone('123')).toBe(false);
  });

  it('refuses a form without the terms, whatever the optional choices say', () => {
    const errors = validatePreregistration({
      ...valid,
      consentTerms: false,
      consentLaunch: true,
      consentPartners: true,
    });
    expect(errors.terms).toBeDefined();
  });

  it('drops the SMS consent when there is no number to write to', () => {
    expect(withConsistentConsents({ ...valid, consentSms: true }).consentSms).toBe(false);
    expect(
      withConsistentConsents({ ...valid, phone: '0612345678', consentSms: true }).consentSms,
    ).toBe(true);
  });
});

describe('source code and links', () => {
  it('accepts only 12 hexadecimal characters', () => {
    expect(normalizeCode('A1B2C3D4E5F6')).toBe('a1b2c3d4e5f6');
    expect(normalizeCode(' a1b2c3d4e5f6 ')).toBe('a1b2c3d4e5f6');
    expect(normalizeCode('a1b2c3')).toBeNull();
    expect(normalizeCode('g1b2c3d4e5f6')).toBeNull();
    expect(normalizeCode(undefined)).toBeNull();
  });

  it('builds the confirmation link from the origin and an encoded token', () => {
    expect(buildConfirmationLink('https://tecap.example/', 'a b/c')).toBe(
      'https://tecap.example/confirm/a%20b%2Fc',
    );
  });

  it('stays simulated unless e-mail is explicitly declared live', () => {
    expect(resolveMailMode(undefined)).toBe('simulated');
    expect(resolveMailMode('true')).toBe('simulated');
    expect(resolveMailMode('live')).toBe('live');
  });

  it('gives a stable random visit value that is not an address', () => {
    const first = visitId();
    expect(first).toMatch(/^[0-9a-f]{24}$/);
    expect(visitId()).toBe(first);
  });
});
