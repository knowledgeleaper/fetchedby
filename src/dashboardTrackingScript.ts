import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const dashboardTrackingScript = readFileSync(fileURLToPath(new URL('./dashboardTracking.js', import.meta.url)), 'utf8');

export const dashboardTrackingVersion = createHash('sha256').update(dashboardTrackingScript).digest('hex').slice(0, 10);

export const dashboardAiCheckScript = readFileSync(fileURLToPath(new URL('./dashboardAiCheck.js', import.meta.url)), 'utf8');

export const dashboardAiCheckVersion = createHash('sha256').update(dashboardAiCheckScript).digest('hex').slice(0, 10);
