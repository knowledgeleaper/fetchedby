// Ad networks add their own click ID to the landing URL, and their apps often send no referrer, so the ID names the source
const CLICK_ID_SOURCES: Array<[string, string]> = [
  ['rdt_cid', 'reddit'], ['fbclid', 'facebook'], ['gclid', 'google'], ['gbraid', 'google'], ['wbraid', 'google'],
  ['msclkid', 'bing'], ['ttclid', 'tiktok'], ['twclid', 'x'], ['li_fat_id', 'linkedin'],
];

export const CLICK_ID_PARAMS = CLICK_ID_SOURCES.map(([id]) => id);

export const clickIdSource = (params: URLSearchParams) => CLICK_ID_SOURCES.find(([id]) => params.has(id))?.[1];

// The same rule over stored paths, so page views recorded before a tag was read still get their source
export const CLICK_ID_SOURCE_SQL = `CASE ${CLICK_ID_SOURCES.map(([id, source]) => `WHEN instr(path, '?${id}=') > 0 OR instr(path, '&${id}=') > 0 THEN '${source}'`).join(' ')} END`;
