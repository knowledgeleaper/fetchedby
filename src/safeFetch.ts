import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';

export interface FetchedPage { status: number; url: string; headers: Record<string, string>; body: string; error?: string }

export type PageFetcher = (url: string, userAgent: string) => Promise<FetchedPage>;

const PRIVATE = new BlockList();
for (const cidr of ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.168.0.0/16', '198.18.0.0/15', '224.0.0.0/3']) {
  const [net, bits] = cidr.split('/');
  PRIVATE.addSubnet(net, Number(bits), 'ipv4');
}
// IPv4-mapped IPv6 addresses (::ffff:a.b.c.d) are already matched by the IPv4 ranges above
for (const cidr of ['::/127', '64:ff9b::/96', 'fc00::/7', 'fe80::/10', 'ff00::/8']) {
  const [net, bits] = cidr.split('/');
  PRIVATE.addSubnet(net, Number(bits), 'ipv6');
}

export const isPrivateAddress = (address: string) => {
  const family = isIP(address);
  return family === 0 || PRIVATE.check(address, family === 4 ? 'ipv4' : 'ipv6');
};

const MAX_BYTES = 600_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;
const KEPT_HEADERS = ['content-type', 'server', 'cf-mitigated', 'x-robots-tag', 'location'];

// Addresses get pasted from Markdown and chat, so quotes, backticks and brackets around them are dropped
const WRAPPING = /^[\s`'"<([]+|[\s`'">)\],.;]+$/g;
const HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function publicUrl(input: string): URL | null {
  const address = input.replace(WRAPPING, '');
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) ? isPrivateAddress(host) : !HOSTNAME.test(host)) return null;
  return url;
}

// Resolves through DNS and refuses private addresses at connect time, so a hostname can't be pointed at the server's own network
function guardedLookup(hostname: string, options: { family?: number; all?: boolean }, callback: (...args: unknown[]) => void): void {
  dnsLookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses: LookupAddress[]) => {
    if (err) return callback(err);
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) return callback(Object.assign(new Error('private address'), { code: 'EPRIVATE' }));
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

function getOnce(url: URL, userAgent: string): Promise<{ res: IncomingMessage; body: string }> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(url, { method: 'GET', lookup: guardedLookup as never, timeout: TIMEOUT_MS, headers: { 'user-agent': userAgent, accept: 'text/html,text/plain,*/*;q=0.8', 'x-fetchedby-check': 'https://fetchedby.com/check' } }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size <= MAX_BYTES) chunks.push(chunk);
        else res.destroy();
      });
      res.on('close', () => resolve({ res, body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', () => resolve({ res, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });
}

export const safeFetch: PageFetcher = async (input, userAgent) => {
  let url = publicUrl(input);
  for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
    try {
      const { res, body } = await getOnce(url, userAgent);
      const headers = Object.fromEntries(KEPT_HEADERS.filter((h) => typeof res.headers[h] === 'string').map((h) => [h, String(res.headers[h])]));
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && headers.location) {
        url = publicUrl(new URL(headers.location, url).toString());
        continue;
      }
      return { status, url: url.toString(), headers, body };
    } catch (err) {
      return { status: 0, url: url.toString(), headers: {}, body: '', error: String((err as { code?: string }).code ?? (err as Error).message) };
    }
  }
  return { status: 0, url: input, headers: {}, body: '', error: url ? 'too many redirects' : 'not a public web address' };
};
