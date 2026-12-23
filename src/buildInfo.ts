import { readFileSync } from 'node:fs';

export interface BuildInfo { version: string; updatedAt: string | null }

// Written by the deploy from git (the image has no .git); absent when running from a checkout
function readBuild(): BuildInfo {
  try {
    const raw = JSON.parse(readFileSync(new URL('./build.json', import.meta.url), 'utf8')) as Partial<BuildInfo>;
    return { version: String(raw.version ?? 'dev'), updatedAt: raw.updatedAt ?? null };
  } catch {
    return { version: 'dev', updatedAt: null };
  }
}

export const BUILD: BuildInfo = readBuild();

export const updatedLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
