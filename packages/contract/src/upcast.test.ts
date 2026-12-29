import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { RECORD_SCHEMA_VERSION, MIN_SUPPORTED_SCHEMA_VERSION } from "./current.js";
import { recordV1Schema } from "./schema/v1.js";
import { recordV2Schema } from "./schema/v2.js";
import { recordV3Schema } from "./schema/v3.js";
import {
  ContractError,
  MissingSchemaVersionError,
  UnknownSchemaVersionError,
  upcast,
  upcasters,
  type StoredRecord,
} from "./upcast.js";

const FIXTURES_V1 = fileURLToPath(new URL("../fixtures/v1/", import.meta.url));
const FIXTURES_V2 = fileURLToPath(new URL("../fixtures/v2/", import.meta.url));

function loadFixture(directory: string, name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(directory, name), "utf8")) as Record<
    string,
    unknown
  >;
}

const fixtureFiles = readdirSync(FIXTURES_V1).filter((f) => f.endsWith(".json"));
const fixtureV2Files = readdirSync(FIXTURES_V2).filter((f) => f.endsWith(".json"));

describe("fixtures", () => {
  it("finds committed v1 fixtures", () => {
    expect(fixtureFiles.length).toBeGreaterThanOrEqual(3);
  });

  it("finds committed v2 fixtures", () => {
    expect(fixtureV2Files.length).toBeGreaterThanOrEqual(1);
  });

  it.each(fixtureFiles)("%s is a valid generation-1 document", (name) => {
    const parsed = recordV1Schema.safeParse(loadFixture(FIXTURES_V1, name));
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it.each(fixtureV2Files)("%s is a valid generation-2 document", (name) => {
    const parsed = recordV2Schema.safeParse(loadFixture(FIXTURES_V2, name));
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });
});

describe("v1 -> v2", () => {
  it("adds the v2 defaults", () => {
    // Stop at generation 2 to test the step itself, not the whole chain.
    const v2 = upcasters[1]?.(
      loadFixture(FIXTURES_V1, "record-minimal.json") as StoredRecord,
    );

    expect(v2?.["schemaVersion"]).toBe(2);
    expect(v2?.["bodyFormat"]).toBe("markdown");
    expect(v2?.["tags"]).toEqual([]);
  });

  it("preserves v1 data untouched", () => {
    const fixture = loadFixture(FIXTURES_V1, "record-full.json");
    const result = upcast(fixture);

    expect(result.title).toBe(fixture["title"]);
    expect(result.body).toBe(fixture["body"]);
    expect(result.ownerId).toBe(fixture["ownerId"]);
    expect(result.createdAt).toBe(fixture["createdAt"]);
    expect(result.updatedAt).toBe(fixture["updatedAt"]);
  });

  it("carries unknown legacy keys forward instead of dropping them", () => {
    const result = upcast(loadFixture(FIXTURES_V1, "record-with-unknown-key.json"));

    expect(result["legacyImportedFrom"]).toBe("v0-tool");
    expect(result["legacyNumericId"]).toBe(4812);
    expect(result.schemaVersion).toBe(RECORD_SCHEMA_VERSION);
  });
});

describe("v2 -> v3", () => {
  it("bumps the generation without touching a single field", () => {
    const fixture = loadFixture(FIXTURES_V2, "record-full.json");
    const result = upcast(fixture);

    expect(result.schemaVersion).toBe(3);
    const { schemaVersion: _before, ...rest } = fixture;
    const { schemaVersion: _after, ...resultRest } = result;
    expect(resultRest).toEqual(rest);
  });
});

describe("whole chain", () => {
  it("walks every stored v1 fixture to the current generation", () => {
    for (const name of fixtureFiles) {
      expect(upcast(loadFixture(FIXTURES_V1, name)).schemaVersion).toBe(
        RECORD_SCHEMA_VERSION,
      );
    }
  });

  it("produces documents that validate against the current schema", () => {
    for (const name of [...fixtureFiles, ...fixtureV2Files]) {
      const source = name.startsWith("record-") && fixtureFiles.includes(name)
        ? loadFixture(FIXTURES_V1, name)
        : loadFixture(FIXTURES_V2, name);
      const parsed = recordV3Schema.safeParse(upcast(source));
      expect(parsed.success, `${name}: ${JSON.stringify(parsed.error?.issues)}`).toBe(
        true,
      );
    }
  });
});

describe("purity", () => {
  it("does not mutate its input, even a frozen one", () => {
    const fixture = loadFixture(FIXTURES_V1, "record-with-unknown-key.json");
    const snapshot = structuredClone(fixture);
    Object.freeze(fixture);

    expect(() => upcast(fixture)).not.toThrow();
    expect(fixture).toEqual(snapshot);
  });
});

describe("idempotence", () => {
  it("returns an already-current document unchanged", () => {
    const current = upcast(loadFixture(FIXTURES_V1, "record-full.json"));
    const again = upcast(current);

    expect(again).toEqual(current);
  });
});

describe("version handling", () => {
  it("rejects a document with no schemaVersion", () => {
    const { schemaVersion: _dropped, ...withoutVersion } = loadFixture(
      FIXTURES_V1,
      "record-minimal.json",
    );

    expect(() => upcast(withoutVersion)).toThrow(MissingSchemaVersionError);
  });

  it("rejects a non-integer schemaVersion", () => {
    const doc = { ...loadFixture(FIXTURES_V1, "record-minimal.json"), schemaVersion: 1.5 };

    expect(() => upcast(doc)).toThrow(MissingSchemaVersionError);
  });

  it("refuses a generation newer than this build", () => {
    const doc = {
      ...loadFixture(FIXTURES_V1, "record-minimal.json"),
      schemaVersion: RECORD_SCHEMA_VERSION + 1,
    };

    const attempt = () => upcast(doc);
    expect(attempt).toThrow(UnknownSchemaVersionError);
    expect(attempt).toThrow(/newer than this build supports/);
  });

  it("refuses a generation older than the minimum supported", () => {
    const doc = {
      ...loadFixture(FIXTURES_V1, "record-minimal.json"),
      schemaVersion: MIN_SUPPORTED_SCHEMA_VERSION - 1,
    };

    expect(() => upcast(doc)).toThrow(UnknownSchemaVersionError);
  });

  it("rejects non-object input", () => {
    for (const bad of [null, "a string", 42, []]) {
      expect(() => upcast(bad)).toThrow(ContractError);
    }
  });
});

describe("chain integrity", () => {
  it("has an upcaster for every generation below the current one", () => {
    for (let from = MIN_SUPPORTED_SCHEMA_VERSION; from < RECORD_SCHEMA_VERSION; from += 1) {
      expect(upcasters[from], `missing upcaster for generation ${from}`).toBeTypeOf(
        "function",
      );
    }
  });

  it("has no upcaster at or above the current generation", () => {
    for (const key of Object.keys(upcasters)) {
      expect(Number(key)).toBeLessThan(RECORD_SCHEMA_VERSION);
    }
  });

  it("bumps exactly one generation per step", () => {
    for (const [from, step] of Object.entries(upcasters)) {
      const version = Number(from);
      const out = step({ schemaVersion: version, title: "t", body: "", ownerId: "o", createdAt: "c", updatedAt: "u" });
      expect(out.schemaVersion, `upcaster ${version}`).toBe(version + 1);
    }
  });
});
