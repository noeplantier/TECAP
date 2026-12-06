/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
const ORIGIN = 'https://tecap.test';

type Handler = (event: Record<string, unknown>) => void;
type Req = { method: string; url: string; mode: string; headers: Headers };

/** Loads the real sw.js in a sandbox with a fake cache storage and a scripted network. */
function load(network: (url: string) => Response | Promise<Response>) {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
  const fetchSpy = jest.fn(async (request: Req | string) =>
    network(typeof request === 'string' ? request : request.url),
  );
  const keyOf = (request: Req | string) => (typeof request === 'string' ? request : request.url);
  const store = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name)!;
  };
  const caches = {
    open: async (name: string) => {
      const map = store(name);
      return {
        match: async (request: Req | string) => map.get(keyOf(request))?.clone(),
        put: async (request: Req | string, response: Response) =>
          void map.set(keyOf(request), response),
        addAll: async (urls: string[]) => {
          for (const url of urls) map.set(new URL(url, ORIGIN).href, await network(url));
        },
      };
    },
    match: async (url: string) => {
      for (const map of stores.values()) {
        const hit = map.get(new URL(url, ORIGIN).href);
        if (hit) return hit.clone();
      }
      return undefined;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: Handler) => void (handlers[type] = handler),
    clients: { claim: jest.fn(async () => undefined) },
    skipWaiting: jest.fn(),
  };
  vm.runInNewContext(source, { self, caches, fetch: fetchSpy, URL, Response, Headers, Promise });
  return { handlers, stores, fetchSpy, self, store };
}

const req = (
  pathOrUrl: string,
  init: Partial<Omit<Req, 'headers'>> & { headers?: Record<string, string> } = {},
): Req => ({
  method: 'GET',
  mode: 'cors',
  ...init,
  url: pathOrUrl.startsWith('http') ? pathOrUrl : `${ORIGIN}${pathOrUrl}`,
  headers: new Headers(init.headers ?? {}),
});

async function run(sw: ReturnType<typeof load>, request: Req) {
  let answer: Promise<Response> | undefined;
  sw.handlers.fetch!({ request, respondWith: (p: Promise<Response>) => void (answer = p) });
  return answer
    ? { handled: true as const, response: await answer.catch((e: unknown) => e) }
    : { handled: false as const };
}

/** What a browser gives for a same-origin fetch: `Response.type` is "basic" (Node's is "default"). */
const basic = (response: Response, type: ResponseType = 'basic') =>
  Object.defineProperty(response, 'type', { value: type });
const ok = (body = 'x', headers: Record<string, string> = {}) =>
  basic(new Response(body, { status: 200, headers }));

