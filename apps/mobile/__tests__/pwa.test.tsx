import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { InstallCard, UpdateNotice } from '../src/components/pwa/PwaPrompts';
import {
  applyUpdate,
  canRegisterServiceWorker,
  getPwaState,
  isIosDevice,
  promptInstall,
  resetPwaForTests,
  startPwa,
} from '../src/lib/pwa';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36';

describe('when the service worker may be registered', () => {
  const base = { production: true, protocol: 'https:', hasServiceWorker: true };
  it('needs a production build, https and browser support, all three', () => {
    expect(canRegisterServiceWorker(base)).toBe(true);
    expect(canRegisterServiceWorker({ ...base, production: false })).toBe(false);
    expect(canRegisterServiceWorker({ ...base, protocol: 'http:' })).toBe(false);
    expect(canRegisterServiceWorker({ ...base, hasServiceWorker: false })).toBe(false);
  });
});

describe('iOS detection', () => {
  it('recognises iPhone, iPad and the iPadOS desktop user agent, not Android or a Mac', () => {
    expect(isIosDevice(IPHONE, 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X)', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIosDevice(ANDROID, 5)).toBe(false);
  });
});

/** A minimal browser: enough window, navigator and service worker to drive startPwa. */
function fakeBrowser(options: {
  ua?: string;
  standalone?: boolean;
  sw?: boolean;
  protocol?: string;
}) {
  const listeners: Record<string, ((event: unknown) => void)[]> = {};
  const registerListeners: Record<string, (() => void)[]> = {};
  const reload = jest.fn();
  const worker = { postMessage: jest.fn() };
  const registration = {
    waiting: null as unknown,
    installing: null as unknown,
    addEventListener: (type: string, fn: () => void) => (registerListeners[type] ??= []).push(fn),
  };
  const serviceWorker = {
    controller: {},
    register: jest.fn(async () => registration),
    addEventListener: jest.fn((type: string, fn: () => void) => {
      if (type === 'controllerchange') fn();
    }),
  };
  Object.assign(globalThis, {
    document: { readyState: 'complete' },
    navigator: {
      userAgent: options.ua ?? ANDROID,
      maxTouchPoints: 5,
      standalone: false,
      ...(options.sw === false ? {} : { serviceWorker }),
    },
    window: {
      location: { protocol: options.protocol ?? 'https:', reload },
      matchMedia: () => ({ matches: options.standalone === true }),
      addEventListener: (type: string, fn: (event: unknown) => void) =>
        (listeners[type] ??= []).push(fn),
    },
  });
  return {
    fire: (type: string, event: unknown = {}) => listeners[type]?.forEach((fn) => fn(event)),
    serviceWorker,
    registration,
    registerListeners,
    worker,
    reload,
  };
}

const original = {
  document: (globalThis as Record<string, unknown>).document,
  navigator: (globalThis as Record<string, unknown>).navigator,
  window: (globalThis as Record<string, unknown>).window,
};
afterEach(() => {
  Object.assign(globalThis, original);
  resetPwaForTests();
});

describe('startPwa', () => {
  it('does nothing without a browser document (the native apps, the tests)', () => {
    Object.assign(globalThis, { document: undefined });
    expect(() => startPwa()).not.toThrow();
    expect(getPwaState().canInstall).toBe(false);
  });

  it('keeps the install prompt for the button instead of the browser mini-bar, then shows it once', async () => {
    const browser = fakeBrowser({});
    startPwa();
    const prompt = jest.fn(async () => undefined);
    const event = {
      preventDefault: jest.fn(),
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    act(() => browser.fire('beforeinstallprompt', event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(getPwaState().canInstall).toBe(true);
    await expect(promptInstall()).resolves.toBe(true);
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(getPwaState().canInstall).toBe(false);
    await expect(promptInstall()).resolves.toBe(false); // the prompt can be used once
  });

  it('reports a refused prompt as not installed', async () => {
    const browser = fakeBrowser({});
    startPwa();
    act(() =>
      browser.fire('beforeinstallprompt', {
        preventDefault: jest.fn(),
        prompt: async () => undefined,
        userChoice: Promise.resolve({ outcome: 'dismissed' }),
      }),
    );
    await expect(promptInstall()).resolves.toBe(false);
  });

  it('knows when it already runs from the home screen, and after an install', () => {
    const browser = fakeBrowser({ standalone: true });
    startPwa();
    expect(getPwaState().standalone).toBe(true);
    resetPwaForTests();
    const second = fakeBrowser({});
    startPwa();
    expect(getPwaState().standalone).toBe(false);
    act(() => second.fire('appinstalled'));
    expect(getPwaState()).toMatchObject({ standalone: true, canInstall: false });
    expect(browser).toBeDefined();
  });

  it('does not register the worker outside a production build, even over https', () => {
    // Jest runs with NODE_ENV=test: this is the development/test case.
    const browser = fakeBrowser({});
    startPwa();
    expect(browser.serviceWorker.register).not.toHaveBeenCalled();
  });

  describe('in a production build', () => {
    const env = process.env as Record<string, string | undefined>;
    const before = env.NODE_ENV;
    beforeEach(() => {
      env.NODE_ENV = 'production';
    });
    afterEach(() => {
      env.NODE_ENV = before;
    });

    it('registers /sw.js with the root scope over https', async () => {
      const browser = fakeBrowser({});
      startPwa();
      expect(browser.serviceWorker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    });

    it('does not register over plain http, or without service worker support', () => {
      const plain = fakeBrowser({ protocol: 'http:' });
      startPwa();
      expect(plain.serviceWorker.register).not.toHaveBeenCalled();
      resetPwaForTests();
      const none = fakeBrowser({ sw: false });
      expect(() => startPwa()).not.toThrow();
      expect(none.serviceWorker.register).not.toHaveBeenCalled();
    });

    it('says an update is ready, then switches and reloads when the person agrees', async () => {
      const browser = fakeBrowser({});
      browser.registration.waiting = browser.worker;
      startPwa();
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(getPwaState().updateReady).toBe(true);
      applyUpdate();
      expect(browser.worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
      expect(browser.reload).toHaveBeenCalled();
    });

    it('announces nothing on the very first install (no controller yet)', async () => {
      const browser = fakeBrowser({});
      browser.serviceWorker.controller = undefined as never;
      browser.registration.waiting = browser.worker;
      startPwa();
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(getPwaState().updateReady).toBe(false);
    });
  });
});

describe('install card', () => {
  const nativeOs = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'web';
  });
  afterEach(() => {
    Platform.OS = nativeOs;
  });

  it('never shows on the native apps, whatever the browser would say', () => {
    Platform.OS = 'ios';
    fakeBrowser({ ua: IPHONE });
    startPwa();
    render(<InstallCard />);
    expect(screen.queryByTestId('install-card')).toBeNull();
  });

  it('renders nothing when the browser offers no install and this is not an iPhone', () => {
    fakeBrowser({});
    startPwa();
    render(<InstallCard />);
    expect(screen.queryByTestId('install-card')).toBeNull();
  });

  it('offers the install button when the browser provides its prompt', async () => {
    const browser = fakeBrowser({});
    startPwa();
    const prompt = jest.fn(async () => undefined);
    render(<InstallCard />);
    act(() =>
      browser.fire('beforeinstallprompt', {
        preventDefault: jest.fn(),
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      }),
    );
    fireEvent.press(await screen.findByTestId('install-button'));
    expect(prompt).toHaveBeenCalled();
    expect(screen.queryByTestId('install-card')).toBeNull();
  });

  it('explains the Share menu on iPhone, where no prompt exists', () => {
    fakeBrowser({ ua: IPHONE });
    startPwa();
    render(<InstallCard />);
    expect(screen.getByTestId('install-ios-guide')).toBeTruthy();
    expect(screen.getByText(/Sur l’écran d’accueil/)).toBeTruthy();
    expect(screen.queryByTestId('install-button')).toBeNull();
  });

  it('is hidden once the app runs from the home screen', () => {
    fakeBrowser({ ua: IPHONE, standalone: true });
    startPwa();
    render(<InstallCard />);
    expect(screen.queryByTestId('install-card')).toBeNull();
  });
});

describe('update notice', () => {
  const nativeOs = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'web';
  });
  afterEach(() => {
    Platform.OS = nativeOs;
  });

  it('appears when an update is waiting, and applies it on the button', async () => {
    const env = process.env as Record<string, string | undefined>;
    const before = env.NODE_ENV;
    env.NODE_ENV = 'production';
    try {
      const browser = fakeBrowser({});
      browser.registration.waiting = browser.worker;
      startPwa();
      render(<UpdateNotice />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      fireEvent.press(await screen.findByTestId('update-button'));
      expect(browser.worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    } finally {
      env.NODE_ENV = before;
    }
  });

  it('stays hidden until an update is waiting', () => {
    fakeBrowser({});
    startPwa();
    render(<UpdateNotice />);
    expect(screen.queryByTestId('update-notice')).toBeNull();
  });
});
