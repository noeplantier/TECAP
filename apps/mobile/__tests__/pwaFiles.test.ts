/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { colors } from '../src/theme';

const root = path.resolve(__dirname, '..');
const pub = (file: string) => path.join(root, 'public', file);
const text = (file: string) => readFileSync(pub(file), 'utf8');

type Icon = { src: string; sizes: string; type: string; purpose?: string };
const manifest = JSON.parse(text('manifest.webmanifest')) as Record<string, unknown> & {
  icons: Icon[];
};

/** Width, height and colour type read from the PNG header. Colour type 2 = RGB, 6 = RGB + alpha. */
function pngInfo(file: string) {
  const data = readFileSync(pub(file));
  expect(data.subarray(1, 4).toString()).toBe('PNG');
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data[25] };
}

describe('web app manifest', () => {
  it('is a valid installable manifest: name, start, scope, standalone, French, dark', () => {
    expect(manifest).toMatchObject({
      name: 'TÉCAP',
      short_name: 'TÉCAP',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      lang: 'fr',
    });
    expect(typeof manifest.description).toBe('string');
    expect((manifest.short_name as string).length).toBeLessThanOrEqual(12);
  });

  it('uses the app’s own dark canvas for the theme and the splash background', () => {
    expect(manifest.theme_color).toBe(colors.canvas.toLowerCase());
    expect(manifest.background_color).toBe(colors.canvas.toLowerCase());
  });

  it('lists 192 and 512 icons for any use and a separate 512 maskable one', () => {
    const find = (purpose: string, sizes: string) =>
      manifest.icons.find((icon) => icon.purpose === purpose && icon.sizes === sizes);
    expect(find('any', '192x192')?.src).toBe('/icons/icon-192.png');
    expect(find('any', '512x512')?.src).toBe('/icons/icon-512.png');
    expect(find('maskable', '512x512')?.src).toBe('/icons/icon-maskable-512.png');
    // "any maskable" in one entry is discouraged: the two roles use different artwork.
    expect(manifest.icons.some((icon) => /\bany\b.*\bmaskable\b/.test(icon.purpose ?? ''))).toBe(
      false,
    );
  });

  it('points only at files that exist, with the size they announce, opaque', () => {
    for (const icon of manifest.icons) {
      const [w, h] = icon.sizes.split('x').map(Number);
      const info = pngInfo(icon.src.replace(/^\//, ''));
      expect({ w: info.width, h: info.height }).toEqual({ w, h });
      expect(info.colorType).toBe(2);
    }
  });

  it('declares no screenshot, since none has been taken', () => {
    expect(manifest.screenshots).toBeUndefined();
  });
});

describe('icons', () => {
  it('has an opaque 180 apple-touch-icon and a 32 favicon', () => {
    expect(pngInfo('apple-touch-icon.png')).toMatchObject({
      width: 180,
      height: 180,
      colorType: 2,
    });
    expect(pngInfo('favicon-32.png')).toMatchObject({ width: 32, height: 32, colorType: 2 });
  });

  it('has a favicon.ico holding 16, 32 and 48 images', () => {
    const ico = readFileSync(pub('favicon.ico'));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16]);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it('keeps everything of the maskable icon inside the circle a mask may leave visible', async () => {
    // A mask can cut the icon to a circle of 80% of its side. Every pixel outside that circle must
    // be plain background, so nothing of the logo can ever be cropped.
    const { data, info } = await sharp(pub('icons/icon-maskable-512.png'))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const corner = [data[0], data[1], data[2]];
    const radius = info.width * 0.4;
    const centre = info.width / 2;
    let outsideNotBackground = 0;
    let insideNotBackground = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const at = (y * info.width + x) * info.channels;
        const differs = [0, 1, 2].some((c) => Math.abs(data[at + c]! - corner[c]!) > 3);
        const outside = Math.hypot(x + 0.5 - centre, y + 0.5 - centre) > radius;
        if (differs && outside) outsideNotBackground++;
        if (differs && !outside) insideNotBackground++;
      }
    }
    expect(outsideNotBackground).toBe(0);
    expect(insideNotBackground).toBeGreaterThan(10_000); // the logo really is there
  });
});

describe('page shell', () => {
  const html = text('index.html');
  it('links the manifest and every icon', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('href="/favicon.ico"');
    expect(html).toContain('href="/favicon-32.png"');
  });
  it('sets the theme colour, the iOS standalone meta tags and the full-screen viewport', () => {
    expect(html).toContain(`name="theme-color" content="${colors.canvas.toLowerCase()}"`);
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="mobile-web-app-capable" content="yes"');
    expect(html).toContain('viewport-fit=cover');
  });
  it('pads the safe areas and keeps Expo’s placeholders', () => {
    expect(html).toContain('env(safe-area-inset-top)');
    expect(html).toContain('env(safe-area-inset-bottom)');
    expect(html).toContain('%LANG_ISO_CODE%');
    expect(html).toContain('%WEB_TITLE%');
  });
});

describe('offline page', () => {
  it('is self-contained: no script, no external file but the precached icon', () => {
    const html = text('offline.html');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toContain('/icons/icon-192.png');
    expect(html).toContain('lang="fr"');
  });
});

describe('Netlify', () => {
  const toml = readFileSync(path.resolve(root, '../../netlify.toml'), 'utf8');
  const block = (target: string) => {
    const start = toml.indexOf(`for = "${target}"`);
    expect(start).toBeGreaterThan(-1);
    return toml.slice(
      start,
      toml.indexOf('[[headers]]', start) === -1 ? undefined : toml.indexOf('[[headers]]', start),
    );
  };
  it('never serves the service worker, the page or the offline page stale', () => {
    expect(block('/sw.js')).toContain('no-cache');
    expect(block('/sw.js')).toContain('Service-Worker-Allowed = "/"');
    expect(block('/index.html')).toContain('no-cache');
    expect(block('/offline.html')).toContain('no-cache');
  });
  it('serves the manifest with its own media type', () => {
    expect(block('/manifest.webmanifest')).toContain('application/manifest+json');
  });
  it('caches hashed bundles for a year and keeps the single-page fallback last', () => {
    expect(block('/_expo/static/*')).toContain('immutable');
    expect(toml).toMatch(/from = "\/\*"\s+to = "\/index.html"\s+status = 200/);
  });
});
