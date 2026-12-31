# Roulo catalogue maintenance

The older manual updater reads `/game-maps/byKey.json`. That feed is incomplete compared with Roulo's rendered slots page, especially for Engine studios. Do not use a successful static-feed refresh as proof that the current releases are present.

The supplemental catalogue in `data/roulo-catalogue-updates.json` is merged with the database catalogue at read time. Existing database records win, missing artwork can be filled, and administrator overrides are applied last. No games or historical hunt references are deleted. Engine route identifiers retain their existing format, so the slot picker's Engine grouping continues to work.

`scripts/roulo-catalogue-refresh.mjs` opens the normal public listing with standard Chromium and reads the public catalogue and Engine responses loaded by that page. It includes the separate `meta.newReleases` records as well as the main entries map. It never logs in, solves challenges, rotates proxies or changes browser fingerprints. It stops on restricted catalogue access or incomplete feeds. Image failures are recorded; new games with unavailable artwork remain selectable with a placeholder. Successful images are validated, resized to at most 480px wide, and hosted on this site.

The GitHub workflow is scheduled for 08:23 UTC daily, with manual dispatch available. It needs no website or database secrets. It commits only the supplemental catalogue and artwork; the existing Vercel integration publishes those commits. A failed collection never commits changes. Reports are retained as workflow artifacts for 14 days. GitHub schedules can be delayed and are not an exact-time guarantee.

Deployment acceptance requires a successful hosted collection **and** confirmation that its resulting commit deploys successfully. Creating the schedule alone does not establish that automatic updates work. Roulo may restrict cloud-hosted browser access; if so, obtain an approved current catalogue feed or permission for the updater before representing the hosted job as operational.

For a user-authorized manual recovery, collect actual public game cards through the built-in browser and save their `href`, image `alt` as `title`, and `src` as `imageUrl` into a JSON array. Then run the refresher with `--snapshot path/to/cards.json`. Optional `--assets path/to/manifest.json` consumes image files already exported by the browser. Neither option requires database write access.

Validation: `node scripts/roulo-catalogue-plan-tests.cjs`, `npx tsc --noEmit`, and `npm run build`. After deployment, verify `/api/catalogue?all=true` contains every supplemental identifier and test the new hosted image URLs. Never invoke a live giveaway or alter luck as a release test.
