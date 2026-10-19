// Fixed-window counter per key, in memory: resets per instance, fine for one v1 api machine
export function createWindowLimiter({ max, windowMs }: { max: number; windowMs: number }) {
  const windows = new Map<string, { start: number; count: number }>();
  return (key: string, now = Date.now()): { ok: true } | { ok: false; retryAfterS: number } => {
    if (windows.size > 10_000) {
      for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
    }
    const w = windows.get(key);
    if (!w || now - w.start >= windowMs) {
      windows.set(key, { start: now, count: 1 });
      return { ok: true };
    }
    if (w.count >= max) {
      return { ok: false, retryAfterS: Math.ceil((w.start + windowMs - now) / 1000) };
    }
    w.count += 1;
    return { ok: true };
  };
}
