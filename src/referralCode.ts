import type { IncomingMessage } from 'node:http';
import { parseCookies } from './auth.ts';

export const REF_COOKIE = 'fb_ref';
export const REF_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{1,31}$/;
const COOKIE_DAYS = 90;

export function normaliseRefCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return REF_CODE_PATTERN.test(code) ? code : '';
}

export const refFromCookie = (req: IncomingMessage): string => normaliseRefCode(parseCookies(req)[REF_COOKIE]);

// What the visitor typed wins over the cookie, so a friend's code given in person still counts
export const chosenRef = (typed: unknown, req: IncomingMessage): string => normaliseRefCode(typed) || refFromCookie(req);

export function refCookie(code: string, secure: boolean): string {
  return `${REF_COOKIE}=${code}; Path=/; Max-Age=${COOKIE_DAYS * 86_400}; SameSite=Lax${secure ? '; Secure' : ''}`;
}
