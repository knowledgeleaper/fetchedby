import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Link-preview images for chat apps and social sites, served from /og/
const IMAGES: Record<string, Buffer> = {
  '/og/amibotornot.png': readFileSync(fileURLToPath(new URL('./og/amibotornot.png', import.meta.url))),
};

export const shareImage = (path: string): Buffer | undefined => IMAGES[path];
