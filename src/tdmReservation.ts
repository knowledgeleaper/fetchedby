const META = /<meta[^>]+name=["']?tdm-reservation["']?[^>]*content=["']?1\b|<meta[^>]+content=["']?1["']?[^>]*name=["']?tdm-reservation\b/i;

function wellKnownReserves(body: string): boolean {
  try {
    const rules = JSON.parse(body);
    return Array.isArray(rules) && rules.some((r) => r && Number(r['tdm-reservation']) === 1);
  } catch {
    return false;
  }
}

// TDMRep: the machine-readable way to reserve text-and-data-mining rights, by header, meta tag or /.well-known/tdmrep.json
export function tdmReserved(html: string, headers: Record<string, string>, wellKnown: string): boolean {
  return (headers['tdm-reservation'] ?? '').trim() === '1' || META.test(html) || wellKnownReserves(wellKnown);
}
