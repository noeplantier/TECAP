#!/usr/bin/env node
/**
 * Builds every web icon from the official logo (assets/brand/logotecap.jpeg), the same way each
 * time: `pnpm --filter @tecap/mobile run icons`. Nothing is drawn here; the logo is only scaled,
 * and for the maskable icon placed on its own background colour with room around it.
 *
 * Output (committed, copied as is by `expo export`): public/icons/*, public/apple-touch-icon.png,
 * public/favicon.ico, public/favicon-32.png. All of them are opaque PNGs (no alpha channel).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets/brand/logotecap.jpeg');
const publicDir = path.join(root, 'public');

/**
 * A maskable icon may be cut to a circle covering the central 80% of its side (radius 40%).
 * The logo's rounded frame reaches about 0.57 of its half-diagonal from the centre; at this scale
 * its outermost point stays inside that circle, so no mask ever cuts the logo.
 */
export const MASKABLE_SCALE = 0.64;

async function backgroundOf(image) {
  // The corners of the logo are its own background: take it from there rather than guessing.
  const { data } = await image
    .clone()
    .extract({ left: 0, top: 0, width: 8, height: 8 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let r = 0;
  let g = 0;
  let b = 0;
  const pixels = data.length / 3;
  for (let i = 0; i < data.length; i += 3) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return { r: Math.round(r / pixels), g: Math.round(g / pixels), b: Math.round(b / pixels) };
}

const png = (pipeline) => pipeline.removeAlpha().png({ compressionLevel: 9 }).toBuffer();

/** A .ico that holds PNG images, which every current browser reads. */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + images.length * 16;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size === 256 ? 0 : size, 0);
    entry.writeUInt8(size === 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

async function main() {
  const logo = sharp(source);
  const { width, height } = await logo.metadata();
  if (!width || width !== height || width < 1024) {
    throw new Error(`Le logo doit être carré et d'au moins 1024 px (reçu ${width}×${height}).`);
  }
  const background = await backgroundOf(logo);
  const square = (size) => logo.clone().resize(size, size, { fit: 'cover' });

  await mkdir(path.join(publicDir, 'icons'), { recursive: true });
  const files = {
    'icons/icon-192.png': await png(square(192)),
    'icons/icon-512.png': await png(square(512)),
    'apple-touch-icon.png': await png(square(180)),
    'favicon-32.png': await png(square(32)),
  };

  const inner = Math.round(512 * MASKABLE_SCALE);
  const mark = await logo.clone().resize(inner, inner, { fit: 'cover' }).png().toBuffer();
  files['icons/icon-maskable-512.png'] = await png(
    sharp({ create: { width: 512, height: 512, channels: 3, background } }).composite([
      { input: mark, gravity: 'centre' },
    ]),
  );

  files['favicon.ico'] = ico(
    await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(square(size)) }))),
  );

  for (const [name, data] of Object.entries(files)) {
    await writeFile(path.join(publicDir, name), data);
    console.log(`${name}  ${data.length} octets`);
  }
  console.log(`Fond du logo : rgb(${background.r}, ${background.g}, ${background.b})`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
