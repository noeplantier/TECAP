/** WCAG contrast of text on a background, for the design tokens (hex or rgba strings). */
type Rgba = { r: number; g: number; b: number; a: number };

export function parseColor(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const n = Number.parseInt(hex[1]!, 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(value.trim());
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1]!.split(',').map(Number);
    return { r: r!, g: g!, b: b!, a };
  }
  throw new Error(`Unsupported colour: ${value}`);
}

/** The opaque colour seen when `top` is painted over an opaque `under`. */
function over(top: Rgba, under: Rgba): Rgba {
  const mix = (t: number, u: number) => top.a * t + (1 - top.a) * u;
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a: 1 };
}

function luminance({ r, g, b }: Rgba): number {
  const channel = (value: number) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/**
 * Ratio between 1 and 21. Translucent colours are composited first: the background over `page`,
 * then the text over that background.
 */
export function contrastRatio(foreground: string, background: string, page = '#050505'): number {
  const back = over(parseColor(background), parseColor(page));
  const front = over(parseColor(foreground), back);
  const [light, dark] = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}
