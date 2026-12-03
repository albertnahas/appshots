import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { frameScreenshot } from '../src/core/framer.js';

it.each([
  ['android-tablet-7', 'top', 1200, 1920],
  ['android-tablet-7', 'bottom', 1200, 1920],
  ['android-tablet-10', 'top', 1600, 2560],
  ['android-tablet-10', 'bottom', 1600, 2560],
  ['android-tablet-7', 'top', 1920, 1200],
  ['android-tablet-10', 'bottom', 2560, 1600],
  ['ipad-13', 'top', 2752, 2064],
  ['ipad-13', 'bottom', 2752, 2064],
] as const)('%s fits the full screen and leaves space for %s text', async (device, textPosition, width, height) => {
  const dir = await mkdtemp(join(tmpdir(), 'appshots-tablet-'));
  try {
    const input = join(dir, 'screen.png');
    const landscape = width > height;
    const source = await sharp(Buffer.from(`<svg width="720" height="960">
      <rect width="720" height="960" fill="#00ff00"/>
      <rect width="72" height="960" fill="#ff0000"/>
      <rect x="648" width="72" height="960" fill="#ff0000"/>
      <rect width="720" height="96" fill="#0000ff"/>
      <rect y="864" width="720" height="96" fill="#0000ff"/>
    </svg>`)).png().toBuffer();
    await sharp(source).rotate(landscape ? 90 : 0).toFile(input);

    const png = await frameScreenshot({ input, device, orientation: landscape ? 'landscape' : 'portrait', title: 'Tablet', subtitle: 'First line\nSecond line', options: {
      background: '#ff00ff', shadow: false, textPosition,
      titleColor: '#ffff00', subtitleColor: '#ffff00',
    } });
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([width, height]);
    const pixel = (x: number, y: number) => data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3).toString('hex');
    const rows = Array.from({ length: height }, (_, y) => pixel(width / 2, y));
    const topBottomColor = landscape ? 'ff0000' : '0000ff';
    const sideColor = landscape ? '0000ff' : 'ff0000';
    const screenTop = rows.indexOf(topBottomColor);
    const screenBottom = rows.lastIndexOf(topBottomColor);
    expect(screenTop).toBeGreaterThan(height * 0.035);
    expect(screenBottom).toBeLessThan(height * 0.965);
    const textRows = new Set<number>();
    for (let i = 0; i < data.length; i += 3) {
      if (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 0) {
        textRows.add(Math.floor(i / 3 / width));
      }
    }
    expect(textRows.size).toBeGreaterThan(0);
    if (textPosition === 'top') {
      expect(Math.max(...textRows)).toBeLessThan(screenTop - height * 0.04);
    } else {
      expect(Math.min(...textRows)).toBeGreaterThan(screenBottom + height * 0.04);
    }
    const middle = Math.round((screenTop + screenBottom) / 2);
    const edgePixels = Array.from({ length: width }, (_, x) => pixel(x, middle));
    expect(edgePixels.indexOf(sideColor)).toBeGreaterThan(0);
    expect(edgePixels.lastIndexOf(sideColor)).toBeGreaterThan(width / 2);
    if (landscape) expect(screenBottom - screenTop).toBeGreaterThan(height * 0.6);
    const gapStart = textPosition === 'top' ? screenTop - 70 : screenBottom + 20;
    expect(rows.slice(gapStart, gapStart + 50)).toContain('ff00ff');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});