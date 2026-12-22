/**
 * Slows down a script posting the public form over and over. Kept in memory, so
 * each server instance counts for itself: a speed bump, not a wall.
 *
 * Generous on purpose. A school or a gym shares one address, and a room full of
 * parents signing up together must not be mistaken for an attack.
 */
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 30;

const recent = new Map<string, number[]>();

export function allowSignup(address: string, now: number = Date.now()): boolean {
  for (const [key, times] of recent) {
    if (times[times.length - 1] <= now - WINDOW_MS) recent.delete(key);
  }
  const times = (recent.get(address) ?? []).filter((t) => t > now - WINDOW_MS);
  if (times.length >= LIMIT) return false;
  recent.set(address, [...times, now]);
  return true;
}
