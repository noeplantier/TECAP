export {};

type Result = { data: unknown; error: unknown };

/** A query builder: every method returns itself and awaiting it yields the configured result. */
function builder(result: Result) {
  const calls: Array<[string, unknown[]]> = [];
  const proxy: Record<string, unknown> = new Proxy(
    {},
    {
      get(_target, prop: string) {
        if (prop === 'then') return (resolve: (value: Result) => void) => resolve(result);
        return (...args: unknown[]) => {
          calls.push([prop, args]);
          return proxy;
        };
      },
    },
  );
  return { proxy, calls };
}

function load(options: {
  rows?: Array<{ object_path: string; sort_order: number }>;
  avatar?: string | null;
  insertError?: unknown;
  storageListError?: unknown;
  rpcError?: unknown;
}) {
  jest.resetModules();
  const photos = builder({ data: options.rows ?? [], error: null });
  const photosWrite = builder({ data: null, error: options.insertError ?? null });
  const profiles = builder({ data: { avatar_path: options.avatar ?? null }, error: null });
  const profileUpdate = builder({
    data: {
      avatar_path: null,
      first_name: 'A',
      city: 'x',
      bio: '',
      discover_visible: true,
      birth_date: '1995-01-01',
      seeking: null,
      gender: null,
    },
    error: null,
  });
  const upload = jest.fn().mockResolvedValue({ data: { path: 'user-1/new.jpg' }, error: null });
  const remove = jest.fn().mockResolvedValue({ data: [], error: null });
  const list = jest.fn().mockResolvedValue({
    data: options.storageListError ? null : [{ name: 'a.jpg' }, { name: 'b.jpg' }],
    error: options.storageListError ?? null,
  });
  const rpc = jest.fn().mockResolvedValue({ data: null, error: options.rpcError ?? null });
  const signOut = jest.fn().mockResolvedValue({ error: null });
  let profileCalls = 0;
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }),
        signOut,
      },
      rpc,
      storage: {
        from: () => ({
          upload,
          remove,
          list,
          createSignedUrls: jest.fn().mockResolvedValue({ data: [], error: null }),
        }),
      },
      from: (table: string) => {
        if (table === 'profile_photos')
          return {
            select: photos.proxy.select,
            insert: photosWrite.proxy.insert,
            delete: photosWrite.proxy.delete,
          };
        profileCalls += 1;
        return { select: profiles.proxy.select, update: profileUpdate.proxy.update };
      },
    },
  }));
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    blob: async () => ({ size: 1000, type: 'image/jpeg' }),
  }) as unknown as typeof fetch;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
  const services = require('../src/services') as typeof import('../src/services');
  return {
    services,
    upload,
    remove,
    list,
    rpc,
    signOut,
    photosWrite,
    profileUpdate,
    profileCalls: () => profileCalls,
  };
}

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ object_path: `user-1/p${i}.jpg`, sort_order: i }));

describe('gallery', () => {
  it('refuses a seventh photo before uploading anything', async () => {
    const { services, upload } = load({ rows: rows(6), avatar: 'user-1/p0.jpg' });
    await expect(
      services.addGalleryPhoto({ uri: 'file:///x.jpg', mimeType: 'image/jpeg' }),
    ).rejects.toMatchObject({
      name: 'PhotoUploadError',
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it('removes the uploaded file when the gallery row cannot be saved', async () => {
    const { services, remove } = load({
      rows: rows(1),
      avatar: 'user-1/p0.jpg',
      insertError: new TypeError('Network request failed'),
    });
    await expect(
      services.addGalleryPhoto({ uri: 'file:///x.jpg', mimeType: 'image/jpeg' }),
    ).rejects.toBeInstanceOf(TypeError);
    expect(remove).toHaveBeenCalledWith(['user-1/new.jpg']);
  });

  it('uploads into the private bucket and records the photo', async () => {
    const { services, upload, photosWrite } = load({ rows: rows(1), avatar: 'user-1/p0.jpg' });
    await services.addGalleryPhoto({ uri: 'file:///x.jpg', mimeType: 'image/jpeg' });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(photosWrite.calls.map(([name]) => name)).toContain('insert');
  });

  it('puts the main photo first and never loses a legacy main photo that has no row', async () => {
    const { services } = load({ rows: rows(2), avatar: 'user-1/legacy.jpg' });
    const gallery = await services.fetchOwnGallery();
    expect(gallery.photos.map((p) => p.path)).toEqual([
      'user-1/legacy.jpg',
      'user-1/p0.jpg',
      'user-1/p1.jpg',
    ]);
    expect(gallery.photos[0]!.isMain).toBe(true);
  });

  it('promotes the next photo when the main one is removed, then deletes its file', async () => {
    const { services, remove, profileUpdate } = load({ rows: rows(2), avatar: 'user-1/p0.jpg' });
    await services.removeGalleryPhoto('user-1/p0.jpg');
    expect(profileUpdate.calls.find(([name]) => name === 'update')![1][0]).toEqual({
      avatar_path: 'user-1/p1.jpg',
    });
    expect(remove).toHaveBeenCalledWith(['user-1/p0.jpg']);
  });
});

describe('account deletion', () => {
  it('removes the files, then the account, then the local session', async () => {
    const { services, remove, rpc, signOut } = load({});
    await services.deleteOwnAccount();
    expect(remove).toHaveBeenCalledWith(['user-1/a.jpg', 'user-1/b.jpg']);
    expect(rpc).toHaveBeenCalledWith('delete_own_account');
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('stops before deleting the account if the files could not be removed', async () => {
    const { services, rpc } = load({ storageListError: new TypeError('Network request failed') });
    await expect(services.deleteOwnAccount()).rejects.toBeInstanceOf(TypeError);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('reports a failure of the deletion itself and does not sign out', async () => {
    const { services, signOut } = load({ rpcError: new TypeError('Network request failed') });
    await expect(services.deleteOwnAccount()).rejects.toBeInstanceOf(TypeError);
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('photo captions', () => {
  it("updates the caption of the person's own row only", async () => {
    const { services, calls } = captionHarness([{ object_path: 'me/a.jpg' }]);
    await services.setPhotoCaption('me/a.jpg', '  En mer ');
    expect(calls).toContainEqual(['update', [{ caption: 'En mer' }]]);
    expect(calls).toContainEqual(['eq', ['user_id', 'me']]);
    expect(calls.some(([name]) => name === 'insert')).toBe(false);
  });

  it('creates the row for a main photo that predates the gallery', async () => {
    const { services, calls } = captionHarness([]);
    await services.setPhotoCaption('me/old.jpg', 'Ancienne');
    expect(calls).toContainEqual([
      'insert',
      [{ user_id: 'me', object_path: 'me/old.jpg', sort_order: 0, caption: 'Ancienne' }],
    ]);
  });
});

function captionHarness(updated: unknown[]) {
  jest.resetModules();
  const calls: Array<[string, unknown[]]> = [];
  const proxy: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then')
          return (resolve: (v: unknown) => void) => resolve({ data: updated, error: null });
        return (...args: unknown[]) => {
          calls.push([prop, args]);
          return proxy;
        };
      },
    },
  );
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'me' } } }, error: null }),
      },
      from: () => proxy,
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const services = require('../src/services') as typeof import('../src/services');
  return { services, calls };
}
