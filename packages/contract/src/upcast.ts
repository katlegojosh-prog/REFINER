import {
  MEMBER_SCHEMA_VERSION,
  MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION,
  MIN_SUPPORTED_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
  RECORD_SCHEMA_VERSION,
  STORE_SCHEMA_VERSION,
} from "./current.js";
import { memberV4Schema, type MemberV4 } from "./schema/member-v4.js";
import { productV4Schema, type ProductV4 } from "./schema/product-v4.js";
import { productV6Schema, type ProductV6 } from "./schema/product-v6.js";
import { storeV4Schema, type StoreV4 } from "./schema/store-v4.js";
import { recordV3Schema, type RecordV3 } from "./schema/v3.js";

/** A document as it exists in storage: a version plus whatever fields it has. */
export type StoredRecord = Record<string, unknown> & { schemaVersion: number };

/**
 * One step forward, one generation. Pure: takes a document, returns a new one,
 * never mutates its input and never touches I/O. Registering these as a map
 * keyed by the version being migrated *from* is what makes each chain walkable
 * and testable as a whole rather than as a pile of ad-hoc functions.
 */
export type Upcaster = (doc: StoredRecord) => StoredRecord;

export type UpcastChain = Readonly<Record<number, Upcaster>>;

export class ContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContractError";
  }
}

export class MissingSchemaVersionError extends ContractError {
  constructor() {
    super(
      "Document has no integer `schemaVersion`, so its generation is unknown. " +
        "Every document must carry one; see AGENTS.md.",
    );
    this.name = "MissingSchemaVersionError";
  }
}

export class UnknownSchemaVersionError extends ContractError {
  readonly version: number;

  constructor(version: number, current = RECORD_SCHEMA_VERSION, floor = MIN_SUPPORTED_SCHEMA_VERSION) {
    super(
      version > current
        ? `Document is generation ${version}, newer than this build supports ` +
            `(${current}). Upgrade the reader rather than downgrading the data.`
        : `Document is generation ${version}, older than the minimum ` +
            `supported (${floor}).`,
    );
    this.name = "UnknownSchemaVersionError";
    this.version = version;
  }
}

export class MissingUpcasterError extends ContractError {
  constructor(fromVersion: number) {
    super(
      `No upcaster registered for generation ${fromVersion} -> ${
        fromVersion + 1
      }. Every generation below the current one needs one.`,
    );
    this.name = "MissingUpcasterError";
  }
}

export class UnknownProductGenerationError extends ContractError {
  constructor(version: number) {
    super(
      version > PRODUCT_SCHEMA_VERSION
        ? `Product is generation ${version}, newer than this build supports ` +
            `(${PRODUCT_SCHEMA_VERSION}). Upgrade the reader.`
        : `Product is generation ${version}, older than the minimum ` +
            `supported product generation ` +
            `(${MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION}).`,
    );
    this.name = "UnknownProductGenerationError";
  }
}

/* --------------------------------------------------------------- records */

/**
 * Defaults only. No reformatting of `body`, no timestamp rewriting: an upcaster
 * that "fixes" data cannot be distinguished from one that corrupts it, and the
 * chain is applied on every read.
 */
const v1ToV2: Upcaster = (doc) => ({
  ...doc,
  bodyFormat: typeof doc.bodyFormat === "string" ? doc.bodyFormat : "markdown",
  tags: Array.isArray(doc.tags) ? doc.tags : [],
  schemaVersion: 2,
});

/** A scope generation: no record field changed, only the contract's reach. */
const v2ToV3: Upcaster = (doc) => ({ ...doc, schemaVersion: 3 });

/** Keyed by the generation being migrated from, not to. */
export const upcasters: UpcastChain = {
  1: v1ToV2,
  2: v2ToV3,
};

/* -------------------------------------------------------------- products */

/**
 * v3 -> v4 is the multi-tenant move: a line stopped belonging to the person who
 * typed it (`ownerId`) and started belonging to the store it sits in, while the
 * person became `createdBy`. The field is renamed, not dropped, so no
 * authorship is lost; the store is carried by the document path, so nothing has
 * to be invented here. That is the reason this step is pure: there was no
 * `storeId` on the old document and a upcaster must never guess one.
 */
