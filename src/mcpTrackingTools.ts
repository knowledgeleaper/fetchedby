import type { AnalyticsStore } from './db.ts';
import { listClickables } from './clickables.ts';
import type { McpScope } from './mcpScope.ts';
import { engagedAdClicks } from './engagedAdClicks.ts';
import { siteGoalsFor } from './siteGoal.ts';
import { parseTrackingRule, RULE_KINDS } from './trackingRule.ts';
import { ruleMatches, summarizeMatches } from './trackingRuleMatches.ts';
import { trackingRulesFor } from './trackingRuleStore.ts';

const SITE = { type: 'string', description: 'From list_sites; optional when you can read only one site' };
const WINDOW = { type: 'number', default: 168, description: 'Hours of history to look at, up to 2160 (90 days)' };
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const RULE_PROPERTIES = {
  name: { type: 'string', description: 'What to call it, e.g. "Book demo"' },
  kind: { type: 'string', enum: [...RULE_KINDS], description: 'click: a click on an element or link; submit: a form sent; page: reaching a page; scroll: seeing at least threshold percent of a page; time: at least threshold seconds on a page' },
  page: { type: 'string', description: 'Which pages: * for all, a path such as /pricing, or a pattern such as /blog/*' },
  selector: { type: 'string', description: 'click/submit: the element, as tag, #id and .class parts, e.g. a.btn-primary or #hero button. Use a selector list_clickables showed' },
  text: { type: 'string', description: 'click/submit: the element\'s text or label; * matches anything, e.g. Book*' },
  target: { type: 'string', description: 'click/submit: where the link or form goes, e.g. /signup or calendly.com/*' },
  threshold: { type: 'number', description: 'scroll: percent of the page seen, 1-100; time: seconds on the page, 1-3600' },
};

export const TRACKING_READ_TOOLS = [
  {
    name: 'list_clickables',
    annotations: { title: 'List what visitors click', ...READ },
    description: 'What visitors clicked and sent on a site, grouped by element: its kind, text, selector, link target, page, how far down the page it sits (percent), and how many people and agents used it. Use it to choose what a tracking rule should count.',
    inputSchema: { type: 'object', properties: { siteId: SITE, page: { type: 'string', description: 'Only this page or pattern, e.g. /pricing or /blog/*' }, windowHours: WINDOW } },
  },
  {
    name: 'list_tracking_rules',
    annotations: { title: 'List tracking rules', ...READ },
    description: 'The tracking rules a site has, each with how many people did it in the window, in how many sessions, and the share of people\'s sessions. includeRemoved adds removed rules, with who removed them, for undoing.',
    inputSchema: { type: 'object', properties: { siteId: SITE, windowHours: WINDOW, includeRemoved: { type: 'boolean', default: false } } },
  },
  {
    name: 'preview_tracking_rule',
    annotations: { title: 'Preview a tracking rule', ...READ },
    description: 'Check a tracking rule against the site\'s recorded visits without saving it: how many people and agents it would have counted, the share of sessions, and recent examples. Preview before add_tracking_rule.',
    inputSchema: { type: 'object', properties: { siteId: SITE, windowHours: WINDOW, ...RULE_PROPERTIES }, required: ['name', 'kind'] },
  },
];

export const TRACKING_WRITE_TOOLS = [
  {
    name: 'add_tracking_rule',
    annotations: { title: 'Add a tracking rule', ...WRITE },
    description: 'Save a tracking rule so FetchedBy counts it from now on, and for past visits too. It only describes what to look for in visits already recorded: nothing on the site changes and nothing typed is ever read. Returns the rule and what it counted over the window.',
    inputSchema: { type: 'object', properties: { siteId: SITE, windowHours: WINDOW, ...RULE_PROPERTIES }, required: ['name', 'kind'] },
  },
  {
    name: 'remove_tracking_rule',
    annotations: { title: 'Remove a tracking rule', ...WRITE, idempotentHint: true },
    description: 'Stop using a tracking rule. It stays in the history with who removed it, and restore_tracking_rule brings it back.',
    inputSchema: { type: 'object', properties: { siteId: SITE, id: { type: 'number', description: 'From list_tracking_rules' } }, required: ['id'] },
  },
  {
    name: 'set_goal',
    annotations: { title: 'Set the ad feedback goal', ...WRITE, idempotentHint: true },
    description: 'Choose which tracking rule counts as an engaged visit for ad click feedback: an ad click is reported to Reddit or Meta only when the same visitor then did what the rule describes. Without a goal, scrolling, opening another page or using anything on it counts. Pass clear: true to go back to that. Returns how many ad clicks in the last 6 days would count under the goal and under the default, per network.',
    inputSchema: { type: 'object', properties: { siteId: SITE, id: { type: 'number', description: 'The rule\'s id, from list_tracking_rules' }, clear: { type: 'boolean', description: 'Remove the goal and use the default' } } },
  },
  {
    name: 'restore_tracking_rule',
    annotations: { title: 'Restore a tracking rule', ...WRITE },
    description: 'Bring back a removed tracking rule. list_tracking_rules with includeRemoved shows removed rules and their ids.',
    inputSchema: { type: 'object', properties: { siteId: SITE, id: { type: 'number', description: 'From list_tracking_rules with includeRemoved' } }, required: ['id'] },
  },
];

export const TRACKING_TOOL_NAMES = new Set([...TRACKING_READ_TOOLS, ...TRACKING_WRITE_TOOLS].map((t) => t.name));
const WRITE_NAMES = new Set(TRACKING_WRITE_TOOLS.map((t) => t.name));

