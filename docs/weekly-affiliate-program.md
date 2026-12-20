# Weekly affiliate program — local review

Not released. Do not apply migrations, push the branch or trigger Discord updates until the user approves production release.

## Schedule and history

The saved leaderboard start is the weekly anchor. The live settings read on 20 December 2026 use `2026-12-05T00:00:00Z` (4 December, 7pm EST). Each monthly cycle contains four half-open ranges. Weeks 1–3 last seven days; Week 4 lasts until the next monthly reset:

- Week 1: 5–12 December
- Week 2: 12–19 December
- Week 3: 19–26 December
- Week 4: 26 December–5 January

These UTC dates correspond to 4/11/18/25 December at 7pm EST, ending 4 January at 7pm EST. EST is the fixed UTC−5 offset. The cycle restarts on the 4th at 7pm EST every month.

Roulo's date-only `end_at` is inclusive, so those completed weeks are requested as 5–11 and 12–18 December. Both real historical requests returned valid weighted wager data. These are reconstructed standings, not immutable snapshots captured at the time. The provider may revise historical data. The existing monthly prize archives remain available.

The new resolver resolves all active site, rewards and qualification ranges within this monthly four-week cycle automatically. It does not require a monthly manual reset. Archived weekly prizes default to the announced $350/$175/$75 unless an explicit archived prize override exists.

## Announced rewards

- Weekly leaderboard: $350 / $175 / $75 ($600).
- Wager milestones: $1,000 → $5; $2,500 → $10; $5,000 → $20; $10,000 → $35. Existing milestone stacking is preserved ($70 for completing all four).
- Slot-call monsters: $500 → $5; $1,000 → $10; $2,500 → $20. Progress still uses called-slot winnings, not wager.
- Affiliate: at least $50 weighted wager in either the current or previous week. Daily $50 bonus buy, 50/50 with $20 guaranteed; weekly wager and monster rewards; prediction winners.

VIP is retired from active qualification, badges and new draws. Historical records and both existing luck columns remain intact. The regular/affiliate wallet keeps its accumulated balance; linked Twitch/Kick identities still use the same wallet. A below-threshold user may enter and win. Their warning appears beside the winner's draw-time weight and is saved in the winner snapshot so later weeks do not alter it. Missing qualification data is labelled unavailable, never falsely below $50.

Poker, Community Hunt and Snake Drafts are removed from menu/admin navigation; their saved data is not deleted. Engine replaces NetEnt among the ten featured providers. NetEnt remains available outside the featured ten.

Twitter giveaways start clean, reveal the URL and wheel/list only during an active giveaway, and return to recent winners on Done. Completed records remain saved. Only the Twitter wheel changes to purple/black/white; the cash wheel retains its original palette and behaviour.

## Discord

The existing five-minute database job calls the same `refresh_discord_leaderboard()` function. The prepared replacement reads `/api/leaderboard?format=discord-weeks` and edits four fixed message positions, WEEK 1 through WEEK 4, oldest first and newest last. These are the four weeks of the current monthly cycle, including upcoming weeks. Each embed shows exact EST start/end times, COMPLETED/ACTIVE/UPCOMING status and a live Discord relative countdown for time left or time until start. Week 4 can be longer than seven days.

The first position reuses the message ID in the existing checked-in updater (`1570066488717607003`); verify that this is still the live webhook-owned message before release. Additional positions are created sequentially. A PostgreSQL advisory lock prevents overlapping refreshes. IDs persist between runs, including partial failures. Uncertain new-message requests block automatic creation retries for manual reconciliation. Existing posts are not deleted. Earlier week content is refreshed from Roulo; these Discord messages show the current monthly cycle, not permanent history.

The old single-message CLI refuses to publish a weekly board so it cannot overwrite one of the four slots. `--preview` and `--preview-weeks` remain read-only. No Discord calls were made during development; the database publisher was exercised with mock HTTP functions in isolated PostgreSQL.

## Validation and release dependencies

- `npx tsc --noEmit`
- `npm run test:weekly-program`
- `npm run test:x-giveaway`
- Existing weekly wager, monster claims, provider date/cache, profile outage, shared wallet and tracker tests.
- `scripts/weekly-program-db-tests.cjs` and `scripts/discord-weekly-db-tests.cjs`: set `PGLITE_MODULE_PATH` to an existing PGlite package, or use an existing installation resolvable as `@electric-sql/pglite`. No production database access.

Prepared migrations, in order:

1. `20261220173507_weekly_affiliate_program.sql`: shared SQL weekly resolver, claim validation, atomic program conversion preserving history and luck.
2. `20261220174829_weekly_discord_leaderboard_posts.sql`: private four-position message state and replacement cron function. The migration does not itself send messages, but the existing scheduled job will use the new function after application.

Production release must coordinate app deployment and migrations; do not apply either migration during local review. Before a separately approved release, back up settings, verify the existing Discord message and cron ownership, stage the application, apply the migrations and verify public API dates/claim configuration before allowing the publisher to run. Do not run an actual giveaway draw or reward claim as a release smoke test.

Local preview: `http://localhost:3200/#home`. The review environment blocks live writes. Local weekly settings are seeded in ignored `.local/community-hunts.json`, with the prior local file backed up. Only public settings and read-only historical provider data were fetched from production.
