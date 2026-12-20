import { parseSelector } from './selectorMatch.ts';

export const RULE_KINDS = ['click', 'submit', 'page', 'scroll', 'time'] as const;
export type RuleKind = typeof RULE_KINDS[number];

// A rule names something visitors do. It only describes what to look for in events already recorded, so it can't
// read what people type or run anything on the page
export interface TrackingRuleInput {
  name: string;
  kind: RuleKind;
  page?: string;
  selector?: string;
  text?: string;
  target?: string;
  threshold?: number;
}

export type ParsedRule = Required<Pick<TrackingRuleInput, 'name' | 'kind' | 'page'>> & Omit<TrackingRuleInput, 'name' | 'kind' | 'page'>;

const PAGE_PATTERN = /^(\*|\/[\w\-./*~%]{0,199})$/;
const PLAIN_TEXT = /^[^<>\u0000-\u001f]{1,80}$/;

const clean = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ') : undefined);

export function parseTrackingRule(raw: Partial<Record<keyof TrackingRuleInput, unknown>>): { rule: ParsedRule } | { error: string } {
  const name = clean(raw.name);
  if (!name || name.length > 60 || !PLAIN_TEXT.test(name)) return { error: 'name must be 1 to 60 characters of plain text' };
  const kind = RULE_KINDS.find((k) => k === raw.kind);
  if (!kind) return { error: `kind must be one of ${RULE_KINDS.join(', ')}` };
  const page = clean(raw.page) ?? '*';
  if (!PAGE_PATTERN.test(page)) return { error: 'page must be * or a path starting with /, where * matches anything, e.g. /pricing or /blog/*' };
  const selector = clean(raw.selector);
  if (selector && !parseSelector(selector)) return { error: 'selector must be up to 4 parts of tag, #id and .class, e.g. a.btn-primary or section#hero > button' };
  const text = clean(raw.text);
  if (text && !PLAIN_TEXT.test(text)) return { error: 'text must be up to 80 characters of plain text' };
  const target = clean(raw.target);
  if (target && !/^[^\s<>]{1,200}$/.test(target)) return { error: 'target must be a link address or pattern, e.g. /signup or calendly.com/*' };
  const threshold = raw.threshold === undefined ? undefined : Number(raw.threshold);
  // Each * becomes a wildcard when matching; a handful is plenty and keeps matching fast
  if ([page, text, target].some((p) => (p?.split('*').length ?? 1) - 1 > 4)) return { error: 'use at most four * in a pattern' };

  if (kind === 'click' && !selector && !text && !target) return { error: 'a click rule needs a selector, the element text or the link target' };
  if (kind === 'page' && page === '*') return { error: 'a page rule needs a page, e.g. /thank-you' };
  if (kind === 'scroll' && !(Number.isInteger(threshold) && threshold! >= 1 && threshold! <= 100)) return { error: 'a scroll rule needs threshold: the percent of the page seen, 1 to 100' };
  if (kind === 'time' && !(Number.isInteger(threshold) && threshold! >= 1 && threshold! <= 3600)) return { error: 'a time rule needs threshold: seconds on the page, 1 to 3600' };
  return { rule: { name, kind, page, selector, text, target, threshold: kind === 'scroll' || kind === 'time' ? threshold : undefined } };
}
