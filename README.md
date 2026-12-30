# REFINER — Sediba SPAR Express

REFINER is a multi-tenant stock and expiry application for small stores. It
uses a schema-generation contract for its Firestore data and includes a
browser-only demo mode backed by `localStorage`.

## Run locally

```bash
npm ci
npm run dev
```

The app starts on `http://localhost:3007`. With no `VITE_FIREBASE_*`
values, it runs in local-demo mode. Copy `apps/web/.env.example` to
`apps/web/.env.local` and fill in a Firebase web app config to use Firestore.
Set `VITE_FIREBASE_EMULATORS=true` for the local Auth and Firestore emulators.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

The contract suite has 131 tests and does not require Firebase or Java.

For the emulator-backed rules suite:

```bash
npm run emulators
```

In a second shell, run:

```bash
PATH="$HOME/tools/jre/bin:$PATH" \
  npx -y firebase-tools@latest emulators:exec --only firestore \
  --project demo-refiner "npm run test:rules"
```

## Supabase ownership rule

The live Supabase project is `rmknyuckyvpmexrerdjf` (`my-app`).

- Each store has exactly one owner. The owner is the single `public.profiles`
  row with `store_id` set and `role = 'Owner'` (case-insensitive). Ownership
  never comes from `store_members`. The Owner profile gets owner access on
  every sign-in, even if their `store_members` row is missing.
- Sediba Express (`5ed1ba00-0000-4000-8000-000000000001`) belongs to Katlego
  Mothiba (`katlegojosh@gmail.com`, uid
  `523bb838-d059-4e99-a084-31133eda2605`). The demo account
  `owner@sediba.example` is a Manager, not an owner.
- `supabase/migrations/20261230_owner_access_and_team_names.sql` repairs the
  data, adds unique indexes and triggers that protect the owner and stop a
  second owner, and adds the `list_team_members(store_id)` function that
  returns team names only to a caller who belongs to the store.
- `supabase/seed.sql` is the corrected seed fixture for a fresh database. It
  keeps one owner per store and never makes the demo account an owner.

## Documentation

- `AGENTS.md` describes the repository architecture, schema generations,
  tenant roles, and verification rules.
- `FIREBASE-SETUP.md` is the credential and deployment runbook.
- `PLAN.md` records the implementation plan and completed verification.
