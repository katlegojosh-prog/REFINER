import type { Member } from "../data/types";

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
