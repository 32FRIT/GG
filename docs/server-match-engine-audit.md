# Server match migration — verified environment audit

Date: 2026-12-12
Branch: `server-match-engine-test2`

## Environment safety

- Supabase account currently exposes one project: `GG Project` (`mprpjjfqmhfxrpgrsqai`), region `eu-west-1`, status `ACTIVE_HEALTHY`.
- This is the existing production project used by the published game. No separate staging/test Supabase project is currently available.
- No schema changes, test writes, Edge Function deployments, or production changes were made during this audit.
- Existing Edge Functions: `gg-season` is ACTIVE v34 with `verify_jwt=true`; `send-push` is ACTIVE v21.
- Every inspected table in `public` has RLS enabled.

## Existing match-related storage

- `gg_matches` contains only `id, host_id, guest_id, created_at, mode`.
- `gg_match_picks` contains `match_id, round, user_id, card, random, created_at`.
- These are not a server match-engine session/event store.
- Mode progression currently uses existing mode-specific storage such as `gg_season_runs`, `gg_season_tickets`, `gg_season_rounds`, `gg_division_tickets`, `gg_division_matches`, `gg_tournament_runs`, and `gg_tournament_results`. These must not be repurposed as generic live match sessions.

## Verified current authority gap

The active remote `gg-season` v34 source was retrieved read-only. Its current design explicitly says the client plays the match locally, sends a mid-match change log, and the server recomputes the final result at finish. The `replayMatch` implementation consumes `opts.log` and runs the match to completion on the server after the client submits that log. This protects the final stored progression better than trusting the submitted score, but it is not live server authority: the device still controls the visible live simulation and the timing/content of its submitted changes.

The same Edge Function currently owns season, division, tournament, and lobby actions. Replacing it wholesale would risk breaking existing progression and reward flows. Any future change must preserve its full v34 source and every existing action.

## Engine boundaries confirmed in the branch

- Standard matches: `js/08-simulation.js` exposes its own deterministic `simulate(me, opp)` path.
- Coach + League: `js/06c-engines.js` exposes `window.ggEngine` and is shared by the Coach and League modes.
- Season: `js/07a-season-engine.js` exposes `window.GGSeasonEngine`.
- MyLeague: `js/15a-myleague-engine.js` exposes a distinct `window.GGMyLeagueEngine`.
- Division and tournament currently use server adapters that call `gg-season` and submit change logs for final replay.
- Online PeerJS match flow is in `js/10-network.js`; its current peer messages still participate in match coordination and cannot be treated as trusted results.

These engines are not interchangeable. The server orchestration must call the correct existing engine for each mode and preserve each engine's own rules and state.

## Next safe implementation gates

1. Connect or create a separate Supabase test project. Do not test new session tables or deploy `gg-match` against the production project.
2. Build a server-side, deterministic stepping adapter for each existing engine. The current season replay helper is a useful reference, but it is a full-match replay helper, not yet a reusable live-step adapter.
3. Add additive session/event storage only in staging, with ownership checks, sequence locking, command idempotency, expiry, and reconnect snapshots.
4. Add parity tests against frozen fixtures for every engine before wiring any mode into the new transport.
5. Keep `js/16-server-match.js` inert until a real staging endpoint passes integration, auth, replay, and reconnect tests.
6. Only then propose the production rollout; preserve the current `gg-season` actions and rewards.

## Current transport test boundary

The passing CI test on this branch verifies only the browser transport adapter's request/sequence protocol. It does not test a real Edge Function, database persistence, football calculations, or gameplay parity.
