import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { frameScreenshot } from '../src/core/framer.js';

it.each(['top', 'bottom'] as const)('centers the iPhone text block at the %s', async (textPosition) => {
  const dir = await mkdtemp(join(tmpdir(), 'appshots-iphone-'));
  try {
    const input = join(dir, 'screen.png');
    await sharp({ create: { width: 1206, height: 2622, channels: 3, background: '#00ff00' } }).png().toFile(input);
    const options = {
      background: '#ff00ff', shadow: false, textPosition,
      titleColor: '#ffff00', subtitleColor: '#ffff00',
    };
    const base = { input, device: 'iphone-6.3', options } as const;
    const withText = await frameScreenshot({ ...base, title: 'Solar charging', subtitle: 'First line\nSecond line' });
    const withoutText = await frameScreenshot(base);
    const { data, info: { width, height } } = await sharp(withText).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const original = await sharp(withoutText).removeAlpha().raw().toBuffer();
    expect([width, height]).toEqual([1206, 2622]);

    const deviceRows = Array.from({ length: height }, (_, y) => y).filter((y) => {
      const i = (y * width + width / 2) * 3;
      return original[i] < 250 || original[i + 1] > 5 || original[i + 2] < 250;
    });
    const textRows = new Set<number>();
    for (let i = 0; i < data.length; i += 3) {
      if (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 0) {
        textRows.add(Math.floor(i / 3 / width));
      }
    }
    expect(textRows.size).toBeGreaterThan(0);
    const start = textPosition === 'top' ? 0 : deviceRows.at(-1)! + 1;
    const end = textPosition === 'top' ? deviceRows[0] : height;
    const firstText = Math.min(...textRows);
    const lastText = Math.max(...textRows) + 1;
    expect(Math.abs((firstText - start) - (end - lastText))).toBeLessThan(8);
    const screenRows = (pixels: Buffer) => Array.from({ length: height }, (_, y) => y).filter((y) => {
      const i = (y * width + width / 2) * 3;
      return pixels[i] < 5 && pixels[i + 1] > 250 && pixels[i + 2] < 5;
    });
    expect(screenRows(original).length).toBeGreaterThan(0);
    expect(screenRows(data)).toEqual(screenRows(original));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});