import { describe, expect, it } from "vitest";

import type { Member } from "../data/types";
import {
  OWNER_LOCKED_MESSAGE,
  assertMemberEditable,
  isProtectedOwner,
  teamMemberName,
  isOnline,
  formatLastLogin,
  deviceLabel,
} from "./team";

function member(overrides: Partial<Member> = {}): Member {
  return {
    id: "uid_manager",
    uid: "uid_manager",
    role: "manager",
    schemaVersion: 4,
    addedBy: "uid_owner",
    createdAt: "2026-12-30T00:00:00.000Z",
    updatedAt: "2026-12-30T00:00:00.000Z",
    ...overrides,
  } as Member;
}

describe("team member names", () => {
  it("uses full_name first", () => {
    expect(
      teamMemberName({
        fullName: "Katlego Mothiba",
        name: "Katlego",
        email: "katlegojosh@gmail.com",
        uid: "523bb838-d059-4e99-a084-31133eda2605",
      }),
    ).toBe("Katlego Mothiba");
  });

  it("falls back to name when full_name is empty", () => {
    expect(
      teamMemberName({
        fullName: "   ",
        name: "Katlego Mothiba",
        email: "katlegojosh@gmail.com",
        uid: "523bb838-d059-4e99-a084-31133eda2605",
      }),
    ).toBe("Katlego Mothiba");
  });

  it("falls back to email when both names are empty", () => {
    expect(
      teamMemberName({
        fullName: null,
        name: "",
        email: "staff@sediba.example",
        uid: "5ed1ba00-0000-4000-8000-000000000013",
      }),
    ).toBe("staff@sediba.example");
  });

  it("uses a short id only as the last resort", () => {
    expect(
      teamMemberName({
        fullName: null,
        name: null,
        email: "  ",
        uid: "5ed1ba00-0000-4000-8000-000000000013",
      }),
    ).toBe("5ed1ba00");
  });
});

describe("owner protection in the team panel", () => {
  const OWNER_ID = "523bb838-d059-4e99-a084-31133eda2605";

  it("marks the owner as protected by id or by an owner role", () => {
    expect(isProtectedOwner(OWNER_ID, member({ uid: OWNER_ID, id: OWNER_ID }))).toBe(true);
    expect(
      isProtectedOwner(OWNER_ID, {
        uid: "other",
        id: "other",
        role: "owner",
      }),
    ).toBe(true);
    expect(isProtectedOwner(OWNER_ID, member())).toBe(false);
  });

  it("refuses to remove or demote the owner", () => {
    const owner = member({ uid: OWNER_ID, id: OWNER_ID });
    expect(() => assertMemberEditable(OWNER_ID, owner)).toThrow(OWNER_LOCKED_MESSAGE);
    expect(() => assertMemberEditable(OWNER_ID, member())).not.toThrow();
  });
});

describe("team presence helpers", () => {
  it("isOnline false for null", () => {
    expect(isOnline(null, "2027-01-01T12:00:00.000Z")).toBe(false);
  });
  it("isOnline true at 2m59s", () => {
    const now = new Date("2027-01-01T12:03:00.000Z");
    const last = new Date(now.getTime() - 179_000).toISOString();
    expect(isOnline(last, now)).toBe(true);
  });
  it("isOnline false at 3m00s", () => {
    const now = new Date("2027-01-01T12:03:00.000Z");
    const last = new Date(now.getTime() - 180_000).toISOString();
    expect(isOnline(last, now)).toBe(false);
  });
  it("isOnline true for future", () => {
    const now = new Date("2027-01-01T12:00:00.000Z");
    const last = new Date(now.getTime() + 60_000).toISOString();
    expect(isOnline(last, now)).toBe(true);
  });
  it("formatLastLogin null -> not yet", () => {
    expect(formatLastLogin(null)).toBe("not yet");
  });
  it("formatLastLogin formats SAST", () => {
    expect(formatLastLogin("2027-01-01T15:06:00.000Z")).toBe("1 Jan 2027, 17:06");
  });
  it("deviceLabel returns a string", () => {
    expect(typeof deviceLabel()).toBe("string");
  });
});
