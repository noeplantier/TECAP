import { describeError } from '../src/services/errors';

describe('describeError', () => {
  it('reports network failures as retryable with an honest message', () => {
    const described = describeError(new TypeError('Network request failed'));
    expect(described.kind).toBe('network');
    expect(described.retryable).toBe(true);
    expect(described.message).toMatch(/réseau/i);
  });

  it('asks the person to sign in again when the session is gone', () => {
    const error = Object.assign(new Error('Session absente.'), { name: 'SessionMissingError' });
    expect(describeError(error)).toMatchObject({ kind: 'session', retryable: false });
    expect(describeError({ status: 401, message: 'JWT expired' }).kind).toBe('session');
  });

  it('maps row-level-security denials to a permission message', () => {
    expect(describeError({ code: '42501', message: 'permission denied' }).kind).toBe('permission');
  });

  it('never leaks a raw server message for unknown errors', () => {
    const described = describeError(new Error('relation "profiles" does not exist'));
    expect(described.kind).toBe('unknown');
    expect(described.message).not.toMatch(/relation|profiles/);
  });

  it('explains that the backend is off instead of pretending to succeed', () => {
    const error = Object.assign(new Error('x'), { name: 'BackendUnavailableError' });
    expect(describeError(error)).toMatchObject({ kind: 'unavailable', retryable: false });
  });
});
