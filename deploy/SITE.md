# The Merchant on Freebuff Sites

Live: https://merchant-sediba-ukda4b.freebuff.site
Preview: https://merchant-sediba-ukda4b-preview.freebuff.site

- Site name: merchant-sediba
- Site id: 35c824d1-ad8e-46de-b2df-4e45c4e909ff

The app is a static single-page build. `deploy/worker.js` serves the files and
falls back to `index.html` for every other path, so a refresh or a reset link
opens the app.

## The published build

`VITE_SHOW_DEMO=off` hides the demo button on the live address. A development
build leaves the flag unset, so the demo stays for local work.

`deploy/worker.js` also sets the Content-Security-Policy header on every file it
serves: the app's own files, the shop database address, and data: images.

## To publish a new build

```sh
cd apps/web && npm run build:site
cd ../.. && rm -rf deploy/public && mkdir -p deploy/public
cp -r apps/web/dist/. deploy/public/
```

Then deploy `deploy/manifest.json` to the site's preview and production
environments with the Sites tool, and publish production.

The Supabase URL and publishable key come from `apps/web/.env.local` at build
time. No secret key belongs in the build.
