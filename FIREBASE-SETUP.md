# REFINER → Real Firebase Store: Credential-Ready Runbook

Everything below is derived from the code in this repo (commit `e96a0a8`):
`apps/web/src/lib/firebase.ts`, `apps/web/.env.example`, `firebase.json`,
`.firebaserc`, `firestore.indexes.json`, `AGENTS.md`. Nothing here needs a
design decision — only credentials.

That commit was re-verified after a fresh `npm ci`: `npm run typecheck` exit 0
(contract, web, rules-test), `npm test` 131/131 passing, `npm run build` exit 0
(`apps/web/dist`).

**The one hard precondition:** the app is a static SPA that talks to Firestore
directly from the browser. It needs exactly four public values inlined at build
time. Until they exist, it runs the local demo adapter by design.

```
firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)
```

So setting env vars alone changes nothing on the live site — **the bundle must be
rebuilt** because Vite inlines `VITE_*` at build time.

---

## 0. Current state (the starting point)

| Thing | Value |
| --- | --- |
| Live site | https://sediba-spar-express-322uwm.freebuff.site |
| Preview | https://sediba-spar-express-322uwm-preview.freebuff.site |
| Sites site id | `3f2b6c1e-9a4d-4e77-8b21-5c0d9e4f7a13` |
| Hosting | Freebuff Sites (`deploy/worker.js` + `deploy/manifest.json`) — *not* Firebase Hosting |
| Data layer | `createLocalRepository()` (localStorage), because no `VITE_FIREBASE_*` |
| `.firebaserc` | `refiner-dev` — a **placeholder**, must be replaced |
| `apps/web/.env.local` | absent |
| Rules | `firestore.rules` present and emulator-tested, never deployed anywhere |

---

## 1. Credentials you must supply

| Need | Where it goes |
| --- | --- |
| Firebase project id (new or existing) | not secret — appears in `.firebaserc` and in the bundle |
| Firebase CLI auth for deploys | `FIREBASE_TOKEN` **or** a service-account JSON via `GOOGLE_APPLICATION_CREDENTIALS` + `FIREBASE_PROJECT_ID` |
| 4 web-SDK values | **Freebuff → Settings → Project settings → Secrets**, named `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (or `apps/web/.env.local`, gitignored, for local builds) |

Put secrets in **Freebuff → Settings → Project settings → Secrets**, never in
chat, never in a committed file. `firebase login` cannot run in a cloud
workspace — it needs an interactive browser. A service account with the
*Firebase Admin* + *Firebase Hosting Admin* + *Cloud Datastore Owner* roles
covers rules/indexes deploys; `FIREBASE_TOKEN` from `firebase login:ci` on your
own machine also works (deprecated upstream but still accepted).

---

## 2. Create the project and the web app

**Console route (recommended once):**
[console.firebase.google.com](https://console.firebase.google.com) → *Add
project* → name it e.g. `sediba-spar` → (Analytics optional, the app does not
use it) → create.

**CLI route:**

```bash
npx -y firebase-tools@latest projects:create sediba-spar --display-name "Sediba SPAR Express"
```

Register a **Web** app and capture its config:

```bash
npx -y firebase-tools@latest apps:list web --project sediba-spar
npx -y firebase-tools@latest apps:create web "Sediba SPAR Express web" --project sediba-spar
npx -y firebase-tools@latest apps:sdkconfig web <appId> --project sediba-spar
```

The last command prints `apiKey`, `authDomain`, `projectId`, `storageBucket`,
`messagingSenderId`, `appId`. **Only four are used by this app** — ignore the
rest; `firebase.ts` reads nothing else.

---

## 3. Enable Email/Password auth and authorize the site origins

`AuthScreen.tsx` calls `createUserWithEmailAndPassword` and
`signInWithEmailAndPassword` — that is the only provider needed.

1. Console → **Authentication** → *Get started* → **Sign-in method** → enable
   **Email/Password** (leave "Email link" off).
2. Console → **Authentication** → **Settings** → **Authorized domains** → add
   both, exactly:

```
sediba-spar-express-322uwm.freebuff.site
sediba-spar-express-322uwm-preview.freebuff.site
```

`localhost` is pre-authorized and already covered for local dev. **Skipping this
step is the single most common failure** — sign-in dies with
`auth/unauthorized-domain` and the app looks broken when it is only
misconfigured.

---

## 4. Create the Firestore database

Console → **Firestore Database** → *Create database* → **Production mode**
(rules are deployed in the next step, so do not stay in test mode) → pick a
region close to the shop, e.g. `europe-west1` or `africa-south1` → Create.

CLI equivalent:

```bash
npx -y firebase-tools@latest firestore:databases:create default \
  --location europe-west1 --project sediba-spar
