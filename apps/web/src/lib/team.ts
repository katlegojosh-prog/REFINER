import type { Member } from "../data/types";

/** True when lastSeenAt is set and now - lastSeenAt is under 3 minutes.
 * A future lastSeenAt counts as Online. */
export function isOnline(
  lastSeenAt: string | null | undefined,
  now: string | Date = new Date(),
): boolean {
  if (!lastSeenAt) return false;
  const last = new Date(lastSeenAt).getTime();
  const current =
    typeof now === "string" ? new Date(now).getTime() : now.getTime();
  if (Number.isNaN(last) || Number.isNaN(current)) return false;
  if (last > current) return true;
  return current - last < 3 * 60 * 1000;
}

/** Format an ISO timestamp as "1 Jan 2027, 17:06" in Africa/Johannesburg. */
export function formatLastLogin(iso: string | null | undefined): string {
  if (!iso) return "not yet";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "not yet";
  const options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };
  try {
    return new Intl.DateTimeFormat("en-GB", {
      ...options,
      timeZone: "Africa/Johannesburg",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-GB", options).format(date);
  }
}

/** A short device label from the browser's user agent. */
export function deviceLabel(): string {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  let device = "Computer";
  if (/Android/i.test(ua)) device = "Android phone";
  else if (/iPhone|iPad|iPod/i.test(ua)) device = "iPhone";
  else if (/Mobile/i.test(ua)) device = "Mobile";
  let browser = "browser";
  if (/Edg/i.test(ua)) browser = "Edge";
  else if (/Firefox/i.test(ua)) browser = "Firefox";
  else if (/Chrome/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua)) browser = "Safari";
  return `${device}, ${browser}`.slice(0, 60);
}

// Aliases for the device-label maker.
export const deviceFromUserAgent = deviceLabel;
export const makeDeviceLabel = deviceLabel;
export const deviceLabelFromUserAgent = deviceLabel;
export const getDeviceLabel = deviceLabel;

/** Shown when a team row tries to change or remove the store owner. */
export const OWNER_LOCKED_MESSAGE =
  "The owner cannot be removed or demoted. The shop always belongs to the owner.";

export type TeamNameParts = {
  fullName?: string | null | undefined;
  name?: string | null | undefined;
  email?: string | null | undefined;
  uid?: string | null | undefined;
};

/**
 * The name a person sees in the team list.
 * Order: profiles.full_name, then profiles.name, then email, then a short id.
 */
export function teamMemberName(parts: TeamNameParts): string {
  const fullName = (parts.fullName ?? "").trim();
  if (fullName) return fullName;
  const name = (parts.name ?? "").trim();
  if (name) return name;
  const email = (parts.email ?? "").trim();
  if (email) return email;
  const uid = (parts.uid ?? "").trim();
  return uid ? uid.slice(0, 8) : "Team member";
}

/** True when the member is the owner and must have no edit or remove control. */
export function isProtectedOwner(
  ownerId: string,
  member: Pick<Member, "uid" | "id"> & { role?: string },
): boolean {
  if (member.role === "owner") return true;
  const owner = ownerId.trim();
  if (!owner) return false;
  return member.uid === owner || member.id === owner;
}

/** Team edits refuse to touch the owner. */
export function assertMemberEditable(
  ownerId: string,
  member: Pick<Member, "uid" | "id"> & { role?: string },
): void {
  if (isProtectedOwner(ownerId, member)) {
    throw new Error(OWNER_LOCKED_MESSAGE);
  }
}
