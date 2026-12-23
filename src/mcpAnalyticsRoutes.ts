import type { IncomingMessage, ServerResponse } from 'node:http';
import { checkSource } from './aiCheckSource.ts';
import { notifyAdmin } from './adminNotifier.ts';
import type { Conversion } from './conversionTag.ts';
import type { AnalyticsStore } from './db.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import { MCP_ANALYTICS_PATH, renderMcpAnalyticsPage, type WaitlistState } from './mcpAnalyticsPage.ts';
import { mcpFunnel } from './mcpFunnel.ts';
import { mcpWaitlistFor } from './mcpWaitlist.ts';
import type { PublicPageLinks } from './publicPage.ts';
import { looksLikeEmail } from './reportSignup.ts';

export interface McpAnalyticsIo {
  store: AnalyticsStore;
  links: PublicPageLinks;
  publicUrl: string;
  headTags: (conversion?: Conversion) => string;
  ip: string;
  readBody: () => Promise<string>;
}

const perVisitor = new IngestRateLimit(1 / 60, 5);
const STATES = new Set<WaitlistState>(['joined', 'invalid', 'busy']);
const field = (value: string | null, max: number) => (value ?? '').trim().slice(0, max);

const redirect = (res: ServerResponse, state: WaitlistState) => {
  res.writeHead(303, { location: `${MCP_ANALYTICS_PATH}?waitlist=${state}`, 'cache-control': 'no-store' });
  res.end();
};

async function join(io: McpAnalyticsIo, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const form = new URLSearchParams(await io.readBody());
  // Bots fill every field, people never see this one; tell them it worked so they don't retry
  if (form.get('website')) return redirect(res, 'joined');
  const email = field(form.get('email'), 254).toLowerCase();
  if (!looksLikeEmail(email)) return redirect(res, 'invalid');
  if (perVisitor.take(io.ip, 1)) return redirect(res, 'busy');
  const entry = { email, server: field(form.get('server'), 300), note: field(form.get('note'), 1000), campaign: checkSource(req) };
  mcpWaitlistFor(io.store.db).join(entry);
  void notifyAdmin(io.publicUrl, { kind: 'waitlist', via: 'free', email, detail: [entry.server, entry.note].filter(Boolean).join(' · ') || undefined, referrer: entry.campaign });
  redirect(res, 'joined');
}

export async function mcpAnalyticsRoute(io: McpAnalyticsIo, req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
  if (pathname !== MCP_ANALYTICS_PATH) return false;
  if (req.method === 'POST') {
    await join(io, req, res);
    return true;
  }
  if (req.method !== 'GET') return false;
  const asked = new URL(req.url ?? '/', 'http://x').searchParams.get('waitlist') as WaitlistState;
  const state: WaitlistState = STATES.has(asked) ? asked : 'open';
  const lead: Conversion | undefined = state === 'joined' ? { name: 'lead', props: { via: 'mcp-waitlist' }, once: 'mcp-waitlist' } : undefined;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(renderMcpAnalyticsPage(mcpFunnel(io.store.db), state, io.links, io.headTags(lead)));
  return true;
}
