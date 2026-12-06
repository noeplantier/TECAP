import type { QrSupport } from '@tecap/supabase-types';
import { BRAND } from './brand';
import { colors } from '../theme';

/**
 * Printable sheets, one per kind of support. Sizes are starting points to confirm with the
 * printer; the code is never smaller than `MIN_QR_MM`, below which phones struggle to read it.
 */
export const MIN_QR_MM = 25;

export type SupportSpec = {
  key: QrSupport;
  label: string;
  widthMm: number;
  heightMm: number;
  /** Side of the code, quiet zone included. */
  qrMm: number;
  round?: boolean;
  /** The three steps are left out where there is no room for them. */
  steps: boolean;
};

export const SUPPORTS: readonly SupportSpec[] = [
  {
    key: 'coaster',
    label: 'Sous-bock',
    widthMm: 95,
    heightMm: 95,
    qrMm: 46,
    round: true,
    steps: false,
  },
  { key: 'stand', label: 'Chevalet de table', widthMm: 105, heightMm: 148, qrMm: 62, steps: true },
  { key: 'poster', label: 'Affiche A4', widthMm: 210, heightMm: 297, qrMm: 120, steps: true },
  { key: 'table', label: 'Plaquette de table', widthMm: 100, heightMm: 150, qrMm: 60, steps: true },
  {
    key: 'plaque',
    label: 'Plaque de comptoir',
    widthMm: 150,
    heightMm: 100,
    qrMm: 58,
    steps: true,
  },
  { key: 'sticker', label: 'Autocollant', widthMm: 60, heightMm: 60, qrMm: 36, steps: false },
];

export function supportSpec(key: QrSupport): SupportSpec {
  const spec = SUPPORTS.find((support) => support.key === key);
  if (!spec) throw new Error('Support inconnu.');
  return spec;
}

export function supportLabel(key: string): string {
  return SUPPORTS.find((support) => support.key === key)?.label ?? key;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The address without its scheme, as read under the code: "tecap.example/j/a1b2c3d4e5f6". */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

/**
 * A complete HTML page, sized to the support, ready to print or to save as PDF. Only the venue
 * name is free text, and it is escaped. No remote file is loaded: the sheet works offline, and
 * the logo is used only when one is handed in (none is drawn or invented here).
 */
export function buildSheetHtml(input: {
  support: QrSupport;
  venueName: string;
  url: string;
  code: string;
  svg: string;
  /** Data URI of the official logo, when the file is in the repository. */
  logoSrc?: string | null;
}): string {
  const spec = supportSpec(input.support);
  const unit = Math.min(spec.widthMm, spec.heightMm) / 20;
  const mark = input.logoSrc
    ? `<img class="logo" src="${escapeHtml(input.logoSrc)}" alt="${BRAND.name}">`
    : `<div class="word">TÉ<span>CAP</span></div>`;
  const steps = spec.steps
    ? `<p class="steps"><span>Scanne</span><span>Inscris-toi</span><span>Rejoins</span></p>`
    : '';
  const landscape = spec.widthMm > spec.heightMm;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>TÉCAP — ${escapeHtml(spec.label)} — ${escapeHtml(input.venueName)}</title>
<style>
@page { size: ${spec.widthMm}mm ${spec.heightMm}mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: ${colors.canvas}; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: ${colors.text}; }
.sheet { width: ${spec.widthMm}mm; height: ${spec.heightMm}mm; overflow: hidden;
  background: ${colors.canvas}; display: flex; align-items: center; justify-content: center;
  flex-direction: ${landscape ? 'row' : 'column'}; gap: ${unit * 0.6}mm; text-align: center;
  padding: ${unit}mm; ${spec.round ? 'border-radius: 50%;' : ''} }
.copy { display: flex; flex-direction: column; align-items: center; gap: ${unit * 0.3}mm; }
.word { font-size: ${unit * 1.6}mm; font-weight: 900; letter-spacing: ${unit * 0.12}mm; }
.word span { color: ${colors.gold}; }
.logo { height: ${unit * 2}mm; }
.tag { margin: 0; font-size: ${unit * 0.7}mm; color: ${colors.mutedStrong}; }
.qr { width: ${spec.qrMm}mm; height: ${spec.qrMm}mm; background: ${colors.ivory};
  border-radius: ${unit * 0.4}mm; overflow: hidden; flex: none; }
.qr svg { display: block; width: 100%; height: 100%; }
.steps { margin: 0; font-size: ${unit * 0.8}mm; font-weight: 800; color: ${colors.gold}; }
.steps span + span::before { content: ' · '; }
${landscape ? '.steps span { display: block; } .steps span + span::before { content: none; }' : ''}
.venue { margin: 0; font-size: ${unit * 0.8}mm; font-weight: 800; }
.url { margin: 0; font-size: ${unit * 0.55}mm; color: ${colors.mutedStrong}; word-break: break-all; }
</style>
</head>
<body>
<main class="sheet">
  <div class="copy">${mark}<p class="tag">${escapeHtml(BRAND.tagline)}</p></div>
  <div class="qr">${input.svg}</div>
  <div class="copy">${steps}<p class="venue">${escapeHtml(input.venueName)}</p><p class="url">${escapeHtml(shortUrl(input.url))}</p></div>
</main>
</body>
</html>`;
}
