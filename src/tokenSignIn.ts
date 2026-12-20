import type { AnalyticsStore } from './db.ts';
import { isPlaceholderEmail } from './placeholderEmail.ts';

export type SignInResult = { userId: number } | { status: number; error: string };

// An API token opens the dashboard only until the account has a password of its own; after that, email and password
export function signInWithToken(store: AnalyticsStore, token: string): SignInResult {
  const user = token.trim() ? store.getUserByApiToken(token.trim()) : null;
  if (!user) return { status: 401, error: "That API token wasn't recognised." };
  if (!isPlaceholderEmail(user.email)) return { status: 409, error: 'This account already has a password. Sign in with your email and password.' };
  return { userId: user.id };
}

export function needsPassword(email: string): boolean {
  return isPlaceholderEmail(email);
}

export function setFirstPassword(store: AnalyticsStore, userId: number, email: string, password: string): { ok: true } | { error: string } {
  const user = store.getUserById(userId);
  if (!user || !isPlaceholderEmail(user.email)) return { error: 'This account already has a password.' };
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 254) return { error: 'Enter your email address.' };
  if (password.length < 10) return { error: 'Use a password of at least 10 characters.' };
  if (store.emailInUse(clean)) return { error: 'That email already has an account. Use another.' };
  store.setUserCredentials(userId, clean, password);
  return { ok: true };
}
