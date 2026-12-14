import type { DatabaseSync } from 'node:sqlite';
import { connectedApps, STAGE_LABELS } from './appReport.ts';

export const APP_COMMANDS = ['apps'];

export function runAppCommand(db: DatabaseSync, flag: (name: string) => string | undefined): number {
  const days = Number(flag('--days') ?? '7') || 7;
  const apps = connectedApps(db, days * 24);
  if (!apps.length) {
    console.log('No apps have registered yet.');
    return 0;
  }
  for (const a of apps) {
    console.log(`${a.name}  (${a.host || 'no host'})  ${STAGE_LABELS[a.stage]}${a.cancelled ? ', cancelled once' : ''}`);
    console.log(`  registered ${a.registeredAt.slice(0, 16).replace('T', ' ')} UTC, last seen ${a.lastSeen.slice(0, 16).replace('T', ' ')} UTC`);
    if (a.registeredFrom) console.log(`  from: ${a.registeredFrom}`);
    if (a.accounts.length) console.log(`  accounts: ${a.accounts.join(', ')}`);
    if (a.toolCalls) console.log(`  tool calls in ${days}d: ${a.toolCalls} (${a.topTools.map((t) => `${t.tool} ${t.calls}`).join(', ')})`);
  }
  return 0;
}
