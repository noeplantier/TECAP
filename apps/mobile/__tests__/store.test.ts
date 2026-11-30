describe('persisted store', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../src/lib/runtime');
  });

  function loadStore(isBackendEnabled: boolean) {
    jest.resetModules();
    jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
    return (require('../src/state/useAppStore') as typeof import('../src/state/useAppStore'))
      .useAppStore;
  }

  it('uses a separate key and never persists the signed-in flag in backend mode', () => {
    const store = loadStore(true);
    const options = store.persist.getOptions();
    expect(options.name).toBe('tecap-local-prefs-v1');
    const persisted = options.partialize!({
      ...store.getState(),
      isAuthenticated: true,
    }) as Record<string, unknown>;
    expect('isAuthenticated' in persisted).toBe(false);
  });

  it('keeps the demo key and the demo sign-in flag in demo mode', () => {
    const store = loadStore(false);
    const options = store.persist.getOptions();
    expect(options.name).toBe('tecap-demo-state-v2');
    const persisted = options.partialize!({
      ...store.getState(),
      isAuthenticated: true,
    }) as Record<string, unknown>;
    expect(persisted.isAuthenticated).toBe(true);
  });
});
