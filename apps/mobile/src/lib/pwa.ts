/**
 * What the installable web app needs from the browser: register the service worker, notice that
 * a new version is waiting, offer the install prompt. Every function does nothing outside a
 * browser, so the native apps and the tests are never affected.
 */

export type PwaState = {
  /** The browser offered its install prompt and it can be shown now. */
  canInstall: boolean;
  /** Opened from the home screen: nothing to install. */
  standalone: boolean;
  /** iPhone or iPad: no install prompt exists, the person must use the Share menu. */
  ios: boolean;
  /** A new version is installed and waits for the person to switch to it. */
  updateReady: boolean;
};

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/** The worker is registered only on a secure (https) production build that supports it. */
export function canRegisterServiceWorker(env: {
  production: boolean;
  protocol: string;
  hasServiceWorker: boolean;
}): boolean {
  return env.production && env.protocol === 'https:' && env.hasServiceWorker;
}

/** iPhone and iPad, including iPadOS that announces itself as a Mac with a touch screen. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

let state: PwaState = { canInstall: false, standalone: false, ios: false, updateReady: false };
let deferredPrompt: InstallPrompt | null = null;
let waitingWorker: ServiceWorker | null = null;
let started = false;
const listeners = new Set<() => void>();

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getPwaState = (): PwaState => state;
export function subscribePwa(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

function watchRegistration(registration: ServiceWorkerRegistration) {
  const announce = () => {
    // Only an update: on the very first install there is no controller and nothing to switch.
    if (registration.waiting && navigator.serviceWorker.controller) {
      waitingWorker = registration.waiting;
      set({ updateReady: true });
    }
  };
  announce();
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'installed') announce();
    });
  });
}

/** Starts listening and registers the worker when allowed. Safe to call more than once. */
export function startPwa(): void {
  if (started || typeof window === 'undefined' || typeof document === 'undefined') return;
  started = true;
  set({
    standalone: detectStandalone(),
    ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0),
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the browser's mini-bar away: the person installs from our own button.
    event.preventDefault();
    deferredPrompt = event as InstallPrompt;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    set({ canInstall: false, standalone: true });
  });

  if (
    canRegisterServiceWorker({
      production: process.env.NODE_ENV === 'production',
      protocol: window.location.protocol,
      hasServiceWorker: 'serviceWorker' in navigator,
    })
  ) {
    const register = () =>
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then(watchRegistration)
        // A failure is not worth bothering anyone: the app simply works without the worker.
        .catch(() => undefined);
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
}

/** Shows the browser's install prompt. Returns whether the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const prompt = deferredPrompt;
  if (!prompt) return false;
  deferredPrompt = null;
  set({ canInstall: false });
  await prompt.prompt();
  return (await prompt.userChoice).outcome === 'accepted';
}

/** Switches to the waiting version and reloads once it has taken over. */
export function applyUpdate(): void {
  if (!waitingWorker) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
    once: true,
  });
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

/** Test helper: forget everything. */
export function resetPwaForTests(): void {
  state = { canInstall: false, standalone: false, ios: false, updateReady: false };
  deferredPrompt = null;
  waitingWorker = null;
  started = false;
  listeners.clear();
}
