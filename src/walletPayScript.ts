import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const walletPayScript = readFileSync(fileURLToPath(new URL('./walletPay.js', import.meta.url)), 'utf8');

export const walletPayVersion = createHash('sha256').update(walletPayScript).digest('hex').slice(0, 10);