const windowSince = (args: Record<string, unknown>) => {
  const hours = typeof args.windowHours === 'number' && args.windowHours > 0 ? Math.min(args.windowHours, 2160) : 168;
  return { hours, since: new Date(Date.now() - hours * 3600_000).toISOString() };
};

function parsedRule(args: Record<string, unknown>) {
  const out = parseTrackingRule(args);
  if ('error' in out) throw new Error(out.error);
  return out.rule;
}

// The site has already been checked readable; writes also need the connection's tracking permission
export function callTrackingTool(store: AnalyticsStore, scope: McpScope, name: string, siteId: string, args: Record<string, unknown>): unknown {
  if (WRITE_NAMES.has(name)) {
    if (!scope.trackingEditor) throw new Error('This connection can read analytics but not change tracking. Reconnect and tick "Also let it change what FetchedBy tracks", or use an API token.');
    scope.trackingEditor.assertEditable(siteId);
  }
  const rules = trackingRulesFor(store.db);
  const { hours, since } = windowSince(args);
  const summary = (rule: Parameters<typeof ruleMatches>[2]) => summarizeMatches(store.db, siteId, since, ruleMatches(store.db, siteId, rule, since));

  if (name === 'list_clickables') {
    return { siteId, windowHours: hours, clickables: listClickables(store.db, siteId, since, typeof args.page === 'string' ? args.page : undefined) };
  }
  if (name === 'list_tracking_rules') {
    const list = rules.list(siteId, { includeRemoved: args.includeRemoved === true });
    return { siteId, windowHours: hours, goal: goalState(store, siteId), rules: list.map((r) => ({ ...r, ...(r.removedAt ? {} : { counted: summary(r) }) })) };
  }
  if (name === 'preview_tracking_rule') {
    const rule = parsedRule(args);
    const matches = ruleMatches(store.db, siteId, rule, since);
    const examples = matches.slice(-5).reverse().map((m) => ({ at: m.at, page: m.path, visitor: m.actorType }));
    return { siteId, windowHours: hours, rule, counted: summarizeMatches(store.db, siteId, since, matches), recentExamples: examples };
  }
  if (name === 'add_tracking_rule') {
    const added = rules.add(siteId, parsedRule(args), scope.trackingEditor!.actor);
    if ('error' in added) throw new Error(added.error);
    return { siteId, windowHours: hours, rule: added, counted: summary(added) };
  }
  if (name === 'set_goal') return setGoal(store, scope, siteId, args);
  const id = Number(args.id);
  if (!Number.isInteger(id)) throw new Error('id is required: the rule\'s id from list_tracking_rules');
  if (name === 'remove_tracking_rule') {
    if (!rules.remove(siteId, id, scope.trackingEditor!.actor)) throw new Error(`No active rule ${id} on site '${siteId}'.`);
    return { siteId, removed: id, note: 'Kept in the history; restore_tracking_rule brings it back.' };
  }
  const restored = rules.restore(siteId, id);
  if ('error' in restored) throw new Error(restored.error);
  return { siteId, rule: restored, counted: summary(restored) };
}

// Click IDs of the networks ad click feedback can report to
const AD_CLICK_IDS = [['reddit', 'rdt_cid'], ['meta', 'fbclid']] as const;
const FEEDBACK_LOOKBACK_MS = 6 * 86_400_000;

// Per network: ad clicks of the last 6 days that count as engaged now, and that would under the default definition
export function goalComparison(store: AnalyticsStore, siteId: string) {
  const since = new Date(Date.now() - FEEDBACK_LOOKBACK_MS).toISOString();
  return AD_CLICK_IDS.map(([network, param]) => ({
    network,
    countedNow: engagedAdClicks(store.db, siteId, since, param).length,
    countedByDefault: engagedAdClicks(store.db, siteId, since, param, null).length,
  }));
}

export function goalState(store: AnalyticsStore, siteId: string) {
  const goals = siteGoalsFor(store.db);
  const goal = goals.get(siteId);
  if (!goal) return { engagedVisit: 'default: scrolled, opened another page, or used something on it' };
  const rule = goals.activeRule(siteId);
  return rule
    ? { engagedVisit: `goal: ${rule.name}`, ruleId: rule.id, setAt: goal.setAt, setBy: goal.setBy }
    : { engagedVisit: 'default, because the goal\'s rule was removed', ruleId: goal.ruleId, setAt: goal.setAt, setBy: goal.setBy };
}

function setGoal(store: AnalyticsStore, scope: McpScope, siteId: string, args: Record<string, unknown>) {
  const goals = siteGoalsFor(store.db);
  if (args.clear === true) {
    goals.clear(siteId);
  } else {
    const id = Number(args.id);
    const rule = Number.isInteger(id) ? trackingRulesFor(store.db).get(siteId, id) : undefined;
    if (!rule || rule.removedAt) throw new Error('id must be an active rule\'s id from list_tracking_rules, or pass clear: true');
    goals.set(siteId, id, scope.trackingEditor!.actor);
  }
  const rule = goals.activeRule(siteId);
  return {
    siteId, goal: goalState(store, siteId), last6Days: goalComparison(store, siteId),
    note: rule ? 'From now on only ad clicks that reach this goal are reported. Clicks already reported stay reported.' : 'Ad clicks are reported using the default definition.',
  };
}
