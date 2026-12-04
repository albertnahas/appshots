import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { frameScreenshot } from '../src/core/framer.js';

const devices = [
  ['iphone-6.3', 'portrait', 1206, 2622],
  ['android-phone', 'portrait', 1080, 1920],
  ['android-tablet-7', 'portrait', 1200, 1920],
  ['ipad-13', 'landscape', 2752, 2064],
] as const;

it.each([
  ['iphone-6.3', 'portrait', 1206, 2622],
  ['ipad-13', 'landscape', 2752, 2064],
] as const)('renders %s with a neutral frame and preserves the input proportions', async (device, orientation, width, height) => {
  const dir = await mkdtemp(join(tmpdir(), 'appshots-frame-device-'));
  try {
    const input = join(dir, 'screen.png');
    const [w, h] = orientation === 'portrait' ? [500, 1000] : [1000, 500];
    await sharp({ create: { width: w, height: h, channels: 3, background: '#00ff00' } }).png().toFile(input);
    const output = await frameScreenshot({ input, device, orientation, options: { shadow: false, neutralFrame: true } });
    const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([width, height, 3]);
    const isScreen = (x: number, y: number) => {
      const i = (y * width + x) * 3;
      return data[i] === 0 && data[i + 1] === 255 && data[i + 2] === 0;
    };
    const screenW = Array.from({ length: width }, (_, x) => x).filter((x) => isScreen(x, height / 2)).length;
    const screenH = Array.from({ length: height }, (_, y) => y).filter((y) => isScreen(width / 2, y)).length;
    expect(screenW).toBeGreaterThan(0);
    expect(Math.abs(screenH - screenW * h / w)).toBeLessThan(2);
    expect(isScreen(width / 2, 0)).toBe(false);
    expect(isScreen(width / 2, height - 1)).toBe(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it.each(devices.flatMap((row) => (['top', 'bottom'] as const).map((position) => [...row, position] as const)))(
  '%s %s (%ix%i) centers the text at the %s', async (device, orientation, expectedWidth, expectedHeight, textPosition) => {
  const dir = await mkdtemp(join(tmpdir(), 'appshots-frame-text-'));
  try {
    const input = join(dir, 'screen.png');
    await sharp({ create: { width: expectedWidth, height: expectedHeight, channels: 3, background: '#00ff00' } }).png().toFile(input);
    const options = {
      background: '#ff00ff', frameColor: 'white', shadow: false, textPosition,
      titleColor: '#ffff00', subtitleColor: '#ffff00',
    };
    const base = { input, device, orientation, options } as const;
    const withText = await frameScreenshot({ ...base, title: 'Solar charging', subtitle: 'First line\nSecond line' });
    const { data, info: { width, height } } = await sharp(withText).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([width, height]).toEqual([expectedWidth, expectedHeight]);

    const deviceRows = Array.from({ length: height }, (_, y) => y).filter((y) => {
      const i = (y * width + width / 2) * 3;
      return data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
    });
    const textRows = new Set<number>();
    for (let i = 0; i < data.length; i += 3) {
      if (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 0) {
        textRows.add(Math.floor(i / 3 / width));
      }
    }
    expect(textRows.size).toBeGreaterThan(0);
    expect(deviceRows.length).toBeGreaterThan(0);
    const start = textPosition === 'top' ? 0 : deviceRows.at(-1)! + 1;
    const end = textPosition === 'top' ? deviceRows[0] : height;
    const firstText = Math.min(...textRows);
    const lastText = Math.max(...textRows) + 1;
    expect(firstText).toBeGreaterThan(start);
    expect(lastText).toBeLessThan(end);
    expect(Math.abs((firstText - start) - (end - lastText))).toBeLessThan(8);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});