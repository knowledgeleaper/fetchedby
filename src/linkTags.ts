import { CLICK_ID_PARAMS } from './adClickIds.ts';
import { campaignTag, sourceTag } from './trafficSources.ts';

function queryParam(path: string | undefined, name: string): string | undefined {
  const query = path?.split('?')[1];
  const value = query ? new URLSearchParams(query).get(name)?.trim().toLowerCase().slice(0, 64) : undefined;
  return value || undefined;
}

export const mediumTag = (path: string | undefined) => queryParam(path, 'utm_medium');
export const contentTag = (path: string | undefined) => queryParam(path, 'utm_content');

export function linkTagProps(path: string | undefined): Record<string, string> {
  const tags = { source_tag: sourceTag(path), campaign: campaignTag(path), medium: mediumTag(path), content: contentTag(path) };
  return Object.fromEntries(Object.entries(tags).filter(([, v]) => v)) as Record<string, string>;
}

const TAG_PARAMS = new Set(['utm', 'ref', 'source', ...CLICK_ID_PARAMS]);

// A page with a fixed tracker path still needs its link tags, or shared links lose their source
export function pathWithLinkTags(path: string, url: string | undefined): string {
  const query = url?.split('?')[1];
  if (!query) return path;
  const kept = [...new URLSearchParams(query)].filter(([name]) => name.startsWith('utm_') || TAG_PARAMS.has(name));
  return kept.length ? `${path}?${new URLSearchParams(kept)}` : path;
}
