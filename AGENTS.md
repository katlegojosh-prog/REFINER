# REFINER — agent routing

SEDIBA SPAR EXPRESS: a multi-tenant stock and expiry app with a codebase
designed to live across several schema generations. Firestore is the datastore.
Data Connect / Postgres is a later generation and is **not** built.

## The generation contract

1. **Every document carries `schemaVersion` (int) and `updatedAt`.** Rules
   reject documents without an envelope.
2. **All reads go through the contract.** `upcast()`, `upcastProduct()`,
   `upcastStore()`, `upcastMember()`. Never call `data()` and hand-roll checks.
   Throwing on a bad document is correct: a silently dropped shelf line makes
   the count wrong.
3. **All writes are at the family's current generation.** Clients cannot create
   an old generation, and cannot change `schemaVersion` on update — the rules
   enforce both. Build documents with the `create*` / `update*` builders.
4. **Never edit a released schema file.** `v1.ts`, `v2.ts`, `v3.ts`,
   `product-v3.ts`, `product-v4.ts`, `store-v4.ts`, `member-v4.ts` each describe
   one generation forever. A new shape gets a new file plus an upcaster.
5. **Upcasters are pure and forward-only.** No I/O, no `Date.now()`, no
   `randomUUID()`. `v3 -> v4` is the model case: it could not invent a store id
   for an old product, so the store is carried by the document path instead.
6. **Unknown fields survive reads.** Schemas use `.catchall(z.unknown())`.
   Writes stay strict: rules use `hasOnly([...])` and the contract's `*_FIELDS`
   lists are the same lists, asserted by test.
7. **Each document family has its own generation,** declared in `current.ts`
   and mirrored by a function in `firestore.rules`. Four constants, four rules
   functions, one drift test. Never collapse them into one global number: a
   store bump must not force a record migration.

Current: records **3**, products **4**, stores **4**, members **4**.

## Tenant model

```
stores/{storeId}                     ownerId is the only source of ownership
stores/{storeId}/members/{uid}       role: manager | staff   (never owner)
stores/{storeId}/products/{id}       generation 4 stock lines
records/{id}                         generation 3 harness collection
products/{id}                        LEGACY gen 3, read-only for its owner
```

| Role | read | write stock | delete stock | manage team | manage store |
| --- | --- | --- | --- | --- | --- |
| owner (from `stores.ownerId`) | yes | yes | yes | yes | yes |
| manager | yes | yes | yes | no | no |
| staff | yes | no | no | no | no |

**The creator of a store is its owner, automatically.** Ownership is derived
from `stores.ownerId`; there is no membership document for the owner and no
write path that can grant ownership. This is deliberate: it removes a class of
privilege-escalation bug and a bootstrap write that could half-fail. The rules
also refuse a member document whose `uid` is the caller's own.

`migrations/**` and `audit/**` are denied to clients entirely; the Admin SDK
bypasses rules, which is how a backfill is meant to write.

## Layout

```
packages/contract/
  src/schema/            one file per generation per family (never edited)
  src/domain/            expiry + report, roles, tenant builders, scan loop
  src/*.test.ts          contract, migration, role, rules-drift tests
  fixtures/              v1 and v2 records, v3 product
apps/web/                Vite + React + Firebase
  src/data/              ShopRepository interface, Firestore adapter, local adapter
  src/lib/scanner.ts     camera + BarcodeDetector + permission states
  src/components/        screens
firestore.rules          tenant isolation, generation guards, field validation
firestore.indexes.json   collection-group index on members.uid
firebase.json            emulators + static hosting for apps/web/dist
```

## Verification

```
npm run typecheck   # tsc --noEmit for contract + web + rules tests
npm test            # 131 tests, no Firebase, no Java
npm run build       # production build to apps/web/dist
npm run dev         # Vite on :3007

# rules behaviour: starts the emulator, runs 41 tests, shuts it down
PATH="$HOME/tools/jre/bin:$PATH" \
  npx -y firebase-tools@latest emulators:exec --only firestore \
  --project demo-refiner "npm run test:rules"
```

Two layers guard the rules, and they catch different things:

1. `packages/contract/src/rules.contract.test.ts` parses `firestore.rules` and
   compares all four generation constants and all three field lists against
   TypeScript. No Java. Runs everywhere.
2. `packages/rules-test` runs real allow/deny assertions against the Firestore
   emulator: tenant isolation, role escalation, generation pinning, schema
   pollution, size limits, legacy products, server-only collections.

**Rule behaviour needs Java.** This workspace installs a Temurin JRE at
`~/tools/jre` (outside the repo, so it is not committed and does not survive an
archive). Reinstall with:

```
curl -fsSL "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jre/hotspot/normal/eclipse" \
  | tar -xz -C ~/tools/jre --strip-components=1
```

## Scanner

- Decoding uses the platform `BarcodeDetector`; there is no bundled decoder.
  Where it is missing the UI says so and asks for the digits.
