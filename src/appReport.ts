import type { DatabaseSync } from 'node:sqlite';
import { appActivityFor } from './appActivity.ts';
import { oauthClientsFor } from './oauthClients.ts';
import { oauthGrantsFor } from './oauthGrants.ts';

export type AppStage = 'registered' | 'opened_approval' | 'approved' | 'connected' | 'in_use';

export const STAGE_LABELS: Record<AppStage, string> = {
  registered: 'Registered only',
  opened_approval: 'Opened the approval page',
  approved: 'Approved',
  connected: 'Connected',
  in_use: 'In use',
};

export interface AppRow {
  clientId: string;
  name: string;
  host: string;
  registeredAt: string;
  stage: AppStage;
  cancelled: boolean;
  registeredFrom: string | null;
  toolCalls: number;
  topTools: { tool: string; calls: number }[];
  lastSeen: string;
  accounts: string[];
}

interface ClientRow { client_id: string; name: string; redirect_uris: string; created_at: string; steps: string | null; last_at: string | null; live_tokens: number; first_detail: string | null }

const hostOf = (uris: string) => {
  try {
    return new URL((JSON.parse(uris) as string[])[0]).hostname;
  } catch {
    return '';
  }
};

function stageOf(steps: Set<string>, liveTokens: number): AppStage {
  if (steps.has('tool_call')) return 'in_use';
  if (steps.has('token_issued') || steps.has('refreshed') || steps.has('mcp_initialize') || liveTokens) return 'connected';
  if (steps.has('approved')) return 'approved';
  if (steps.has('consent_shown') || steps.has('cancelled')) return 'opened_approval';
  return 'registered';
}

// Every app that registered, newest first, with how far it got and what it used in the window
export function connectedApps(db: DatabaseSync, windowHours = 168): AppRow[] {
  oauthClientsFor(db);
  oauthGrantsFor(db);
  appActivityFor(db);
  const cutoff = new Date(Date.now() - windowHours * 3_600_000).toISOString();
  const clients = db.prepare(`
    SELECT c.client_id, c.name, c.redirect_uris, c.created_at,
      (SELECT group_concat(DISTINCT step) FROM app_activity a WHERE a.client_id = c.client_id) AS steps,
      (SELECT max(at) FROM app_activity a WHERE a.client_id = c.client_id) AS last_at,
      (SELECT count(*) FROM oauth_tokens t WHERE t.client_id = c.client_id) AS live_tokens,
      (SELECT detail FROM app_activity a WHERE a.client_id = c.client_id AND step = 'registered' LIMIT 1) AS first_detail
    FROM oauth_clients c ORDER BY c.created_at DESC`).all() as unknown as ClientRow[];
  const tools = db.prepare(`SELECT detail AS tool, count(*) AS calls FROM app_activity
    WHERE client_id = ? AND step = 'tool_call' AND at > ? GROUP BY detail ORDER BY calls DESC`);
  const accounts = db.prepare(`SELECT DISTINCT CASE WHEN a.user_id = 0 THEN 'operator token' ELSE u.email END AS who
    FROM app_activity a LEFT JOIN users u ON u.id = a.user_id WHERE a.client_id = ? AND a.user_id IS NOT NULL
    UNION SELECT CASE WHEN t.user_id = 0 THEN 'operator token' ELSE u.email END FROM oauth_tokens t LEFT JOIN users u ON u.id = t.user_id WHERE t.client_id = ?`);
  return clients.map((c) => {
    const steps = new Set((c.steps ?? '').split(',').filter(Boolean));
    const used = (tools.all(c.client_id, cutoff) as unknown as { tool: string; calls: number }[]).map((t) => ({ tool: t.tool, calls: Number(t.calls) }));
    return {
      clientId: c.client_id,
      name: c.name,
      host: hostOf(c.redirect_uris),
      registeredAt: c.created_at,
      stage: stageOf(steps, Number(c.live_tokens)),
      cancelled: steps.has('cancelled'),
      registeredFrom: c.first_detail,
      toolCalls: used.reduce((sum, t) => sum + t.calls, 0),
      topTools: used.slice(0, 3),
      lastSeen: c.last_at && c.last_at > c.created_at ? c.last_at : c.created_at,
      accounts: (accounts.all(c.client_id, c.client_id) as unknown as { who: string | null }[]).map((r) => r.who).filter((w): w is string => Boolean(w)),
    };
  });
}
