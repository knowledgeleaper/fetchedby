import type { IncomingMessage } from 'node:http';

// A signed-in browser only changes things from this site's own pages; JSON bodies also keep plain cross-site forms out
export function fromOwnPage(req: IncomingMessage): boolean {
  const site = req.headers['sec-fetch-site'];
  return (!site || site === 'same-origin' || site === 'none') && String(req.headers['content-type'] ?? '').includes('application/json');
}
