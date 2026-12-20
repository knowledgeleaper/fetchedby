// Rules are matched against the short element path the tracker records, e.g. "section#hero > div.cta > a.btn.btn-primary",
// so only the plain tag, #id and .class parts of CSS are understood
interface Compound { tag?: string; id?: string; classes: string[] }

const COMPOUND = /^([a-z][a-z0-9]*)?((?:[#.][A-Za-z_][\w-]*)*)$/i;

function parseCompound(text: string): Compound | undefined {
  const m = COMPOUND.exec(text);
  if (!m || !text) return undefined;
  const parts = m[2].match(/[#.][^#.]+/g) ?? [];
  const ids = parts.filter((p) => p[0] === '#');
  if (ids.length > 1) return undefined;
  return { tag: m[1]?.toLowerCase(), id: ids[0]?.slice(1), classes: parts.filter((p) => p[0] === '.').map((p) => p.slice(1)) };
}

export function parseSelector(selector: string): Compound[] | undefined {
  const parts = selector.trim().split(/\s*>\s*|\s+/).filter(Boolean);
  if (!parts.length || parts.length > 4) return undefined;
  const compounds = parts.map(parseCompound);
  return compounds.every(Boolean) ? (compounds as Compound[]) : undefined;
}

const covers = (want: Compound, have: Compound) =>
  (!want.tag || want.tag === have.tag) && (!want.id || want.id === have.id) && want.classes.every((c) => have.classes.includes(c));

// The rule's last part must describe the clicked element; any earlier parts must describe its ancestors, in order
export function selectorMatches(rule: Compound[], recorded: string | undefined): boolean {
  const path = recorded ? parseSelector(recorded) : undefined;
  if (!path) return false;
  if (!covers(rule[rule.length - 1]!, path[path.length - 1]!)) return false;
  let at = path.length - 2;
  for (let i = rule.length - 2; i >= 0; i--) {
    while (at >= 0 && !covers(rule[i]!, path[at]!)) at--;
    if (at < 0) return false;
    at--;
  }
  return true;
}
