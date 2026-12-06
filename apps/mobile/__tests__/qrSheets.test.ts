import { BRAND } from '../src/lib/brand';
import { qrSvg } from '../src/lib/qr';
import { downloadDataUrl, downloadSvg, printHtml, canExportFiles } from '../src/lib/qrExport';
import {
  buildSheetHtml,
  MIN_QR_MM,
  shortUrl,
  supportLabel,
  supportSpec,
  SUPPORTS,
} from '../src/lib/qrSheets';

const CODE = 'a1b2c3d4e5f6';
const URL_OK = `https://tecap.example/j/${CODE}`;
const sheet = (support: (typeof SUPPORTS)[number]['key'], venueName = 'Le Chai') =>
  buildSheetHtml({ support, venueName, url: URL_OK, code: CODE, svg: qrSvg(URL_OK) });

describe('print supports', () => {
  it('cover the six supports of the database, each with a readable size', () => {
    expect(SUPPORTS.map((s) => s.key).sort()).toEqual(
      ['coaster', 'plaque', 'poster', 'stand', 'sticker', 'table'].sort(),
    );
    for (const spec of SUPPORTS) {
      expect(spec.qrMm).toBeGreaterThanOrEqual(MIN_QR_MM);
      expect(spec.qrMm).toBeLessThan(Math.min(spec.widthMm, spec.heightMm));
    }
  });

  it('keeps the code inside the round coaster', () => {
    const coaster = supportSpec('coaster');
    const halfDiagonal = (coaster.qrMm * Math.SQRT2) / 2;
    expect(halfDiagonal).toBeLessThan(coaster.widthMm / 2);
  });

  it('has a French label for each, and falls back to the key', () => {
    expect(supportLabel('coaster')).toBe('Sous-bock');
    expect(supportLabel('other')).toBe('other');
  });
});

describe('print sheet', () => {
  it.each(SUPPORTS.map((s) => s.key))(
    '%s: page sized to the support, code and address printed',
    (key) => {
      const spec = supportSpec(key);
      const html = sheet(key);
      expect(html).toContain(`size: ${spec.widthMm}mm ${spec.heightMm}mm`);
      expect(html).toContain('<svg xmlns=');
      expect(html).toContain(`tecap.example/j/${CODE}`);
      expect(html).toContain(BRAND.tagline);
      expect(html).toContain('print-color-adjust: exact');
    },
  );

  it('shows the three steps where there is room, and not on a coaster or a sticker', () => {
    expect(sheet('poster')).toContain(
      '<p class="steps"><span>Scanne</span><span>Inscris-toi</span><span>Rejoins</span></p>',
    );
    expect(sheet('coaster')).not.toContain('class="steps"');
    expect(sheet('sticker')).not.toContain('class="steps"');
  });

  it('writes the venue name as text, never as markup', () => {
    const html = sheet('stand', '<img src=x onerror=alert(1)> & "Bar"');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Bar&quot;');
  });

  it('loads nothing from the network and draws no logo of its own', () => {
    const html = sheet('poster');
    expect(html).not.toMatch(/<link|<script|@import|url\(/i);
    expect(html).not.toMatch(/<img/);
    expect(html).toContain('class="word"');
  });

  it('uses the official logo only when one is handed in', () => {
    const html = buildSheetHtml({
      support: 'poster',
      venueName: 'Le Chai',
      url: URL_OK,
      code: CODE,
      svg: qrSvg(URL_OK),
      logoSrc: 'data:image/png;base64,AAAA',
    });
    expect(html).toContain('<img class="logo" src="data:image/png;base64,AAAA"');
    expect(html).not.toContain('class="word"');
  });

  it('prints the address without its scheme', () => {
    expect(shortUrl(URL_OK)).toBe(`tecap.example/j/${CODE}`);
  });
});

describe('export outside a browser', () => {
  it('says it cannot, instead of pretending to save', () => {
    expect(canExportFiles()).toBe(false);
    expect(downloadSvg('a.svg', '<svg/>')).toBe(false);
    expect(downloadDataUrl('a.png', 'data:image/png;base64,AAAA')).toBe(false);
    expect(printHtml('<p/>')).toBe(false);
  });
});
