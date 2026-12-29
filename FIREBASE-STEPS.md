# Firebase: the exact steps to leave local-demo mode

The long version is in [FIREBASE-SETUP.md](FIREBASE-SETUP.md). This is the short
list. Nothing here is done yet, and nothing can be done from a cloud shell: the
console and `firebase login` need your own account and a browser.

Do not invent a project id. Use the id that the console gives you.

## 1. Project settings (console)

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add
   project** → name it e.g. `Sediba SPAR Express`. Copy the **project id**
   (looks like `sediba-spar-express-1a2b3`).
2. **Build → Authentication → Get started → Sign-in method** → enable
   **Email/Password**. Leave the other providers off.
3. **Authentication → Settings → Authorized domains** → add both:
   - `sediba-spar-express-322uwm.freebuff.site`
   - `sediba-spar-express-322uwm-preview.freebuff.site`

   `localhost` is already there. If you skip this, sign-in fails with
   `auth/unauthorized-domain`.
4. **Build → Firestore Database → Create database** → **Production mode** →
   region near the shop (e.g. `europe-west1` or `africa-south1`).
5. **Project settings → Your apps → Web (`</>`)** → register a web app. The SDK
   config it shows has `apiKey`, `authDomain`, `projectId`, `appId`. The app uses
   only those four.

## 2. CLI steps (your own machine)

```bash
npx -y firebase-tools@latest login          # opens a browser, on your machine
npx -y firebase-tools@latest use <project-id>   # rewrites .firebaserc
```

`.firebaserc` currently says `refiner-dev`. That is a **placeholder**, not a real
project. `firebase use <project-id>` (or `firebase use --add`) replaces it. The
file is not a secret; commit the change.

Then deploy the rules and the index, before any client writes:

```bash
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project <project-id>
```

## 3. Web SDK config

```bash
npx -y firebase-tools@latest apps:list web --project <project-id>
npx -y firebase-tools@latest apps:create web "Sediba SPAR Express web" --project <project-id>
npx -y firebase-tools@latest apps:sdkconfig web <appId> --project <project-id>
```

Put the four values in `apps/web/.env.local` (gitignored):

```dotenv
VITE_FIREBASE_API_KEY=<apiKey>
VITE_FIREBASE_AUTH_DOMAIN=<projectId>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<projectId>
VITE_FIREBASE_APP_ID=<appId>
VITE_FIREBASE_EMULATORS=false
```

For the deployed site, save the same four names in **Freebuff → Settings →
Project settings → Secrets**, then rebuild: `npm run build:deploy`. Vite inlines
these values at build time, so changing the secret without a rebuild changes
nothing.

## 4. What "done" looks like

The topbar tag reads **Firestore**, not **Local demo**. Sign up, create a store,
add a line, reload: the line is still there. The store starts empty — demo
data does not move.
