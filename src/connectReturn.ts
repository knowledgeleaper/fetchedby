// Only ever send a new trial back to this site's own approval page, never to an address taken from the link
export function connectReturnPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 4000) return undefined;
  let url: URL;
  try {
    url = new URL(value, 'https://fetchedby.invalid');
  } catch {
    return undefined;
  }
  if (url.origin !== 'https://fetchedby.invalid' || url.pathname !== '/oauth/authorize' || !url.search) return undefined;
  return `${url.pathname}${url.search}`;
}

export const authorizePath = (params: Record<string, string>) => `/oauth/authorize?${new URLSearchParams(params)}`;

export const connectClientId = (connect: string) => new URLSearchParams(connect.split('?')[1] ?? '').get('client_id') ?? '';
