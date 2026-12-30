import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { checkFont } from '../src/core/fonts.js';
import { frameScreenshot } from '../src/core/framer.js';

let dir: string;
let input: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'appshots-title-'));
  input = join(dir, 'screen.png');
  await sharp({ create: { width: 500, height: 1000, channels: 3, background: '#000' } }).png().toFile(input);
});

afterAll(() => rm(dir, { recursive: true, force: true }));

function render(title: string, options = {}) {
  return frameScreenshot({
    input, device: 'iphone-6.9', title,
    options: { background: '#000', titleColor: '#fff', deviceFrame: false, shadow: false, ...options },
  });
}

it('keeps title letters apart with the default fonts, whichever one is installed', async () => {
  const title = 'nununu';
  const { data, info: { width, height, channels } } = await sharp(await render(title))
    .raw().toBuffer({ resolveWithObject: true });
  const isInk = (x: number) =>
    Array.from({ length: height }, (_, y) => data[(y * width + x) * channels]).some((v) => v > 128);
  const columns = Array.from({ length: width }, (_, x) => isInk(x));
  const letters = columns.filter((ink, x) => ink && !columns[x - 1]).length;
  expect(letters).toBe(title.length);
});

it('accepts double-quoted font names', async () => {
  const installed = checkFont('sans-serif')?.matched ?? 'Arial';
  await expect(render('Title', { fontFamily: `"${installed}", sans-serif` })).resolves.toBeInstanceOf(Buffer);
});
