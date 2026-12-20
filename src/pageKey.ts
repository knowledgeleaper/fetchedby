// Ad and campaign tags make every click's address unique; they say how someone arrived, not which page they saw
const TRACKING_PARAM = /^(utm_[a-z_]+|rdt_cid|fbclid|gclid|gbraid|wbraid|dclid|msclkid|ttclid|twclid|li_fat_id|epik|igshid|srsltid|mc_cid|mc_eid|_hsenc|_hsmktg|ref)$/i;

const CLICK_ID_SOURCES: Array<[string, string]> = [
  ['rdt_cid', 'reddit'], ['fbclid', 'facebook'], ['gclid', 'google'], ['gbraid', 'google'], ['wbraid', 'google'],
  ['msclkid', 'bing'], ['ttclid', 'tiktok'], ['twclid', 'x'], ['li_fat_id', 'linkedin'],
];

export interface PageKey { page: string; source?: string }

export function pageKey(path: string): PageKey {
  const at = path.indexOf('?');
  if (at < 0) return { page: path };
  const params = new URLSearchParams(path.slice(at + 1));
  const kept = new URLSearchParams();
  let tagged = false;
  for (const [k, v] of params) {
    if (TRACKING_PARAM.test(k)) tagged = true;
    else kept.append(k, v);
  }
  const rest = kept.toString();
  const page = path.slice(0, at) + (rest ? `?${rest}` : '');
  if (!tagged) return { page };
  const source = params.get('utm_source')?.trim().toLowerCase().slice(0, 30) || CLICK_ID_SOURCES.find(([k]) => params.has(k))?.[1] || params.get('ref')?.trim().toLowerCase().slice(0, 30) || 'tagged link';
  return { page, source };
}
