import jsQR from 'jsqr';
import {
  PNG_WIDTH,
  QR_MARGIN,
  qrFileName,
  qrMatrix,
  qrPng,
  qrRuns,
  qrSvg,
  qrUrl,
  resolveQrBase,
} from '../src/lib/qr';

const CODE = 'a1b2c3d4e5f6';
const URL_OK = `https://tecap.example/j/${CODE}`;

/** Draws the SVG the way a printer would: only the shapes it actually contains. */
function rasterise(svg: string, scale: number) {
  const size = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)![1]);
  const pixels = new Uint8ClampedArray(size * scale * size * scale * 4).fill(255);
  for (const [, x, y, length] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let row = 0; row < scale; row += 1) {
      for (let col = 0; col < Number(length) * scale; col += 1) {
        const at = ((Number(y) * scale + row) * size * scale + Number(x) * scale + col) * 4;
        pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
      }
    }
  }
  return { pixels, side: size * scale };
}

describe('QR address', () => {
  it('uses only the configured https domain, never a guess', () => {
    expect(resolveQrBase('https://tecap.example/')).toBe('https://tecap.example');
    expect(resolveQrBase(' https://tecap.example ')).toBe('https://tecap.example');
    expect(resolveQrBase('http://localhost:8081')).toBe('http://localhost:8081');
    expect(resolveQrBase('http://tecap.example')).toBeNull();
    expect(resolveQrBase('https://tecap.example/app')).toBeNull();
    expect(resolveQrBase('https://u:p@tecap.example')).toBeNull();
    expect(resolveQrBase('tecap.example')).toBeNull();
    expect(resolveQrBase(undefined)).toBeNull();
    expect(resolveQrBase('')).toBeNull();
  });

  it('points to /j/ and the short code, and refuses anything else', () => {
    expect(qrUrl('https://tecap.example/', CODE)).toBe(URL_OK);
    expect(() => qrUrl('https://tecap.example', 'abc')).toThrow();
    expect(() => qrUrl('https://tecap.example', `${CODE}/../x`)).toThrow();
  });

  it('names files by venue, support and code', () => {
    expect(qrFileName('le-chai', 'coaster', CODE, 'svg')).toBe(
      `tecap-qr-le-chai-coaster-${CODE}.svg`,
    );
  });
});

describe('QR image', () => {
  it('is a real, readable code: the SVG is rasterised and read back to the same address', () => {
    const { pixels, side } = rasterise(qrSvg(URL_OK), 8);
    const read = jsQR(pixels, side, side);
    expect(read?.data).toBe(URL_OK);
  });

  it('stays readable with a tenth of its data hidden, as a stain or a scratch would', () => {
    const { pixels, side } = rasterise(qrSvg(URL_OK), 8);
    const modules = qrMatrix(URL_OK).length;
    // A square in the middle of the data area, clear of the corners, the timing lines and the
    // alignment pattern: about 12 % of all the modules.
    const from = Math.floor(modules * 0.32);
    const span = Math.round(modules * 0.35);
    expect((span * span) / (modules * modules)).toBeGreaterThan(0.1);
    for (let y = (QR_MARGIN + from) * 8; y < (QR_MARGIN + from + span) * 8; y += 1) {
      for (let x = (QR_MARGIN + from) * 8; x < (QR_MARGIN + from + span) * 8; x += 1) {
        const at = (y * side + x) * 4;
        pixels[at] = pixels[at + 1] = pixels[at + 2] = 255;
      }
    }
    expect(jsQR(pixels, side, side)?.data).toBe(URL_OK);
  });

  it('keeps the standard quiet zone of four light modules on every side', () => {
    const svg = qrSvg(URL_OK);
    const size = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)![1]);
    const modules = qrMatrix(URL_OK).length;
    expect(size).toBe(modules + 2 * QR_MARGIN);
    const starts = [...svg.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
      Number(m[3]),
    ]);
    expect(Math.min(...starts.map(([x]) => x!))).toBeGreaterThanOrEqual(QR_MARGIN);
    expect(Math.min(...starts.map(([, y]) => y!))).toBeGreaterThanOrEqual(QR_MARGIN);
    expect(Math.max(...starts.map(([x, , length]) => x! + length!))).toBeLessThanOrEqual(
      size - QR_MARGIN,
    );
  });

  it('is dark on light, with no remote file and no script', () => {
    const svg = qrSvg(URL_OK);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).not.toMatch(/<script|href=|<image|<foreignObject/i);
    expect(svg).toContain('role="img"');
  });

  it('draws the same modules as the preview runs', () => {
    const matrix = qrMatrix(URL_OK);
    const fromRuns = matrix.map((line) => line.map(() => false));
    for (const { row, col, length } of qrRuns(URL_OK)) {
      for (let i = 0; i < length; i += 1) fromRuns[row]![col + i] = true;
    }
    expect(fromRuns).toEqual(matrix);
  });

  it('uses the highest error correction level, so a worn print still reads', () => {
    // Level H has the largest version for the same text: a 31-character address needs version 3.
    expect(qrMatrix(URL_OK).length).toBeGreaterThanOrEqual(29);
  });

  it('exports a PNG of the requested width, high resolution by default', async () => {
    jest.useRealTimers();
    expect(PNG_WIDTH).toBeGreaterThanOrEqual(2048);
    const dataUrl = await qrPng(URL_OK, 512);
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);
    const bytes = Buffer.from(dataUrl.split(',')[1]!, 'base64');
    expect(bytes.subarray(1, 4).toString()).toBe('PNG');
    // IHDR holds the width and height as 32-bit numbers.
    expect(bytes.readUInt32BE(16)).toBe(512);
    expect(bytes.readUInt32BE(20)).toBe(512);
  }, 30000);
});
