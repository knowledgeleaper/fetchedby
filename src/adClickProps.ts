// Meta matches a server event to its ad click only with the browser's user agent, so keep it on landings that carry
// an fbclid and nowhere else
const USER_AGENT_PARAMS = ['fbclid'];

const AD_CLICK_PARAMS = ['rdt_cid', 'fbclid'];

// optOut: the visitor sent Global Privacy Control or the site is in privacy mode, so the ad click is never reported
export function adClickProps(path: string | undefined, userAgent: string | undefined, optOut = false): Record<string, string | boolean> {
  const query = path?.split('?')[1];
  if (!query) return {};
  const params = new URLSearchParams(query);
  if (optOut) return AD_CLICK_PARAMS.some((p) => params.has(p)) ? { ad_opt_out: true } : {};
  if (!userAgent) return {};
  return USER_AGENT_PARAMS.some((p) => params.has(p)) ? { click_user_agent: userAgent.slice(0, 512) } : {};
}
