const DAY_MS = 86_400_000;

// Held in memory only: the address is never stored, and a restart simply forgets it
export class TrialLimit {
  private readonly byAddress = new Map<string, number>();
  private recent: number[] = [];

  private readonly perDay: number;

  constructor(perDay: number) {
    this.perDay = perDay;
  }

  // Returns why a trial can't start now, or null
  refusal(address: string, now = Date.now()): string | null {
    this.recent = this.recent.filter((t) => now - t < DAY_MS);
    for (const [key, at] of this.byAddress) if (now - at >= DAY_MS) this.byAddress.delete(key);
    if (address && this.byAddress.has(address)) return 'A trial was already started from this network today. Try again tomorrow, or buy a plan.';
    if (this.recent.length >= this.perDay) return 'Too many trials were started today. Try again tomorrow, or buy a plan.';
    return null;
  }

  // Seconds until the refusal above lifts
  retryAfterSeconds(address: string, now = Date.now()): number {
    const mine = address ? this.byAddress.get(address) : undefined;
    const oldest = this.recent.length >= this.perDay ? this.recent[0] : undefined;
    const ends = [mine, oldest].filter((t): t is number => t !== undefined).map((t) => t + DAY_MS);
    return ends.length ? Math.max(1, Math.ceil((Math.max(...ends) - now) / 1000)) : 0;
  }

  record(address: string, now = Date.now()): void {
    if (address) this.byAddress.set(address, now);
    this.recent.push(now);
  }
}

export const trialLimit = new TrialLimit(Number(process.env.AGENTPULSE_TRIALS_PER_DAY) || 50);
