import { describe, expect, it } from "vitest";

import { can, roleFor, ROLE_LABEL, type MembershipLike } from "./domain/roles.js";

const STORE = { ownerId: "uid_owner" };

const MEMBERS: MembershipLike[] = [
  { uid: "uid_manager", role: "manager" },
  { uid: "uid_staff", role: "staff" },
];

describe("roleFor", () => {
  it("makes the creator the owner with no membership document", () => {
    expect(roleFor(STORE, "uid_owner", [])).toBe("owner");
  });

  it("keeps the owner an owner even if a stale membership says otherwise", () => {
    const stale: MembershipLike[] = [{ uid: "uid_owner", role: "staff" }];
    expect(roleFor(STORE, "uid_owner", stale)).toBe("owner");
  });

  it("resolves a manager and a staff member", () => {
    expect(roleFor(STORE, "uid_manager", MEMBERS)).toBe("manager");
    expect(roleFor(STORE, "uid_staff", MEMBERS)).toBe("staff");
  });

  it("gives an outsider no role", () => {
    expect(roleFor(STORE, "uid_stranger", MEMBERS)).toBeNull();
  });

  it("never returns owner for someone who is not the store owner", () => {
    const suspicious: MembershipLike[] = [
      { uid: "uid_attacker", role: "manager" },
    ];
    expect(roleFor(STORE, "uid_attacker", suspicious)).not.toBe("owner");
  });
});

describe("can", () => {
  it("gives the owner every capability", () => {
    for (const capability of [
      "read",
      "writeStock",
      "deleteStock",
      "manageTeam",
      "manageStore",
    ] as const) {
      expect(can("owner", capability), capability).toBe(true);
    }
  });

  it("lets a manager run the shelf but not the store or the team", () => {
    expect(can("manager", "read")).toBe(true);
    expect(can("manager", "writeStock")).toBe(true);
    expect(can("manager", "deleteStock")).toBe(true);
    expect(can("manager", "manageTeam")).toBe(false);
    expect(can("manager", "manageStore")).toBe(false);
  });

  it("gives staff read-only access", () => {
    expect(can("staff", "read")).toBe(true);
    expect(can("staff", "writeStock")).toBe(false);
    expect(can("staff", "deleteStock")).toBe(false);
    expect(can("staff", "manageTeam")).toBe(false);
  });

  it("gives a non-member nothing", () => {
    for (const capability of [
      "read",
      "writeStock",
      "deleteStock",
      "manageTeam",
      "manageStore",
    ] as const) {
      expect(can(null, capability), capability).toBe(false);
    }
  });
});

describe("labels", () => {
  it("has a human label for every role", () => {
    expect(Object.keys(ROLE_LABEL).sort()).toEqual(["manager", "owner", "staff"]);
  });
});
