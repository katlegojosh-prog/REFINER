/**
 * Roles and capabilities.
 *
 * One table, used by the UI and mirroring `firestore.rules`. The rules are the
 * enforcement; this is what stops the UI from offering a button that will be
 * refused, and what the tests assert.
 */

export type Role = "owner" | "manager" | "staff";

export type Capability =
  | "read"
  | "writeStock"
  | "deleteStock"
  | "manageTeam"
  | "manageStore"
  | "manageStaff";

const CAPABILITIES: Record<Role, readonly Capability[]> = {
  owner: ["read", "writeStock", "deleteStock", "manageTeam", "manageStore", "manageStaff"],
  manager: ["read", "writeStock", "deleteStock", "manageStaff"],
  staff: ["read"],
};

export function can(role: Role | null, capability: Capability): boolean {
  if (!role) return false;
  return CAPABILITIES[role].includes(capability);
}

export type MembershipLike = { readonly uid: string; readonly role: "manager" | "staff" };

/**
 * Resolve a user's role in a store.
 *
 * Owner first: `stores.ownerId` wins over any membership document. A stale
 * membership entry for the owner cannot demote them, and no membership entry
 * can promote anyone to owner.
 */
export function roleFor(
  store: { readonly ownerId: string },
  uid: string,
  members: readonly MembershipLike[],
): Role | null {
  if (store.ownerId === uid) return "owner";
  const membership = members.find((member) => member.uid === uid);
  return membership ? membership.role : null;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  staff: "Staff",
};
