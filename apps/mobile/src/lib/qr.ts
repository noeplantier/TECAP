import { create, toDataURL } from 'qrcode';
import { colors } from '../theme';

/**
 * QR codes for the printed supports. High error correction (30 % of the code can be damaged or
 * covered, for a coaster that was wet or a sticker that was scratched) and the standard quiet
 * zone of four modules, so a phone finds the code on any background.
 */
export const QR_LEVEL = 'H';
export const QR_MARGIN = 4;
/** Width of the PNG export: sharp at 300 dpi up to about 17 cm. */
export const PNG_WIDTH = 2048;

const CODE = /^[0-9a-f]{12}$/;

/**
 * The public address the QR codes point to, from EXPO_PUBLIC_QR_BASE_URL. There is no fallback:
 * a code printed with the address of a preview site would send customers nowhere once that site
 * is gone. https only (plain http for a local test).
 */
export function resolveQrBase(value: string | undefined): string | null {
  const text = (value ?? '').trim().replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  if (url.pathname !== '/' || url.search || url.hash || url.username) return null;
  return url.origin;
}

export const qrBase = resolveQrBase(process.env.EXPO_PUBLIC_QR_BASE_URL);

/** What a printed code opens: the landing page of the code. */
export function qrUrl(base: string, code: string): string {
  if (!CODE.test(code)) throw new Error('Code QR invalide.');
  return `${base.replace(/\/+$/, '')}/j/${code}`;
}

export type QrOptions = { margin?: number; dark?: string; light?: string };

/** The modules of the code, row by row: true is dark. */
export function qrMatrix(url: string): boolean[][] {
  const { modules } = create(url, { errorCorrectionLevel: QR_LEVEL });
  const rows: boolean[][] = [];
  for (let row = 0; row < modules.size; row += 1) {
    const line: boolean[] = [];
    for (let col = 0; col < modules.size; col += 1) line.push(Boolean(modules.get(row, col)));
    rows.push(line);
  }
  return rows;
}

/** Horizontal runs of dark modules: what both the SVG and the on-screen preview draw. */
export function qrRuns(url: string): { row: number; col: number; length: number }[] {
  const runs: { row: number; col: number; length: number }[] = [];
  qrMatrix(url).forEach((line, row) => {
    let start = -1;
    line.forEach((dark, col) => {
      if (dark && start === -1) start = col;
      if ((!dark || col === line.length - 1) && start !== -1) {
        runs.push({ row, col: start, length: (dark ? col + 1 : col) - start });
        start = -1;
      }
    });
  });
  return runs;
}

export function qrSize(url: string): number {
  return qrMatrix(url).length;
}

/**
 * The code as a vector image: a light square with its quiet zone, and the dark modules as one
 * path. Scales to any size without blur, so it is the file to give a printer.
 */
export function qrSvg(url: string, options: QrOptions = {}): string {
  const margin = options.margin ?? QR_MARGIN;
  const dark = options.dark ?? colors.canvas;
  const light = options.light ?? colors.ivory;
  const size = qrSize(url) + margin * 2;
  const path = qrRuns(url)
    .map(({ row, col, length }) => `M${col + margin} ${row + margin}h${length}v1h-${length}z`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="QR code TÉCAP">` +
    `<rect width="${size}" height="${size}" fill="${light}"/>` +
    `<path d="${path}" fill="${dark}"/></svg>`
  );
}

/** The code as a PNG data URL, `PNG_WIDTH` pixels wide, with the same level and quiet zone. */
export function qrPng(url: string, width = PNG_WIDTH): Promise<string> {
  return toDataURL(url, {
    errorCorrectionLevel: QR_LEVEL,
    margin: QR_MARGIN,
    width,
    color: { dark: colors.canvas, light: colors.ivory },
  });
}

export function qrFileName(
  venueSlug: string,
  support: string,
  code: string,
  extension: 'svg' | 'png',
): string {
  return `tecap-qr-${venueSlug}-${support}-${code}.${extension}`;
}
