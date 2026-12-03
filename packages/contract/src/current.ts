/**
 * Generation constants.
 *
 * Each document family has its own chain. A single global number cannot be
 * honest once stores, members and products move at different speeds: bumping
 * it would force every unrelated family through a no-op generation, and
 * `firestore.rules` would need one number for four different shapes.
 *
 * `firestore.rules` declares the same constants in `productSchemaVersion()`,
 * `storeSchemaVersion()`, `memberSchemaVersion()` and `recordSchemaVersion()`.
 * `src/rules.contract.test.ts` asserts all four agree with this file.
 */

/** records — the generation harness collection. Shape unchanged since v3. */
export const RECORD_SCHEMA_VERSION = 3;

/** products — a shelf line inside a store. */
export const PRODUCT_SCHEMA_VERSION = 4;

/** stores — the tenant. Owner is derived from `ownerId`, never stored twice. */
export const STORE_SCHEMA_VERSION = 4;

/** members — manager/staff grants. The owner is implicit, so never a member. */
export const MEMBER_SCHEMA_VERSION = 4;

/** The newest generation anywhere in this build. */
export const LATEST_SCHEMA_VERSION = 4;

/** The oldest record generation this build can still read. */
export const MIN_SUPPORTED_SCHEMA_VERSION = 1;

/** The oldest product generation this build can still read. */
export const MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION = 3;