- The accept/reject logic (`createBarcodeScanLoop`, `shouldAcceptScan`) is in
  the contract and unit-tested: noise rejection, single-emit, stop, slow frame
  after stop, no stacked timers.
- Three browser scenarios were verified by hand in Chromium against a synthetic
  camera stream: scan fills the field, `NotAllowedError` shows the permission
  message, missing `BarcodeDetector` shows the unsupported message. Reproduce
  with anything that can stub `navigator.mediaDevices.getUserMedia` and
  `window.BarcodeDetector` before load. **Real optical decoding on a phone is
  unverified.**
- Camera permission requires https (or localhost). A preview over http will
  report the "cannot reach a camera" state, correctly.

## Running the app

- No `VITE_FIREBASE_*` → local demo: same generation-4 documents, same
  builders, same role logic, storage in localStorage. A demo, not a store.
- `VITE_FIREBASE_EMULATORS=true` → Auth :9099, Firestore :8080.
- Real project: `npx -y firebase-tools@latest apps:sdkconfig web <app-id>` into
  `apps/web/.env.local`. Never commit that file.

## Commit identity

Every commit on `main` must use author and committer name **Katlego Mothiba**
and email **<katlegojosh@gmail.com>**. Vercel rejects automatic git deploys
from other identities with `COMMIT_AUTHOR_REQUIRED`.

```
git config user.name "Katlego Mothiba"
git config user.email "katlegojosh@gmail.com"
```

## Deployment

Live (published, verified in Chromium):

| Environment | URL |
| --- | --- |
| production | https://sediba-spar-express-322uwm.freebuff.site |
| preview | https://sediba-spar-express-322uwm-preview.freebuff.site |

- Site id `3f2b6c1e-9a4d-4e77-8b21-5c0d9e4f7a13`, hosted by Freebuff Sites.
- `deploy/worker.js` serves the static build and falls back to `index.html` for
  deep links; it also sets `Permissions-Policy: camera=(self)`, which the
  scanner needs.
- `deploy/public/` is a copy of `apps/web/dist` and is gitignored.
- **It runs in local-demo mode** because no `VITE_FIREBASE_*` config exists:
  data lives in the visitor's browser. Do not describe it as a working store
  until Firebase is wired.

Redeploy after a code change:

```
npm run build && rm -rf deploy/public && mkdir -p deploy/public \
  && cp -r apps/web/dist/. deploy/public/
```

then deploy `deploy/manifest.json` to the preview environment and publish.

To make the live site a real store, in order: supply Firebase credentials,
create the project + Firestore database, deploy rules and indexes, write
`apps/web/.env.local` from `apps:sdkconfig web <app-id>`, rebuild, redeploy.

## Firebase skills — routing

The 15 skills in `.agents/skills/` are vendored from `firebase/agent-skills` and
pinned in `skills-lock.json` with per-file hashes. **Do not edit them.** Any edit
is overwritten or invalidated by the next `npx skills update`.

| Need | Skill |
| --- | --- |
| CLI install, login, project create/switch, app config files | `firebase-basics` |
| Deploy a Next.js/Angular SSR app | `firebase-app-hosting-basics` |
| Static site hosting | `firebase-hosting-basics` |
| Data model, indexes, Firestore SDK usage | `firebase-firestore` |
| Sign-in and auth flows | `firebase-auth-basics` |
| Author new security rules | `firestore-rules-creation` |
| Audit existing rules | `firebase-security-rules-auditor` |
| Next/Angular/Remix SSR integration | `firebase-ssr` |
| Event logging, user properties, screen views | `firebase-analytics` |
| Crash reporting per platform | `firebase-crashlytics` |
| Remote-configurable flags and model names | `firebase-remote-config-basics` |
| Gemini from client SDKs, App Check | `firebase-ai-logic-basics` |
| Postgres + GraphQL data layer (generation 2, later) | `firebase-data-connect` |
| iOS SwiftPM project setup | `xcode-project-setup` |
| Porting a Firebase Extension into the Functions codebase | `extension-to-functions-codebase` |

Rules work: author with `firestore-rules-creation`, then audit with
`firebase-security-rules-auditor`. They are a pair, in that order.

## Known constraints

- **`firebase login` cannot run here.** It needs an interactive browser/TTY.
  A deploy needs either `FIREBASE_TOKEN` or a service-account JSON plus
  `FIREBASE_PROJECT_ID` supplied as project secrets.
- **`.firebaserc` holds the placeholder `refiner-dev`** — set the real project
  id before deploying, or pass `--project`.
- **The app is live on Freebuff Sites, in local-demo mode.** See Deployment.
  `firebase.json` is still ready for
  `firebase deploy --only hosting,firestore:rules,firestore:indexes` the moment
  a project credential exists. App Hosting would need Blaze.
- **Legacy top-level `products` are read-only.** Moving them under a store is an
  Admin SDK backfill, deliberately not a client action.
- Adding a team member needs the person's Firebase uid: listing users requires
  the Admin SDK, which is a Cloud Function decision that has not been made.
