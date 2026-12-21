interface Rule { allow: boolean; pattern: string }
interface Group { agents: string[]; rules: Rule[] }

export interface RobotsVerdict { allowed: boolean; namedGroup: boolean }

function parseGroups(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (current && (key === 'allow' || key === 'disallow')) current.rules.push({ allow: key === 'allow', pattern: value });
  }
  return groups;
}

function toRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

// RFC 9309: the longest matching rule wins, and Allow wins a tie; an empty Disallow allows everything
function pathAllowed(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!rule.pattern || !toRegex(rule.pattern).test(path)) continue;
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) best = rule;
  }
  return best ? best.allow : true;
}

export function robotsVerdict(text: string, token: string, path: string): RobotsVerdict {
  const groups = parseGroups(text);
  const name = token.toLowerCase();
  const named = groups.filter((g) => g.agents.includes(name));
  const applying = named.length ? named : groups.filter((g) => g.agents.includes('*'));
  return { allowed: pathAllowed(applying.flatMap((g) => g.rules), path), namedGroup: named.length > 0 };
}