```

---

## 5. Point the repo at the project

From the repo root:

```bash
npx -y firebase-tools@latest use sediba-spar
```

That rewrites `.firebaserc` from the `refiner-dev` placeholder to your id.
Commit that change — it is not a secret.

---

## 6. Deploy rules and indexes — **before** any client writes

Order matters: deploy the rules first, so the app never runs against the
permissive default.

```bash
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project sediba-spar
```

What lands:

- `firestore.rules` — tenant isolation, four generation guards, field parity,
  `migrations/**` and `audit/**` denied to clients entirely.
- `firestore.indexes.json` — one **collection-group** single-field index on
  `members.uid`. This is not decorative:
  `createFirestoreRepository().listStores()` runs
  `query(collectionGroup(db, "members"), where("uid", "==", uid))`, so without
  it a manager/staff user gets a failed query instead of their store list.

Verify:

```bash
npx -y firebase-tools@latest firestore:indexes --project sediba-spar   # lists deployed indexes
```

Then in the console: **Firestore → Rules** should show the deployed ruleset
with a fresh timestamp, and the *Rules Playground* should refuse a signed-out
read of `stores/{any}`.

Index builds can take a few minutes; collection-group indexes are usually
seconds.

---

## 7. Env values

Create `apps/web/.env.local` (gitignored — `.env.*` is excluded, `!.env.example`
is the only exception):

```dotenv
VITE_FIREBASE_API_KEY=<apiKey>
VITE_FIREBASE_AUTH_DOMAIN=<projectId>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<projectId>
VITE_FIREBASE_APP_ID=<appId>
VITE_FIREBASE_EMULATORS=false
```

These are **public by design** — a Firebase web API key identifies the project,
it does not authorize anything; `firestore.rules` is the security boundary. Do
not put a service account or admin token in any `VITE_*` variable, because those
are inlined into the shipped JavaScript.

`VITE_FIREBASE_EMULATORS=true` is only for local emulator work — never for the
deployed build.

### For the deployed bundle

The build runs in a cloud workspace, so the values have to reach that shell. Put
the same four names in **Freebuff → Settings → Project settings → Secrets** — a
saved secret arrives as an environment variable on the *next* message, not the
current one. `npm run build:deploy` (section 9) picks them up from the
environment, or from `apps/web/.env.local` if that file exists locally.
It is deliberately strict: it refuses to build when any of the four is empty,
refuses when `VITE_FIREBASE_EMULATORS=true`, and refuses to stage the output
unless the project id is actually present in the built JavaScript.

---

## 8. Prove it against the emulator first (free, no deploy)

```bash
npm ci
npm run emulators          # Auth :9099, Firestore :8080, UI :4000
# in a second shell, with VITE_FIREBASE_EMULATORS=true in apps/web/.env.local:
npm run dev                # http://localhost:3007
```

Emulator quirks that are not bugs: any `projectId` works with the emulators, and
the API key/appId only have to be non-empty strings so `firebaseConfigured` is
true.

Do the full walkthrough there: sign up → create store (you become owner
automatically) → add a line → reload → report → sign up a second account → add
it by uid as `staff` → confirm staff cannot see *Add* or *Team*.

Also re-run the two suites the plan relies on:

```bash
npm run typecheck
npm test                                     # 131 contract tests, no Java needed
# rules behaviour (needs a JRE at ~/tools/jre):
PATH="$HOME/tools/jre/bin:$PATH" npx -y firebase-tools@latest emulators:exec \
  --only firestore --project demo-refiner "npm run test:rules"
```

---

## 9. Rebuild with the real config baked in

```bash
npm ci                        # if node_modules is absent (a fresh cloud workspace always is)
npm run build:deploy          # strict build, then stage into deploy/public
```

`build:deploy` runs `tsc --noEmit && vite build` and then greps the emitted
JavaScript for the project id. A missing value or a stale build never reaches
`deploy/public`: the script exits non-zero and stages nothing. If you ever build
by hand, do that check yourself (a stale build is the second most common
failure):

```bash
grep -rl "<your-project-id>" apps/web/dist/assets | head
```

If that prints nothing, the env was not read — `.env.local` when building by
hand belongs at `apps/web/.env.local`, not the repo root.

Optional local proof of the production bundle: `npm run preview -w @refiner/web`
and open `http://localhost:3007`. The topbar data-source tag must read
**Firestore**, not **Local demo**, and the footer must read "Enforced by
firestore.rules".

---

## 10. Redeploy to Freebuff Sites

The site is hosted on Freebuff Sites, so this is not a
`firebase deploy --only hosting` — the Firebase hosting config in
`firebase.json` is there for the day you move.

`npm run build:deploy` already staged the build: it wipes and refills
`deploy/public/` from `apps/web/dist`, so deploy the manifest as-is.

`deploy/public/` is gitignored and is exactly what the Worker serves. Then
deploy `deploy/manifest.json` to the preview environment of site
`3f2b6c1e-9a4d-4e77-8b21-5c0d9e4f7a13`, verify on the preview URL, and only then
publish the same build to production.

`deploy/worker.js` supplies the SPA fallback plus the headers the scanner needs
(`Permissions-Policy: camera=(self)`); keep it — a plain static host without that
header will break the camera on some browsers.

---

## 11. Post-deploy verification (what "done" looks like)

On the live origin, in a fresh browser profile:

1. Data-source tag reads **Firestore**; footer reads "Enforced by
   firestore.rules".
2. Demo button ("Open local demo") is gone — it renders only while
   `firebaseConfigured` is false.
3. Sign up with a real email → *Create store* → you are labelled **Owner**.
4. Add a line, reload the page: the line survives (proves it is in Firestore,
   not localStorage — a hard reload in a different browser profile is the real
   test).
5. Second account added by uid as `staff` → can read, cannot see *Add* or
   *Team*.
6. Scanning: over https the camera prompt appears; a refusal renders the
   permission message rather than an error.

**Expect the store to be empty.** The demo's localStorage data does not migrate
— the first real store is created by the first real sign-in.

---

## 12. Failure modes, decoded

| Symptom | Cause | Fix |
| --- | --- | --- |
| Tag still says **Local demo** after redeploy | bundle built without `.env.local`, or env set but not rebuilt | step 9, check with the `grep` |
| `auth/unauthorized-domain` | site host not in Authorized domains | step 3, both hostnames |
| `auth/operation-not-allowed` | Email/Password provider off | step 3 |
| `Missing or insufficient permissions` on first read | rules not deployed, or deployed to a different project | step 6 with `--project` |
| Store list fails only for manager/staff | collection-group index missing | step 6, `firestore:indexes` |
| `The query requires an index` with a console link | index not finished building | wait, then retry |
| Camera says it cannot reach a camera | page served over http | must be https or localhost |
| `firebase: not configured` thrown in console | only one/two of the three required values set | all three of apiKey, projectId, appId |

---

## 13. Explicitly out of scope for this runbook

- **Data migration.** Demo localStorage data is not importable; nothing writes
  it anywhere.
- **Legacy backfill.** Top-level `products/**` (generation 3) stay read-only for
  their owner. Moving them under a store is an Admin SDK job that has not been
  written. Rules already deny clients that path.
- **Team invites by email.** `TeamPanel` asks for a Firebase **uid**, because
  listing users requires the Admin SDK. That decision is still open.
- **Hosting move to Firebase Hosting.** `firebase.json` is ready for
  `firebase deploy --only hosting`; it is not part of this switch, and App
  Hosting would need Blaze.
- **App Check, custom claims, Cloud Functions.** None are needed for the
  demo→real switch.
