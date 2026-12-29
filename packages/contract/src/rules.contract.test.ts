import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  MEMBER_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
  RECORD_SCHEMA_VERSION,
  STORE_SCHEMA_VERSION,
} from "./current.js";
import { MEMBER_FIELDS } from "./schema/member-v4.js";
import { PRODUCT_FIELDS } from "./schema/product-v4.js";
import { STORE_FIELDS } from "./schema/store-v4.js";

/**
 * Rules checks that need no emulator and no Java.
 *
 * The emulator is still the only way to prove allow/deny behaviour. This file
 * proves the things that actually drift in practice: a generation bump landing
 * in TypeScript but not in the rules, and a field being added on one side only.
 * It runs on every commit, everywhere.
 */
const RULES = readFileSync(
  fileURLToPath(new URL("../../../firestore.rules", import.meta.url)),
  "utf8",
);

function ruleConstant(name: string): number | null {
  const match = new RegExp(`function ${name}\\(\\) \\{\\s*return (\\d+);`).exec(RULES);
  return match?.[1] ? Number(match[1]) : null;
}

function functionBody(name: string): string {
  const start = RULES.indexOf(`function ${name}(`);
  if (start === -1) return "";
  const end = RULES.indexOf("\n    }", start);
  return RULES.slice(start, end === -1 ? undefined : end);
}

describe("generation constants", () => {
  it("guard the same record generation the contract is on", () => {
    expect(ruleConstant("recordSchemaVersion")).toBe(RECORD_SCHEMA_VERSION);
  });

  it("guard the same product generation the contract is on", () => {
    expect(ruleConstant("productSchemaVersion")).toBe(PRODUCT_SCHEMA_VERSION);
  });

  it("guard the same store generation the contract is on", () => {
    expect(ruleConstant("storeSchemaVersion")).toBe(STORE_SCHEMA_VERSION);
  });

  it("guard the same member generation the contract is on", () => {
    expect(ruleConstant("memberSchemaVersion")).toBe(MEMBER_SCHEMA_VERSION);
  });
});

describe("file shape", () => {
  it("is deny-by-default", () => {
    expect(RULES).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  });

  it("never grants unauthenticated access", () => {
    expect(RULES).not.toMatch(/allow\s+read[^:]*:\s*if\s+true/);
    expect(RULES).not.toMatch(/allow\s+read,\s*write[^:]*:\s*if\s+true/);
  });

  it("keeps server-only collections server-only", () => {
    expect(RULES).toMatch(/match \/migrations\/\{migrationId\} \{\s*allow read, write: if false;/);
    expect(RULES).toMatch(/match \/audit\/\{entryId\} \{\s*allow read, write: if false;/);
  });

  it("covers every client collection", () => {
    for (const path of [
      "match /stores/{storeId}",
      "match /members/{memberId}",
      "match /products/{productId}",
      "match /records/{recordId}",
    ]) {
      expect(RULES, path).toContain(path);
    }
  });
});

describe("field parity with the contract", () => {
  const cases = [
    { validator: "isValidProduct", fields: PRODUCT_FIELDS },
    { validator: "isValidStore", fields: STORE_FIELDS },
    { validator: "isValidMember", fields: MEMBER_FIELDS },
  ] as const;

  it.each(cases)("$validator allows exactly the contract's fields", ({ validator, fields }) => {
    const body = functionBody(validator);
    const list = /hasOnly\(\[([\s\S]*?)\]\)/.exec(body)?.[1];
    expect(list, `${validator} has no hasOnly([...]) key list`).toBeTruthy();

    const declared = [...(list ?? "").matchAll(/'([A-Za-z]+)'/g)]
      .map((match) => match[1])
      .sort();
    expect(declared).toEqual([...fields].sort());
  });
});

describe("tenant isolation", () => {
  it("resolves roles from the store owner and then membership", () => {
    const roleIn = functionBody("roleIn");
    expect(roleIn).toContain("isStoreOwner(storeId)");
    expect(roleIn).toContain("memberRole(storeId)");
  });

  it("derives ownership from stores.ownerId, not from a membership", () => {
    expect(functionBody("isStoreOwner")).toContain("ownerId == request.auth.uid");
    const member = functionBody("isValidMember");
    expect(member).toContain("d.role in ['manager', 'staff']");
    expect(member).not.toContain("'owner'");
  });

  it("scopes stock reads to members of the store", () => {
    const storeBlock = RULES.slice(RULES.indexOf("match /stores/{storeId}"));
    expect(storeBlock).toContain("allow read: if isMember(storeId);");
  });

  it("lets managers write stock but not administer the team", () => {
    const team = RULES.slice(
      RULES.indexOf("match /members/{memberId}"),
      RULES.indexOf("match /products/{productId}"),
    );
    // Owner can create; manager can create staff only (enforced by UI)
    expect(team).toContain("allow create: if (");
    expect(team).toContain("memberRole(storeId) == 'manager'");
    expect(team).toContain("request.resource.data.role == 'staff'");
    expect(RULES).toContain("function canWriteStock(storeId)");
    expect(functionBody("canWriteStock")).toContain("'owner', 'manager'");
  });

  it("stops a member from granting themselves a role", () => {
    expect(functionBody("isValidMember")).toBeTruthy();
    expect(RULES).toContain("request.resource.data.uid != request.auth.uid");
  });

  it("freezes authorship and generation on a stock edit", () => {
    const products = RULES.slice(
      RULES.indexOf("match /products/{productId}", RULES.indexOf("match /stores/")),
      RULES.indexOf("// records"),
    );
    expect(products).toContain("request.resource.data.createdBy == resource.data.createdBy");
    expect(products).toContain(
      "request.resource.data.schemaVersion == resource.data.schemaVersion",
    );
  });

  it("keeps legacy top-level products read-only", () => {
    expect(RULES).toMatch(/match \/products\/\{productId\} \{\s*allow read:[^;]+;\s*allow write: if false;/);
  });
});
