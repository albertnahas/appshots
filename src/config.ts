import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createJiti } from 'jiti';
import * as appshots from './index.js';
import { configSchema, type AppShotsConfig } from './types.js';

const CONFIG_FILES = [
  'appshots.config.ts',
  'appshots.config.js',
  'appshots.config.mjs',
  'appshots.config.json',
];

export async function loadConfig(
  explicitPath?: string
): Promise<AppShotsConfig | null> {
  const cwd = process.cwd();

  if (explicitPath) {
    const fullPath = resolve(cwd, explicitPath);
    if (!existsSync(fullPath)) return null;
    return parseConfigFile(fullPath);
  }

  for (const file of CONFIG_FILES) {
    const fullPath = resolve(cwd, file);
    if (existsSync(fullPath)) {
      return parseConfigFile(fullPath);
    }
  }

  return null;
}

async function parseConfigFile(filePath: string): Promise<AppShotsConfig> {
  if (filePath.endsWith('.json')) {
    const raw = readFileSync(filePath, 'utf-8');
    return configSchema.parse(JSON.parse(raw));
  }

  // Under npx, configs can't resolve 'appshots' from the user's folder, so provide it ourselves
  const jiti = createJiti(import.meta.url, { virtualModules: { appshots } });
  const raw = await jiti.import(filePath, { default: true });
  return configSchema.parse(raw);
}

export function defineConfig(config: Partial<AppShotsConfig>): AppShotsConfig {
  return configSchema.parse(config);
}
