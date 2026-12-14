// Counts attempts per key in a sliding window, so password and token guessing slows to a crawl
export class AttemptLimiter {
  max: number;
  windowMs: number;
  attempts = new Map<string, number[]>();

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  blocked(key: string, now = Date.now()): boolean {
    const recent = (this.attempts.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length) this.attempts.set(key, recent);
    else this.attempts.delete(key);
    return recent.length >= this.max;
  }

  note(key: string, now = Date.now()): void {
    this.attempts.set(key, [...(this.attempts.get(key) ?? []), now]);
  }
}
