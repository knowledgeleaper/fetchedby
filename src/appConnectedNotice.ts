import type { AnalyticsStore } from './db.ts';
import { e, emailPage, P, table } from './emailLayout.ts';
import { oauthClientsFor } from './oauthClients.ts';
import { reportMailer } from './reportMailer.ts';

// Sent only once an app finishes connecting, since directories register and leave by the dozen
export function notifyAppConnected(store: AnalyticsStore, publicUrl: string, clientId: string, userId: number): Promise<void> {
  const to = process.env.AGENTPULSE_NOTIFY_EMAIL?.trim();
  const mailer = reportMailer();
  const client = oauthClientsFor(store.db).get(clientId);
  if (!to || !mailer || !client) return Promise.resolve();
  const who = userId === 0 ? 'The operator token' : store.getUserById(userId)?.email ?? `User ${userId}`;
  let host = '';
  try {
    host = new URL(client.redirectUris[0]).hostname;
  } catch {}
  const rows: [string, string][] = [['App', client.name], ['Returns to', host], ['Account', who]];
  const subject = `App connected: ${client.name}`;
  const inner = `<p style="${P}"><b>${e(subject)}</b></p>
${table(['', ''], rows.map(([k, v]) => [e(k), e(v)]))}
<p style="${P}margin-top:18px;">Run <code>apps</code> on the server, or open the dashboard, to see every app and what it uses.</p>`;
  const text = [subject, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `${publicUrl}/`].join('\n');
  return mailer.send({ to, subject, html: emailPage(subject, inner, 'Sent to you as the FetchedBy operator, because AGENTPULSE_NOTIFY_EMAIL is set.'), text })
    .catch((err) => console.error(JSON.stringify({ app_notice_failed: clientId, error: err instanceof Error ? err.message : String(err) })));
}