describe('service worker', () => {
  it('precaches the offline page and the icon it shows, without taking over at once', async () => {
    const sw = load(() => ok('offline'));
    let waiting: Promise<unknown> | undefined;
    sw.handlers.install!({ waitUntil: (p: Promise<unknown>) => void (waiting = p) });
    await waiting;
    expect([...sw.store('tecap-static-v1').keys()]).toEqual([
      `${ORIGIN}/offline.html`,
      `${ORIGIN}/icons/icon-192.png`,
    ]);
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('only switches to a new version when the page asks for it', () => {
    const sw = load(() => ok());
    sw.handlers.message!({ data: { type: 'SOMETHING_ELSE' } });
    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
    sw.handlers.message!({ data: { type: 'SKIP_WAITING' } });
    expect(sw.self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('on activation deletes the caches of older versions, and only ours', async () => {
    const sw = load(() => ok());
    sw.store('tecap-static-v0');
    sw.store('tecap-data-v0');
    sw.store('tecap-static-v1');
    sw.store('someone-else');
    let waiting: Promise<unknown> | undefined;
    sw.handlers.activate!({ waitUntil: (p: Promise<unknown>) => void (waiting = p) });
    await waiting;
    expect([...sw.stores.keys()].sort()).toEqual(['someone-else', 'tecap-static-v1']);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  describe('pages', () => {
    it('serves the live page online and never stores it', async () => {
      const sw = load(() => ok('live page'));
      const { response } = await run(sw, req('/', { mode: 'navigate' }));
      expect(await (response as Response).text()).toBe('live page');
      expect([...sw.stores.values()].every((map) => map.size === 0)).toBe(true);
    });

    it('shows the offline page when the network is down', async () => {
      let down = false;
      const sw = load((url) => {
        if (down && !url.endsWith('/offline.html')) throw new TypeError('offline');
        return ok(url.endsWith('/offline.html') ? 'offline page' : 'live');
      });
      let waiting: Promise<unknown> | undefined;
      sw.handlers.install!({ waitUntil: (p: Promise<unknown>) => void (waiting = p) });
      await waiting;
      down = true;
      const { response } = await run(sw, req('/events', { mode: 'navigate' }));
      expect(await (response as Response).text()).toBe('offline page');
    });
  });

  describe('static files', () => {
    it('serves the stored copy at once and refreshes it in the background', async () => {
      let version = 1;
      const sw = load(() => ok(`bundle ${version}`));
      const url = '/_expo/static/js/web/index-abc.js';
      const first = await run(sw, req(url));
      expect(await (first.response as Response).text()).toBe('bundle 1');
      version = 2;
      const second = await run(sw, req(url));
      expect(await (second.response as Response).text()).toBe('bundle 1'); // stale, instantly
      await new Promise((resolve) => setImmediate(resolve));
      const third = await run(sw, req(url));
      expect(await (third.response as Response).text()).toBe('bundle 2'); // refreshed
    });

    it('does not keep an error, a cookie, or a private or no-store answer', async () => {
      const answers: Record<string, Response> = {
        '/assets/a.png': basic(new Response('boom', { status: 500 })),
        '/assets/b.png': ok('b', { 'set-cookie': 'sid=1' }),
        '/assets/c.png': ok('c', { 'cache-control': 'private, max-age=60' }),
        '/assets/d.png': ok('d', { 'cache-control': 'no-store' }),
        '/assets/f.png': ok('control'), // the one that must be kept, so the test cannot pass by storing nothing
        '/assets/e.png': basic(new Response('e', { status: 200 }), 'opaque'),
      };
      const sw = load((url) =>
        basic(answers[new URL(url).pathname]!.clone(), answers[new URL(url).pathname]!.type),
      );
      for (const file of Object.keys(answers)) await run(sw, req(file));
      await new Promise((resolve) => setImmediate(resolve));
      expect([...sw.store('tecap-static-v1').keys()]).toEqual([`${ORIGIN}/assets/f.png`]);
    });
  });

  describe('what it never touches', () => {
    const untouched: [string, Req][] = [
      ['another origin (the database)', req('https://project.supabase.co/rest/v1/profiles')],
      ['a POST', req('/assets/a.png', { method: 'POST' })],
      [
        'a request with credentials',
        req('/assets/a.png', { headers: { Authorization: 'Bearer x' } }),
      ],
      ['the worker itself', req('/sw.js')],
      ['the manifest', req('/manifest.webmanifest')],
      ['a sign-in path', req('/auth/callback.js')],
      ['the QR landing path', req('/j/a1b2c3d4e5f6')],
      ['the confirmation path', req('/confirm/token')],
    ];
    it.each(untouched)('leaves %s alone', async (_name, request) => {
      const sw = load(() => ok());
      expect((await run(sw, request)).handled).toBe(false);
      expect(sw.fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('other data from our own origin', () => {
    it('asks the network first, keeps the last good answer, and falls back to it offline', async () => {
      let down = false;
      const sw = load(() => {
        if (down) throw new TypeError('offline');
        return ok('{"n":1}', { 'content-type': 'application/json' });
      });
      const first = await run(sw, req('/data/zones.json'));
      expect(await (first.response as Response).text()).toBe('{"n":1}');
      down = true;
      const offline = await run(sw, req('/data/zones.json'));
      expect(await (offline.response as Response).text()).toBe('{"n":1}');
      const never = await run(sw, req('/data/other'));
      expect(never.response).toBeInstanceOf(TypeError);
    });
  });
});
