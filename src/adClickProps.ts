// Meta matches a server event to its ad click only with the browser's user agent, so keep it on landings that carry
// an fbclid and nowhere else
const USER_AGENT_PARAMS = ['fbclid'];

export function adClickProps(path: string | undefined, userAgent: string | undefined): Record<string, string> {
  const query = path?.split('?')[1];
  if (!query || !userAgent) return {};
  const params = new URLSearchParams(query);
  return USER_AGENT_PARAMS.some((p) => params.has(p)) ? { click_user_agent: userAgent.slice(0, 512) } : {};
}
