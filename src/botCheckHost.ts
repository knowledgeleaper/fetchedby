export const BOT_CHECK_URL = 'https://amibotornot.com';
export const BOT_CHECK_PAGE_PATH = '/amibotornot';
export const WHOAMI_PATH = '/api/whoami';

// The API, the tracker and the files every host needs answer here; any other page lives on the main site
const STAYS = [/^\/api\//, /^\/tracker\.js$/, /^\/favicon\.ico$/, /^\/robots\.txt$/, /^\/og\//];

export type BotCheckRoute = { page: 'home' | 'llms' } | { redirect: string } | null;

export function botCheckHostsFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.AGENTPULSE_BOT_CHECK_HOSTS ?? 'amibotornot.com,www.amibotornot.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function botCheckRoute(method: string, host: string | undefined, path: string, search: string, publicUrl: string, hosts: string[]): BotCheckRoute {
  const name = (host ?? '').split(':')[0].toLowerCase();
  if (!hosts.includes(name) || STAYS.some((p) => p.test(path))) return null;
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (name.startsWith('www.')) return { redirect: `${BOT_CHECK_URL}${path}${search}` };
  if (path === '/') return { page: 'home' };
  if (path === '/llms.txt') return { page: 'llms' };
  return { redirect: `${publicUrl}${path}${search}` };
}
