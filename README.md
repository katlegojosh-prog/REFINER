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

## Documentation

- `AGENTS.md` describes the repository architecture, schema generations,
  tenant roles, and verification rules.
- `FIREBASE-SETUP.md` is the credential and deployment runbook.
- `PLAN.md` records the implementation plan and completed verification.
