# Mission — SEDIBA SPAR EXPRESS on the REFINER contract

## Mission

One application for a real shop floor: scan a pack, see what dies this week,
mark it down, hand the manager a report — with stock belonging to a **store**
rather than to whoever typed it in, roles that mean something, and every
document carrying the generation it was written at.

Intergenerational is not decoration. It is why the app can be trusted in year
three: reads are validated, writes are pinned to a generation, and a document
written by an older build still opens — including the v3 product that predates
stores entirely.

## Route of execution

| # | Milestone | Outcome | State |
| --- | --- | --- | --- |
| 0 | Contract foundation | `records` chain, v1 fixtures, deny-by-default rules | done |
| 1 | Generation 3 | `products` schema, expiry + report domain, builders | done |
| 2 | Generation 4 tenancy | `stores`, `members`, `product` v4, `v3 -> v4` migration | done |
| 3 | RBAC | owner derived from the store, manager/staff roles, no ownership grant path | done |
| 4 | Rules | tenant isolation, four generation guards, field parity by test | done |
| 5 | Application | store bootstrap, team screen, role-gated UI | done |
| 6 | Camera scanning | `BarcodeDetector` pipeline, permission states, manual fallback | done |
| 7 | Delivery | typecheck, 131 tests, build, browser verification | done |
| 8 | Rules proof | 41 emulator-backed allow/deny tests (Java installed) | done |
| 9 | Live | published to Freebuff Sites, verified in Chromium, local-demo mode | done |

## Decisions taken (and why)

- **Ownership is derived, not stored twice.** `stores.ownerId` is the only
  source. A membership document cannot grant ownership, so "the creator is
  automatically a full owner" needs no bootstrap write that could half-fail, and
  there is no document a client could forge to become an owner.
- **Roles are owner / manager / staff**, and the boundary is drawn at what a
  shop actually needs: managers run the shelf, staff can look, only the owner
  manages people and the store.
- **Each document family carries its own generation.** A single global number
  would force unrelated families through no-op migrations and leave the rules
  comparing four shapes against one constant.
- **`v3 -> v4` renames `ownerId` to `createdBy`** instead of inventing a store
  id. The store is carried by the document path, which is the only truthful
  source for it on an old document.
- **Stock lives in a subcollection.** `stores/{id}/products` makes isolation a
  path fact, keeps queries single-field, and stops a `storeId` field from
  drifting away from where the document actually is.
- **Legacy top-level products stay readable**, read-only, for their owner. No
  data is lost; moving them is an Admin SDK backfill, not a client action.
- **No bundled barcode decoder.** The platform detector is hardware-backed;
  where it is absent the UI asks for digits instead of shipping 300 KB that
  still cannot see in the dark.
- **Scan accept/reject logic lives in the contract, not the component.** Noise
  rejection, single-emit, stop and slow-frame races are unit-tested at a fixed
  clock; only permission plumbing lives in the browser layer.

## Verified

- `npm run typecheck` — contract and web, exit 0.
- `npm test` — 131 tests: upcast chains, v3→v4, product/store/member schemas,
  roles and capabilities, tenant builders, scan loop, expiry/report, rules
  drift and field parity.
- `npm run test:rules` under the Firestore emulator — 41 tests: signed-out
  denial, owner derivation, store hand-over refused, manager/staff boundaries,
  self-granted membership refused, role `owner` unwritable, generation
  pinning, schema pollution, size limits, frozen authorship, legacy products
  read-only, server-only collections.
- `npm run build` — production bundles, no warnings.
- Chromium, real browser, synthetic camera stream: scan fills the barcode,
  permission refusal and missing-detector states render, no console errors.
- Chromium end to end: seed → add → edit → delete → report, persistence across
  reload, owner badge, team list.

## Not verified, and why

- **Rules allow/deny behaviour — now verified.** A JRE was installed outside the
  repo and `packages/rules-test` runs 41 assertions against the emulator. This
  needs Java on any machine that runs it; `npm test` stays Java-free.
- **Optical decoding on a real phone camera.** No physical camera here. The
  pipeline is exercised with a synthetic stream and a detector stub; the
  platform detector itself is called but the frames are not a printed barcode.
- **Real Firebase sign-in.** Needs a project and `firebase login` on your
  machine.

## Deployed

https://sediba-spar-express-322uwm.freebuff.site (production) and
https://sediba-spar-express-322uwm-preview.freebuff.site (preview).

Verified on the live origin: title, generated assets, security headers, SPA
deep-link fallback, demo sign-in, owner badge, scan filling the barcode field,
add, and persistence across reload, with no console or page errors.

It is a **demo** until Firebase exists: no account, no shared data, everything
in the visitor's localStorage. The Firebase deploy is still blocked on a
project credential — not on code.

## Deliberately out of scope

Photo thumbnails per line, the old admin/merchant split (superseded by roles),
per-line action checklists, Cloud Functions for user lookup, Data Connect.
