/**
 * The phone lock. A signed-in person is asked for their password again after a
 * quiet spell, so a phone handed to someone else does not hand over the shop.
 */
export const LOCK_CHOICES = [5, 30, 60] as const;

export type LockMinutes = (typeof LOCK_CHOICES)[number];

export const DEFAULT_LOCK_MINUTES: LockMinutes = 30;

/** "Ask for my password again after 30 minutes." */
export function lockLine(minutes: LockMinutes): string {
  return `Ask for my password again after ${String(minutes)} minutes.`;
}

function key(uid: string): string {
  return `merchant.lock.${uid}.v1`;
}

export function loadLockMinutes(uid: string): LockMinutes {
  try {
    const raw = window.localStorage.getItem(key(uid));
    const value = Number(raw);
    return (LOCK_CHOICES as readonly number[]).includes(value)
      ? (value as LockMinutes)
      : DEFAULT_LOCK_MINUTES;
  } catch {
    return DEFAULT_LOCK_MINUTES;
  }
}

export function saveLockMinutes(uid: string, minutes: LockMinutes): void {
  try {
    window.localStorage.setItem(key(uid), String(minutes));
  } catch {
    // A blocked store only costs the choice; the default still locks.
  }
}

/** True when the quiet spell has run out. A minute of nought never locks. */
export function isLockDue(
  lastActiveAt: number,
  now: number,
  minutes: LockMinutes,
): boolean {
  if (!lastActiveAt || minutes <= 0) return false;
  return now - lastActiveAt >= minutes * 60_000;
}
