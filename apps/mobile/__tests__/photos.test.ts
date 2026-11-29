export {};

type StorageMock = {
  createSignedUrls: jest.Mock;
  upload: jest.Mock;
  remove: jest.Mock;
};

function load(profileUpdateError: Error | null = null) {
  jest.resetModules();
  const storage: StorageMock = {
    createSignedUrls: jest.fn(),
    upload: jest.fn().mockResolvedValue({ data: { path: 'user-1/avatar-1.jpg' }, error: null }),
    remove: jest.fn().mockResolvedValue({ data: [], error: null }),
  };
  const buckets: string[] = [];
  const profileRow = {
    first_name: 'A',
    city: 'Saint-Brieuc',
    bio: '',
    seeking: null,
    discover_visible: true,
    birth_date: '1995-05-05',
    gender: null,
    avatar_path: 'user-1/avatar-1.jpg',
  };
  const updates: unknown[] = [];
  const chain = {
    update: (patch: unknown) => {
      updates.push(patch);
      return chain;
    },
    eq: () => chain,
    select: () => chain,
    single: () =>
      Promise.resolve(
        profileUpdateError
          ? { data: null, error: profileUpdateError }
          : { data: profileRow, error: null },
      ),
  };
  jest.doMock('../src/lib/runtime', () => ({ isBackendEnabled: true }));
  jest.doMock('../src/lib/supabase', () => ({
    supabase: {
      auth: {
        getSession: jest
          .fn()
          .mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null }),
      },
      storage: {
        from: (bucket: string) => {
          buckets.push(bucket);
          return storage;
        },
      },
      from: () => chain,
    },
  }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after doMock on purpose.
  const services = require('../src/services') as typeof import('../src/services');
  return { services, storage, buckets, updates };
}

const card = (photo: string, gallery: string[] = []) =>
  ({
    id: 'p',
    name: 'N',
    age: 30,
    city: 'Saint-Brieuc',
    gender: 'x',
    seeking: 'x',
    bio: '',
    interests: [],
    tags: [],
    distance: '',
    photo,
    gallery,
    willMatchOnLike: false,
  }) as import('../src/lib/demo').DemoProfile;

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    blob: async () => ({ size: 1000, type: 'image/jpeg' }),
  }) as unknown as typeof fetch;
});

describe('private photos', () => {
  it('signs storage paths from the private bucket and leaves direct URLs alone', async () => {
    const { services, storage, buckets } = load();
    storage.createSignedUrls.mockResolvedValue({
      data: [{ path: 'u2/a.jpg', signedUrl: 'https://signed.example/u2/a.jpg', error: null }],
      error: null,
    });
    const [signed, direct] = await services.attachSignedPhotos([
      card('u2/a.jpg', ['u2/a.jpg']),
      card('https://seed.example/x.png'),
    ]);
    expect(buckets).toEqual(['profile-photos']);
    expect(storage.createSignedUrls).toHaveBeenCalledWith(['u2/a.jpg'], 3600);
    expect(signed!.photo).toBe('https://signed.example/u2/a.jpg');
    expect(direct!.photo).toBe('https://seed.example/x.png');
  });

  it('never exposes a raw storage path when signing fails', async () => {
    const { services, storage } = load();
    storage.createSignedUrls.mockResolvedValue({ data: null, error: new Error('denied') });
    const [result] = await services.attachSignedPhotos([card('u2/a.jpg', ['u2/a.jpg'])]);
    expect(result!.photo).toBe('');
    expect(result!.gallery).toEqual([]);
  });

  it('does not call storage when there is nothing to sign', async () => {
    const { services, storage } = load();
    await services.attachSignedPhotos([card(''), card('https://seed.example/x.png')]);
    expect(storage.createSignedUrls).not.toHaveBeenCalled();
  });
});

describe('profile photo upload', () => {
  it('uploads to the private bucket and stores the object path, not a URL', async () => {
    const { services, buckets, updates } = load();
    await services.uploadProfilePhoto({ uri: 'file:///x.jpg', mimeType: 'image/jpeg' });
    expect(buckets[0]).toBe('profile-photos');
    expect(updates).toEqual([{ avatar_path: 'user-1/avatar-1.jpg' }]);
  });

  it('removes the uploaded file and fails when the profile update fails', async () => {
    const { services, storage } = load(new TypeError('Network request failed'));
    await expect(
      services.uploadProfilePhoto({ uri: 'file:///x.jpg', mimeType: 'image/jpeg' }),
    ).rejects.toBeInstanceOf(TypeError);
    expect(storage.remove).toHaveBeenCalledWith(['user-1/avatar-1.jpg']);
  });

  it('rejects oversize and unsupported images before uploading anything', async () => {
    const { services, storage } = load();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 9 * 1024 * 1024, type: 'image/jpeg' }),
    }) as unknown as typeof fetch;
    await expect(
      services.uploadProfilePhoto({ uri: 'file:///big.jpg', mimeType: 'image/jpeg' }),
    ).rejects.toMatchObject({ name: 'PhotoUploadError' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 100, type: 'image/gif' }),
    }) as unknown as typeof fetch;
    await expect(
      services.uploadProfilePhoto({ uri: 'file:///a.gif', mimeType: 'image/gif' }),
    ).rejects.toMatchObject({ name: 'PhotoUploadError' });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('removes the previous own file after a successful replacement, never a foreign one', async () => {
    const { services, storage } = load();
    storage.upload.mockResolvedValue({ data: { path: 'user-1/avatar-2.jpg' }, error: null });
    await services.uploadProfilePhoto({
      uri: 'file:///x.jpg',
      mimeType: 'image/jpeg',
      previousAvatar: 'user-1/avatar-1.jpg',
    });
    expect(storage.remove).toHaveBeenCalledWith(['user-1/avatar-1.jpg']);
    storage.remove.mockClear();
    await services.uploadProfilePhoto({
      uri: 'file:///x.jpg',
      mimeType: 'image/jpeg',
      previousAvatar: 'someone-else/avatar.jpg',
    });
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
