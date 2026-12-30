import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Member } from "../data/types";
import { TeamPanel } from "./TeamPanel";

const OWNER_ID = "523bb838-d059-4e99-a084-31133eda2605";
const MANAGER_UID = "5ed1ba00-0000-4000-8000-000000000012";
const STAFF_UID = "5ed1ba00-0000-4000-8000-000000000013";

function member(overrides: Partial<Member> = {}): Member {
  return {
    id: "uid_member",
    uid: "uid_member",
    role: "staff",
    schemaVersion: 4,
    addedBy: "",
    createdAt: "2026-12-30T00:00:00.000Z",
    updatedAt: "2026-12-30T00:00:00.000Z",
    ...overrides,
  } as Member;
}

function render(overrides: Partial<Parameters<typeof TeamPanel>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(TeamPanel, {
      ownerId: OWNER_ID,
      ownerName: "Katlego Mothiba",
      me: OWNER_ID,
      members: [
        member({ id: OWNER_ID, uid: OWNER_ID, role: "manager" }),
        member({ id: MANAGER_UID, uid: MANAGER_UID, role: "manager", name: "Sipho Dlamini" }),
        member({
          id: STAFF_UID,
          uid: STAFF_UID,
          role: "staff",
          name: "staff@sediba.example",
          email: "staff@sediba.example",
        }),
      ],
      error: null,
      onAdd: async () => {},
      onRole: async () => {},
      onRemove: async () => {},
      ...overrides,
    }),
  );
}

describe("TeamPanel owner and names", () => {
  it("shows the owner name and never shows a raw UUID", () => {
    const html = render();
    expect(html).toContain("Katlego Mothiba");
    expect(html).toContain("Katlego Mothiba (You)");
    expect(html).not.toContain(OWNER_ID);
    expect(html).not.toContain(MANAGER_UID);
    expect(html).not.toContain(STAFF_UID);
  });

  it("shows member names instead of member ids", () => {
    const html = render();
    expect(html).toContain("Sipho Dlamini");
    expect(html).toContain("staff@sediba.example");
    expect(html).toContain('aria-label="Role for Sipho Dlamini"');
    expect(html).not.toContain('aria-label="Role for uid_');
  });

  it("leaves the owner out of the editable Team rows", () => {
    const html = render();
    // Only the two non-owner members get a Remove button.
    expect(html.match(/>Remove<\/button>/g)).toHaveLength(2);
    expect(html).not.toContain('aria-label="Role for Katlego Mothiba"');
    expect(html).toContain("2 with access");
  });

  it("uses a short id when no name or email is known", () => {
    const html = render({
      ownerName: "",
      members: [],
    });
    expect(html).toContain("523bb838");
    expect(html).not.toContain(OWNER_ID);
  });
});
