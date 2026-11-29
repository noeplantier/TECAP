import { resolveAppMode } from '../src/lib/runtime';

describe('app mode', () => {
  it('is demo unless the backend is explicitly requested', () => {
    expect(resolveAppMode({ useSupabase: undefined, configured: true })).toBe('demo');
    expect(resolveAppMode({ useSupabase: 'false', configured: true })).toBe('demo');
    expect(resolveAppMode({ useSupabase: undefined, configured: false })).toBe('demo');
  });

  it('uses the backend only when requested and fully configured', () => {
    expect(resolveAppMode({ useSupabase: 'true', configured: true })).toBe('backend');
  });

  it('never falls back silently to demo data when the backend is requested but not configured', () => {
    expect(resolveAppMode({ useSupabase: 'true', configured: false })).toBe('misconfigured');
  });
});
