export {
  LATEST_SCHEMA_VERSION,
  MEMBER_SCHEMA_VERSION,
  MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION,
  MIN_SUPPORTED_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
  RECORD_SCHEMA_VERSION,
  STORE_SCHEMA_VERSION,
} from "./current.js";

export { recordV1Schema, type RecordV1 } from "./schema/v1.js";
export { recordV2Schema, recordBodyFormats, type RecordV2 } from "./schema/v2.js";
export { recordV3Schema, type RecordV3 } from "./schema/v3.js";
export { productV3Schema, type ProductV3 } from "./schema/product-v3.js";
export { productV4Schema, type ProductV4 } from "./schema/product-v4.js";
export { productV5Schema, type ProductV5 } from "./schema/product-v5.js";
export { productV6Schema, type ProductV6 } from "./schema/product-v6.js";
export { STORE_FIELDS, storeV4Schema, type StoreV4 } from "./schema/store-v4.js";
export {
  MEMBER_FIELDS,
  memberRoleSchema,
  memberV4Schema,
  type MemberRole,
  type MemberV4,
} from "./schema/member-v4.js";

export {
  ContractError,
  MissingSchemaVersionError,
  MissingUpcasterError,
  UnknownProductGenerationError,
  UnknownSchemaVersionError,
  upcast,
  upcastMember,
  upcastProduct,
  upcastStore,
  upcasters,
  productUpcasters,
  type StoredRecord,
  type UpcastChain,
  type Upcaster,
} from "./upcast.js";

export {
  buildReport,
  daysUntil,
  formatMoney,
  money,
  parseCalendarDate,
  statusFor,
  summarise,
  type CalendarDate,
  type ExpiringLine,
  type ExpiryStatus,
  type ExpirySummary,
  type ReportLine,
} from "./domain/expiry.js";

export {
  DEFAULT_SHELF_POLICY,
  isInAttentionWindow,
  isLowStock,
  resetShelfPolicy,
  setShelfPolicy,
  shelfPolicy,
  type ShelfPolicy,
} from "./domain/shelfPolicy.js";

export {
  EMPTY_PRODUCT_INPUT,
  isPlausibleBarcode,
  normaliseProductInput,
  type ProductInput,
} from "./domain/productDoc.js";

export {
  DEFAULT_CURRENCY,
  changeMemberRole,
  createMemberDocument,
  createStoreDocument,
  createStoreProduct,
  updateStoreDocument,
  updateStoreProduct,
  type ProductOwner,
  type StoreInput,
} from "./domain/tenant.js";

export {
  ROLE_LABEL,
  can,
  roleFor,
  type Capability,
  type MembershipLike,
  type Role,
} from "./domain/roles.js";

export {
  createBarcodeScanLoop,
  shouldAcceptScan,
  type ScanLoopOptions,
} from "./domain/scan.js";
