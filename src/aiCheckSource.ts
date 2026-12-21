import type { IncomingMessage } from 'node:http';

const OWN_HOSTS = new Set(['fetchedby.com', 'www.fetchedby.com', 'useagentpulse.com']);

function campaignIn(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, 'http://x');
    const campaign = url.searchParams.get('utm_campaign');
    if (campaign) return campaign;
    return url.host !== 'x' && !OWN_HOSTS.has(url.hostname) ? url.hostname : null;
  } catch {
    return null;
  }
}

// The check form submits back to /check, so an ad's utm_campaign survives only in the Referer of that submission
export function checkSource(req: IncomingMessage): string | null {
  const referer = typeof req.headers?.referer === 'string' ? req.headers.referer : undefined;
  return campaignIn(req.url) ?? campaignIn(referer);
}