const productV3ToV4: Upcaster = (doc) => {
  const { ownerId, ...rest } = doc;
  const inherited =
    typeof doc["createdBy"] === "string"
      ? doc["createdBy"]
      : typeof ownerId === "string"
        ? ownerId
        : "";

  return { ...rest, createdBy: inherited, schemaVersion: 4 };
};

/** v4 -> v5 adds the `category` field, defaulting to "" for older docs. */
const productV4ToV5: Upcaster = (doc) => ({
  ...doc,
  category: doc.category ?? "",
  schemaVersion: 5,
});

/**
 * v5 -> v6 lets `expiry` be empty, meaning the date is not known yet. Nothing
 * is rewritten here: an old line keeps its date, and no date is invented.
 */
const productV5ToV6: Upcaster = (doc) => ({ ...doc, schemaVersion: 6 });

export const productUpcasters: UpcastChain = {
  3: productV3ToV4,
  4: productV4ToV5,
  5: productV5ToV6,
};

/* ------------------------------------------------------------- machinery */

function assertVersioned(input: unknown, label: string): StoredRecord {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ContractError(`${label} is not a plain object.`);
  }

  const document = input as Record<string, unknown>;
  const version = document["schemaVersion"];
  if (typeof version !== "number" || !Number.isInteger(version)) {
    throw new MissingSchemaVersionError();
  }

  // Copy before walking: upcasters are pure, and this keeps it that way even
  // if one is written carelessly.
  return { ...document, schemaVersion: version };
}

function walk(
  document: StoredRecord,
  chain: UpcastChain,
  current: number,
  label: string,
): StoredRecord {
  let state = document;
  for (let from = state.schemaVersion; from < current; from += 1) {
    const step = chain[from];
    if (!step) throw new MissingUpcasterError(from);

    const next = step(state);
    if (next.schemaVersion !== from + 1) {
      throw new ContractError(
        `${label} upcaster ${from} -> ${from + 1} returned schemaVersion ` +
          `${String(next.schemaVersion)}; each step must bump exactly one.`,
      );
    }
    state = next;
  }
  return state;
}

/**
 * Walk a stored record forward to the current generation.
 *
 * Safe to call on a document that is already current: it validates and returns.
 * Throws rather than guessing when the generation is absent or out of range.
 */
export function upcast(input: unknown): RecordV3 {
  const document = assertVersioned(input, "Document");

  if (document.schemaVersion > RECORD_SCHEMA_VERSION) {
    throw new UnknownSchemaVersionError(document.schemaVersion);
  }
  if (document.schemaVersion < MIN_SUPPORTED_SCHEMA_VERSION) {
    throw new UnknownSchemaVersionError(document.schemaVersion);
  }

  return recordV3Schema.parse(
    walk(document, upcasters, RECORD_SCHEMA_VERSION, "Document"),
  );
}

/**
 * The single read funnel for stock. A v3 document (written before stores
 * existed) is upcast in place; a v5 document is refused loudly rather than
 * silently shown with fields missing.
 */
/**
 * Stores and members have one generation each so far, so these validate rather
 * than walk. They exist so every read in the app funnels through the contract
 * instead of calling `data()` and hoping.
 */
export function upcastStore(input: unknown): StoreV4 {
  const document = assertVersioned(input, "Store");
  if (document.schemaVersion !== STORE_SCHEMA_VERSION) {
    throw new ContractError(
      `Store is generation ${document.schemaVersion}; this build reads ` +
        `${STORE_SCHEMA_VERSION}.`,
    );
  }
  return storeV4Schema.parse(document);
}

export function upcastMember(input: unknown): MemberV4 {
  const document = assertVersioned(input, "Member");
  if (document.schemaVersion !== MEMBER_SCHEMA_VERSION) {
    throw new ContractError(
      `Member is generation ${document.schemaVersion}; this build reads ` +
        `${MEMBER_SCHEMA_VERSION}.`,
    );
  }
  return memberV4Schema.parse(document);
}

export function upcastProduct(input: unknown): ProductV6 {
  const document = assertVersioned(input, "Product");

  if (document.schemaVersion > PRODUCT_SCHEMA_VERSION) {
    throw new UnknownProductGenerationError(document.schemaVersion);
  }
  if (document.schemaVersion < MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION) {
    throw new UnknownProductGenerationError(document.schemaVersion);
  }

  return productV6Schema.parse(
    walk(document, productUpcasters, PRODUCT_SCHEMA_VERSION, "Product"),
  );
}
