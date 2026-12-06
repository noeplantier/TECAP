/**
 * Saving and printing, on the web only: the admin tools run in the browser. Everything else
 * answers `false` instead of pretending.
 */
export function canExportFiles(): boolean {
  return typeof document !== 'undefined' && typeof window !== 'undefined';
}

function save(filename: string, href: string): boolean {
  if (!canExportFiles()) return false;
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

export function downloadSvg(filename: string, svg: string): boolean {
  if (!canExportFiles()) return false;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const saved = save(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return saved;
}

export function downloadDataUrl(filename: string, dataUrl: string): boolean {
  return save(filename, dataUrl);
}

/** Opens the sheet in its own tab and starts printing once it has loaded. */
export function printHtml(html: string): boolean {
  if (!canExportFiles()) return false;
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
  return true;
}
