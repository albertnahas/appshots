import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { build } from 'tsup';
import { afterAll, beforeAll, expect, it } from 'vitest';

let dir: string;

beforeAll(async () => {
  dir = mkdtempSync(join(process.cwd(), 'node_modules', '.appshots-cli-test-'));
  await build({
    config: false,
    entry: ['src/cli.ts'],
    format: ['esm'],
    outDir: dir,
    outExtension: () => ({ js: '.mjs' }),
    silent: true,
  });
  await sharp({ create: { width: 800, height: 600, channels: 3, background: '#fff' } })
    .png()
    .toFile(join(dir, 'screen.png'));
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

function render(name: string, config: object, flags: string[] = []) {
  const output = join(dir, name);
  const configPath = join(dir, `${name}.json`);
  writeFileSync(configPath, JSON.stringify({ output, ...config }));
  execFileSync(process.execPath, [
    join(dir, 'cli.mjs'), 'frame', join(dir, 'screen.png'),
    '--config', configPath, '--device', 'android-tablet-7', '--title', 'Tablet', ...flags,
  ], { stdio: 'pipe' });
  return join(output, 'screen-android-tablet-7.png');
}

it('renders in landscape when orientation is only set in the config', async () => {
  const image = render('landscape', { orientation: 'landscape' });
  expect(await sharp(image).metadata()).toMatchObject({ width: 1920, height: 1200 });
});

it('honors the configured text position when no CLI override is given', async () => {
  const configured = render('top-config', { frame: { textPosition: 'top' } });
  const explicit = render('top-cli', {}, ['--text-position', 'top']);
  expect((await sharp(configured).raw().toBuffer()).equals(await sharp(explicit).raw().toBuffer())).toBe(true);
});

it('lets explicit CLI flags override the config', async () => {
  const overridden = render('override', {
    orientation: 'landscape', frame: { textPosition: 'top' },
  }, ['--no-landscape', '--text-position', 'bottom']);
  const defaults = render('defaults', {});
  expect(await sharp(overridden).metadata()).toMatchObject({ width: 1200, height: 1920 });
  expect((await sharp(overridden).raw().toBuffer()).equals(await sharp(defaults).raw().toBuffer())).toBe(true);
});
