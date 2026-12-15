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
