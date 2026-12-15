# GG server-authoritative migration audit

Updated: 2026-12-15
Repository: 32FRIT/GG
Supabase project: mprpjjfqmhfxrpgrsqai

## Release rule

No match mode is switched to a server-authoritative runtime until the same scenarios pass before/after parity checks, control coverage, two-account online tests, reconnect tests, adversarial request tests, and browser smoke tests. This document is an audit ledger, not a claim that migration is complete.

## Current verified architecture

- `js/06b-coach.js` still owns the live match clock, event presentation, player-facing match state, local command handling, and calls into `window.ggEngine.create(...)`.
- `js/06c-engines.js` still contains the shared match calculations and exposes `window.ggEngine` in the browser.
- `js/07d-division-server.js` sends a seed at match start and submits a change log at finish. Its own source describes server replay after the local match; this is not live server authority.
- Supabase `gg-match` is deployed, but its current gate is tester-only. Standard fixture mode rejects all commands as `unsupported_command`; division mode replays a client-generated log at finish.
- The database foundation migration `gg_live_match_session_foundation` is present. Its tables are service-role-only and the commit RPC passed the earlier SQL smoke test. These tables do not, by themselves, move a running game to the server.
- No mode is being switched by this audit. Existing game paths remain unchanged.

## Coach-mode player control inventory to preserve

This inventory is derived from the current coach-mode source and must be converted into executable assertions before enabling the new runtime.

| Player capability | Current behavior / code path | Migration requirement |
| --- | --- | --- |
| Live match clock and halves | Local timer, halftime overlay, second-half action | Server owns minute, half, running/paused state; clients render authoritative updates |
| Match events, score, feed, ratings, statistics | Local engine + event application/rendering | Server emits official events and computed stats; client only renders |
| Tactical style | `openStyleSheet`, `applyOwnTactic`; build/press/line groups | Preserve every currently exposed option and exact application timing |
| Formation and lineup | `openCoachFormationSheet`, `applyCoachFormation` | Preserve legal formations, player-role checks, and lineup editing |
| Player placement / role edits | `openTacticPlayerSheet`, `applyPlacement`, swap helpers | Preserve placement rules and role compatibility |
| Substitutions | `openLineup`, `applySub`, `requestSwap` | Server validates bench membership, player availability, used players, and four-sub limit |
| Set-piece taker | `openSetPieceSheet` and set-piece selection | Preserve selectable takers and current timing/eligibility |
| Penalty taker | penalty sheet and `resolvePenalty` | Server chooses/validates taker and resolves the kick |
| Pause / resume | `openPause`, `onlinePause`, remote hold | Preserve current pause budget, sub holds, and online synchronization |
| Match exit / surrender | `askExit`, `onlineLeave` | Server determines abandonment/forfeit; never trust client result claims |
| Opponent preview | `openOppPreview` | Preserve only currently visible opponent information |
| Final stats / rematch / home | `openFinalStats` and result actions | Preserve end-of-match flow without local result authority |

Other modes (league, quick/casual, draft, season, tournament, division) need separate inventories from their own entry points; this table must not be treated as complete coverage of the entire game.

## Blocking gaps before any mode can be enabled

1. The browser still loads and executes the match engine. This violates the requested server-only runtime.
2. The division route is replay-at-finish, not a live authoritative match. A submitted log is still a client-supplied description of player actions.
3. The standard server route has no player commands; it explicitly returns `unsupported_command`.
4. No durable, resumable authoritative match state protocol is connected to the player UI.
5. No two-account browser test, disconnect/reconnect test, or before/after parity suite has been run in a real browser.
6. The existing coach UI includes more controls than the current server command API supports.
7. Supabase security checks currently report 5 anon-executable SECURITY DEFINER functions, 96 authenticated-executable SECURITY DEFINER functions, and leaked-password protection disabled. These are findings to review individually; the linter count alone does not prove each function is exploitable. See:
   - https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
   - https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
   - https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## Required acceptance tests

- Baseline deterministic fixtures for every mode: same seed, squads, commands, minute/timing, score, event sequence, substitutions, tactical changes, ratings, and rewards.
- Command contract tests: valid/invalid command, ownership, role eligibility, timing, substitution limits, set-piece/penalty selection, pause budget, exit/forfeit.
- Integrity tests: forged score/minute/event, replayed request IDs, stale sequence, duplicate commands, cross-user session access, currency/card/reward manipulation.
- Reliability tests: network loss, reconnect from snapshot + event cursor, duplicate delivery, delayed/out-of-order commands.
- Two authenticated browser sessions and a full UI smoke test per mode.
- Performance test under simultaneous sessions; verify no regression in other modes.
- Every test must pass before that mode is switched. A failed test blocks release.

## Status

- [x] Database session/event/receipt foundation created and SQL smoke-tested.
- [x] Existing coach controls inventoried at source level (initial inventory; needs executable assertions).
- [ ] Browser baseline captured.
- [ ] Server runtime implements all coach commands and authoritative simulation.
- [ ] Before/after parity suite passes.
- [ ] Two-account online and reconnect tests pass.
- [ ] Adversarial security tests pass.
- [ ] UI is connected to server snapshots/events without local match simulation.
- [ ] Any mode enabled in production.


## Live environment re-check (2026-12-15, before further rollout)

The following checks were performed against the connected Supabase project, not inferred from repository files:

- Active Edge Functions: `gg-season` version 83, `gg-match` version 1, and `send-push` version 23. The deployed `gg-match` function is JWT-protected.
- Public tables currently include `gg_live_match_sessions`, `gg_live_match_events`, and `gg_live_match_receipts`; the project table listing does **not** include `gg_live_division_match`.
- The deployed/repository `gg-match` division service attempts to read and write `public.gg_live_division_match`. Since that table is absent in the live schema, the division replay route cannot be considered operational. Its feature flag must remain off until schema, authorization, and tests are completed.
- The existing session foundation tables currently contain zero rows. This is consistent with no production mode having been migrated to them.
- The standard fixture path remains tester-gated and its command handler explicitly rejects player commands. It is not a playable authoritative match runtime.
- The existing division adapter reconstructs a match from a server-issued seed and client-submitted change log at finish. It is replay validation, not server-live simulation; it does not meet the requirement that the client only render server-owned match state.
- The currently deployed function list and schema were read successfully. No production function, game UI, or gameplay mode was changed during this re-check.

### Immediate blocker

A safe full migration cannot be completed by merely deploying the current `gg-match` function. The division route references a missing table, and the actual match engine still executes in the browser. In addition, the engine state contains runtime objects/closures and the current adapter does not define a serialized, resumable live state contract. Shipping a guessed serializer or flipping feature flags would risk corrupting live matches and changing gameplay.

### Work performed in this continuation

- Re-verified the live function inventory and schema.
- Confirmed the division table dependency is absent.
- Confirmed the existing client-side engine and replay-at-finish limitations remain.
- Kept all match-mode flags and existing player-facing game paths unchanged.

### Updated release status

- [x] Re-checked live Supabase function inventory.
- [x] Re-checked live public table inventory and required division-table dependency.
- [x] Confirmed no mode was enabled or changed.
- [ ] Build a serializable, server-owned live match state machine (including hydration across requests).
- [ ] Implement and validate the complete existing player command surface.
- [ ] Add and test the correct participant/ownership model for two-player online matches.
- [ ] Resolve the division table/schema mismatch through a reviewed migration.
- [ ] Run executable baseline/parity tests in a Deno-compatible environment.
- [ ] Run two-account browser, reconnect, abuse, and performance tests.
- [ ] Replace client match simulation with render-only snapshots/events.
- [ ] Enable any mode only after all of its acceptance tests pass.


## Follow-up: division replay storage dependency repaired (2026-12-15)

- Added migration `gg_live_division_replay_table` to create `public.gg_live_division_match`, matching the fields consumed by the existing `makeDivisionService` adapter.
- Enabled RLS and explicitly revoked all table privileges from `anon` and `authenticated`; granted the required CRUD privileges to `service_role` only.
- Added a unique owner/match key constraint, bounded unsigned-32-bit seed, JSON object/array shape checks, and owner/created index.
- Verified in the live database that the table now exists and RLS is enabled. The grants query showed no `anon` or `authenticated` table grants; `service_role` has the required access.
- Committed the reproducible SQL as `sql/gg-live-division-replay-table.sql` in GitHub (commit `2ab01a15f29f2084c62b3f48fa58f69cb9c1278d`).

This repairs the missing-table dependency for the existing **replay-at-finish** adapter only. It does not convert division into a live server-authoritative match. No Edge Function was redeployed, no feature flag was enabled, and no match mode or UI was switched.


## Test automation added (2026-12-15)

- Added `.github/workflows/gg-match-tests.yml` to run the existing Deno division-engine test suite on pushes and pull requests touching the server match function or the workflow.
- Workflow commit: `1798513fc99b5c48ca97cdc33e943a289663ea21`.
- The local execution environment has Node.js but no Deno; GitHub Actions currently returns no run associated with this commit when queried. Therefore the suite is **not yet verified as passing**. Do not treat CI as green until a run appears and its job result is inspected.
- No production deployment or feature flag change was made.


## Division server-runtime groundwork (2026-12-15 continuation)

### Atomic server-owned command journal

- Extended `public.gg_live_division_match` with `seq`, `minute`, `status`, `started_at`, `updated_at`, and `request_receipts`.
- Added `public.gg_division_append_command(...)`, an invoker-rights PL/pgSQL RPC that locks the match row, enforces expected sequence and monotonic minute, rejects closed sessions and unsupported command kinds, limits the journal to the same 40 entries accepted by the existing replay adapter, and stores an idempotent receipt with each accepted command.
- Revoked function execution from PUBLIC/anon/authenticated and granted it to service_role only.
- Applied the DDL directly to the connected database with `execute_sql`; the SQL is also committed as `sql/gg-live-division-command-journal.sql` (commit `73aed39d10d49846c66ad9b736eff5054febd66e`). This direct SQL application does not itself create a Supabase migration-history entry.
- Live verification: table exists, RLS remains enabled, all five new columns exist, table has zero match rows, anon/authenticated cannot execute the RPC, service_role can execute it.
- Isolated database smoke test passed: append, duplicate request idempotency, stale-sequence rejection, unsupported-command rejection, and persisted sequence check. The temporary test row was deleted.

### Deterministic partial replay snapshots

- Extended `replayDivision(game, log, untilMinute)` to rebuild the generated engine from its seed and return a partial snapshot at a server-selected minute, including clock/half, score, current players and bench, formation, tactics, ratings, and event feed.
- Added Deno tests for deterministic partial snapshots, half transition, and invalid target-minute rejection.
- Commits: engine `1ed5ad4e0473531fe81db3ca6e9d9e4e9f9fbc36`; tests `4bd8005c1d7aa41b9a21696a5f6710c9fa76fcf7`.
- GitHub Actions was queried for the test commit but returned no workflow run. The Deno suite therefore remains unverified in CI and was not executable in the current local environment.

### Important limits / next blockers

- The new command journal RPC is a database foundation only; the deployed `gg-match` Edge Function does not yet call it.
- The partial snapshot helper is not yet wired to a live Edge Function API or the browser renderer.
- The current coach UI clock is driven by `performance.now()` and pauses during pause/halftime/substitution/penalty flows. A server-authoritative implementation must model those pause/resume states explicitly; it must not substitute a guessed wall-clock timer or let the client choose the authoritative minute.
- The current client action log includes manual substitutions, position swaps, tactical changes, and penalty-taker choices. Existing engine AI also queues automatic substitutions and tactical changes. The server implementation must preserve their exact ordering and minute semantics.
- No production Edge Function was redeployed, no browser code changed, no feature flag was enabled, and no match mode was switched to the partial snapshot path.
- Acceptance tests, two-account browser tests, reconnect tests, abuse tests, and pre/post gameplay parity remain outstanding. Division is not yet server-authoritative.


## Division authoritative clock and command API groundwork (2026-12-15 continuation)

- Added server-side pause accounting columns `paused_at` and `paused_total_ms`.
- Added `gg_division_clock_transition` to pause/resume the server clock under a row lock and `gg_division_clock_read` to return a read-only clock snapshot. The time mapping mirrors the current coach match clock: 30 seconds per 45-minute half, with the existing 3-second halftime interval; pauses do not consume match time.
- Both RPCs are invoker-rights and executable by `service_role` only. Live SQL verification confirmed RLS remains enabled, both RPCs reject anon/authenticated execution, and service_role can execute them.
- Isolated SQL smoke test passed: clock read, pause, paused-state read, resume. The temporary row was deleted.
- Added `div_clock`, `div_pause`, `div_resume`, and `div_command` service actions in `supabase/functions/gg-match/service.mjs`. The command endpoint does not accept a client-supplied minute: it reads the server clock, validates/replays the candidate command against the server-owned seed/setup/log, then appends it through the atomic sequence/idempotency RPC. Retry receipts are checked before stale-sequence rejection.
- Commits: server clock SQL `2ddc04f853191ae9291e72311a49dfffadfe94b5`; read-only clock SQL `0404e175ed97ca9b7fd6cc32ab333ecea84c30b2`; service API `08115b7e4a219d3d4b53b4961839c617e892c268`; idempotent retry correction `20f9e387eb63829e6fdc48d9ed1642e7f18480ab`.

### Still not activated / remaining blockers

- The updated Edge Function source is committed to GitHub but has not been deployed. The currently deployed `gg-match` remains version 1; the staging tester gate and division feature flag remain in place.
- The browser coach UI has not yet been changed to send these API calls or render server snapshots. Until that adapter is built, the device still runs the existing local engine and this work is not authoritative runtime.
- The clock RPC smoke tests do not establish browser parity, reconnect behavior, two-account behavior, or match-action parity. Deno tests still need an actual successful run; a GitHub Actions run found for the earlier commit was the unrelated `build-manifest` workflow, not the Deno division suite.
- `div_finish` still contains the earlier replay-at-finish pathway. It must be changed to finalize only from the server-owned command journal and only after the server clock reaches 90; client-supplied final logs must not remain authoritative.
- Before enabling Division: run Deno tests, add service-level tests for command legality/idempotency/races, wire the browser renderer/controls without local simulation, verify pause/halftime/penalty/substitution semantics, then run pre/post parity and abuse tests. No match mode should be enabled until all pass.


### CI verification update

- GitHub Actions run `49627252121` for commit `20f9e387eb63829e6fdc48d9ed1642e7f18480ab` completed successfully. The `division-engine` job passed setup, checkout, Deno setup, and `deno test --allow-net supabase/functions/gg-match/tests`.
- Updated `.github/workflows/gg-match-tests.yml` to also run `deno check supabase/functions/gg-match/service.mjs` before tests (commit `e28b2f914a31b632d790efd3a1d64309b65fccc2`). No run for this workflow edit had appeared at the time of this audit update, so the new type-check step is pending verification.


## Progress update — 2026-12-15 (live Division service hardening)

- The Division Edge service now has server-owned clock reads, pause/resume transitions, server-validated tactic/substitution/swap commands, idempotent command receipts, and server-journal-only finalization. Client-supplied final logs are rejected.
- Penalty-taker commands are now accepted only when the replay at the authoritative server minute contains a home-side penalty and the selected taker is currently on the home pitch. Otherwise the server rejects the command.
- Division match creation now persists the complete generated opponent squad, including its bench, and returns the opponent bench in its ticket. This closes a setup-shape gap that would otherwise prevent reliable replay of substitutions.
- The browser Division adapter (js/07d-division-server.js) now exposes additive methods for creating a live match, reading the server clock/snapshot, submitting commands, pausing/resuming, and finalizing through gg-match. Existing Division standings/claim calls remain on gg-season.
- The browser adapter has not yet been wired into js/06b-coach.js. The coach UI still runs window.ggEngine locally, advances its own timer, and locally applies changes/events. Merely adding the adapter does not meet server-only authority.
- gg-match has not been deployed from the new source. The currently deployed function remains the earlier tester-gated version; its project allowlist, origin, and tester configuration must be verified before test deployment.
- The current service tests cover rejection of client final logs, premature finish, server-journal finalization, unavailable penalty choices, complete opponent bench persistence, legal tactic acceptance, and stale sequence rejection. CI is being extended to syntax-check the browser integration as well as Deno tests.
- No match mode has been activated or switched. No player-facing rules, controls, UI, or balance have been changed.

## Remaining blockers before any Division activation

1. Wire the adapter into the coach match lifecycle and replace the client-owned timer/engine/replay with server snapshots only. The browser may render returned state but must not compute match events, scores, ratings, or legality.
2. Preserve and verify all current controls and their timing: lineup/formation, tactics, substitutions, position swaps, set-piece/penalty taker, pause budget, halftime, exit/forfeit, and result/rematch.
3. Make the server own opponent setup and all automatic AI decisions, and make the official Division table/rating/result transaction consume only the finalized server result (not the client-reported score path in js/05b-league.js).
4. Deploy only to an isolated tester gate, run two-account browser tests, disconnect/reconnect, duplicate/stale/forged command tests, result/reward abuse tests, and performance tests.
5. Record baseline behavior from the current client engine and compare event order, score, substitutions, tactics, ratings, statistics, and every player control against the server runtime. Any mismatch blocks activation.
6. Repeat the same migration and parity process for Season, Tournament, League, Quick/Casual, Draft, and any remaining match modes. The shared client engine is still used by multiple modes; moving Division alone is not the complete company-wide migration.

## Current activation decision

**Not ready to activate.** The service and adapter foundations are progressing, but the browser match still uses the client-side engine and the deployed function is not verified as the new runtime. Keep all live modes on their existing paths until each mode independently passes the acceptance criteria above.


### Follow-up hardening after the prior progress note

- Added server-owned abandonment (`div_abandon`): the client cannot submit a score/result when leaving; the server atomically closes the active session as abandoned. Idempotent repeat abandon is supported.
- Fixed an engine parity defect found by comparing the coach controls with the server replay validator: the server previously accepted only press/line/build, while the existing coach UI exposes 15 live tactic groups plus captain/penalty/free-kick/corner selectors. Server replay now accepts the same live tactic groups and set-piece selectors, with values normalized by the shared engine. A regression test exercises every existing live tactic group and all four set-piece selectors.
- Added browser adapter persistence of the live match key, sequence cursor, latest snapshot, and final state so a page reload can recover the server session cursor. The adapter test simulates a reload and verifies create/clock/command/pause/resume/finish/abandon requests.
- The current GitHub Actions run (run 49631228264) passed: Deno type-check, browser JS syntax checks, 17 Deno tests, and the Node browser-adapter test step.
- Deployed gg-match to Supabase as version 3 with verify_jwt=true. This deployment retains the project allowlist, tester allowlist, and division feature gate. It is a test-gated backend deployment only; it does not activate any match mode in the game.

### Remaining critical integration work

- The coach screen still has a client-side match engine and client-side clock. The new adapter is additive and not yet connected to the actual match lifecycle, so no claim of server-only gameplay is valid yet.
- The current adapter has not been browser-tested against a real authenticated tester account. The available connected tools can deploy/read the function but cannot create or reveal the required tester allowlist/secrets or perform a real two-browser session from this environment.
- The current Division service's server-created opponent fixture is complete (including bench), but the live match UI still needs to adopt that server-owned opponent state without changing the selected matchup/presentation. This must be reconciled before activation.
- Server snapshots currently provide match state and ratings/events, but the coach UI's statistics, penalty selection timing, halftime/pause budget, rematch, and league-result flows still need a full authoritative adapter pass and before/after parity verification.


### Atomic clock/command consistency guard

- Added and applied migration gg_live_division_atomic_clock_guard. The command RPC now recomputes the active minute from started_at/paused_at/paused_total_ms while holding the match row lock and rejects stale client/service timestamps with stale_clock. It also rejects new commands at minute 90, while preserving idempotent receipts before clock checks.
- Live SQL smoke test passed: a deliberately stale minute was rejected, the current minute was accepted at seq 1, and retrying the same request returned the original receipt without a duplicate command.
- The browser adapter refreshes its server cursor after stale_clock or stale_seq responses. This closes the delayed-request/backdating race between reading the server clock and appending the command.


### Latest server deployment and regression check

- Applied migration gg_live_division_atomic_clock_guard to Supabase and committed its reproducible SQL as sql/gg-live-division-atomic-clock-guard.sql. The live SQL smoke test passed stale-clock rejection, accepted current-minute append, and idempotent retry.
- Added post-whistle guards: new commands are rejected at minute 90, and a player cannot abandon after full time to evade official finalization.
- Latest GitHub Actions run 49632023996 passed the service type-check, browser adapter syntax/test step, and all 20 Deno tests (0 failures).
- Deployed the updated gg-match Edge Function to Supabase as version 5 with verify_jwt=true. Retrieved the deployed source and verified it contains the post-whistle guard, abandonment endpoint, and complete live tactic/set-piece validator.
- This is still a backend/test-gate milestone only. The actual coach UI has not yet been switched to server snapshots and still runs the client-side engine. No production mode was activated.



## Continuation verification and coach lifecycle inspection (2026-12-15)

### CI repair verified

- Commit `1963f2ef6d8c9ccf6750dbefa1649b0e5017ab5c` corrected Deno test discovery so the Node-only browser-adapter test is not picked up by Deno.
- GitHub Actions run `49633527590` (`GG match engine tests`) completed successfully. Its `division-engine` job passed Deno setup, service type-check, browser integration syntax check, and division engine tests.
- Build-manifest run `49633527471` also completed successfully.
- This verifies the CI command correction. It does not constitute browser E2E, two-account, reconnect, or gameplay parity testing.

### Coach lifecycle source inspection

Inspected the current `js/06b-coach.js` default-branch source:

- `startMatch()` still constructs the local opponent from `aiClubTeam()` (or the PeerJS online opponent), selects local players/bench/formation, and derives the local seed.
- It calls `recompute(0)`, marks the match live, calls `renderMatch()`, and starts `setInterval(loop, TICK_MS)`. Therefore the browser still owns the running match clock and simulation lifecycle.
- `serverMatchMode()` and `serverLog()` still describe the legacy replay-at-finish integration. Player changes are logged for later replay; they are not submitted as authoritative live commands.
- The new `ggDivisionServer.createMatch/clock/command/pause/resume/finishLive/abandon` methods are not invoked by `startMatch()` in the inspected lifecycle.
- The current coach renderer and final-statistics path read mutable local `CG` state. Replacing only the timer or calling the server API alongside the local engine would create two authorities and is explicitly unsafe.

### Integration decision

No gameplay source was changed in this continuation. Do not wire the live Division adapter by a superficial call from `startMatch()`: the server ticket/setup contract, selected opponent identity and squad, server snapshot hydration, event/stat rendering, all command controls, halftime/penalty/substitution pause semantics, and authoritative final-result settlement must be integrated as one coherent path. Keep the feature gate closed until that work and real authenticated browser acceptance tests pass.


## Match State Contract milestone (2026-12-15)

- Added `docs/division-live-match-state-contract.md`, documenting the actual current replay snapshot shape, session envelope, currently accepted command payloads, server clock/lifecycle calls, idempotency/retry expectations, reconnect target, and explicit missing fields/capabilities.
- Added `supabase/functions/gg-match/tests/contract.test.mjs` to assert the real snapshot's exact top-level and nested key sets, player-view shape, squad slot counts, and JSON serializability.
- This contract deliberately documents current reality rather than promising an already-complete live runtime. In particular, the current snapshot is rebuilt from the server-owned journal; it is not yet a persistent serialized engine checkpoint, and the current division create path still chooses its opponent fixture on the server.
- No browser UI, match rules, production flags, or live mode behavior were changed.
- Contract doc commit: `3b8823312f35c10e4bdde4f15b7072b6e6ee220a`.
- Contract test commit: `6905cc1e106c78a80aab1ae7e03c1fa2e595dced`.
- Pending: run CI against the contract test; then implement a gated render-only integration only after the opponent/setup and complete control-surface gaps are resolved.


## Snapshot schema version milestone (2026-12-15)

- Division live `div_clock` and `div_command` responses now include additive `snapshotVersion: 1`, including idempotent command retries. This lets a future render-only client reject unknown schemas instead of silently misreading state.
- Added service tests for the clock schema version and command acknowledgment version.
- Updated the contract document to include the version field.
- No match simulation, gameplay rules, browser UI, or feature gates changed. The Edge Function deployment has not been changed by these GitHub source commits.
- Service commit: `390514ce9a7cb47906d1c6710788e23dd3e386ad`.
- Test commit: `4e103fc4f1d7d38573957d4aa0d7ddc6dc8252df`.
- Contract commit: `424d2e35b4106e05b3dd8aa9bde7db475a134efc`.


## Verification and control-surface follow-up (2026-12-15)

- Contract test CI run `49634386283` passed; the companion build-manifest run for that push was cancelled by the workflow environment, not a source test failure.
- Snapshot-version CI run `49635324888` passed; build-manifest run `49635324564` passed.
- Source inspection reconfirmed the old Coach path still calls local `ENG`, `advanceTo/loop`, `showEvent`, and local `finishMatch`. It has not been switched to the live API.
- Existing replay journal records player-owned `tac`, `sub`, and `swap` actions. Penalty selection is recorded as `pen`; the server intentionally recalculates the outcome from seed/engine rather than accepting client outcome/keeper fields.
- The current adapter's `liveCommand` generates a fresh command ID per call and refreshes the clock on stale sequence/clock. A future integrated client must retain the same command ID and payload across ambiguous network retries; adapter retry semantics need to be strengthened before live activation.
- The Coach UI currently has local pause/resume, halftime confirmation, stats/lineup sheets, and exit/abandon flow. These are not yet all mapped to server clock/session operations. In particular, local halftime countdown and local event/clock loop must be replaced as a single coordinated render-only lifecycle, not patched piecemeal.
- No match runtime, UI, rules, or production feature gates were changed in this follow-up.


## Idempotent browser command recovery milestone (2026-12-15)

- Updated `js/07d-division-server.js`: a player command now gets a UUID and exact request body persisted in the local match cursor before the first network send.
- On an ambiguous network/server failure, the adapter retries once with the exact same UUID and payload. If that also fails, it retains the pending request across reload and exposes `retryPendingCommand()`; a different command is blocked until the pending intent is resolved.
- Definitive server rejections clear the pending intent. Stale sequence/clock errors refresh the authoritative snapshot before returning the error.
- Added Node adapter tests for response-loss retry using identical idempotency key/body, persistence after repeated network failure, reload recovery, and blocking a different command while unresolved.
- No match UI or production feature gate was changed. This improves transport recovery only; it does not claim complete gameplay reconnect or authoritative rendering.
- Adapter commit: `2fc4e17d3ad4cd18cbe43f69e034813e4db7476d`.
- Test commit: `13e3f7319b8393293bdc6244256fb411d9b1f240`.
- Contract doc commit: `01d4cc82376b267854e9c7ec9d86489f6c8f42e1`.


### Adapter retry test correction

- The first CI attempt for the new retry tests correctly caught a test-fixture omission: the mock fetch had not actually been configured to simulate network drops, so both failure-path assertions failed.
- Updated the mock to throw a simulated network error for the requested number of `div_command` attempts. The production adapter implementation was not weakened to make tests pass.
- Corrected test fixture commit: `d8cc293b5cc79e14bcdee4d56ff95fb76b93a934`.
- Re-run verification is pending; do not treat the retry tests as passed until the workflow completes successfully.


## Final-whistle idempotency edge case (2026-12-15)

- Found and fixed an ordering edge case in `div_command`: it previously rejected a retry at the final whistle before checking whether that exact commandId already had a durable receipt.
- The service now resolves an existing idempotency receipt first; only a genuinely new command is rejected once the server clock is finished.
- Added a service test that simulates an accepted command whose response is retried after minute 90 and verifies the original receipt is returned without a duplicate append.
- Service fix: `6bf4b2b999e0ab6b0cf21b567a6642806524ec49`.
- Service test: `e5927010c9f56affe41f8359feff39839a0511a7`.
- Adapter retry test mock was corrected in `d8cc293b5cc79e14bcdee4d56ff95fb76b93a934`. The initial workflow attempt exposed the mock omission; the corrected test run has not yet been observed as successful.


## Division six-stage migration continuation (2026-12-15)

The user requested implementation of all six Division migration stages together. Work continued on the safe session-recovery foundation; the six-stage integration is not yet complete and no production gate was opened.

### Implemented in this continuation

- `div_create` already uses a caller-generated `matchKey` and the database unique key `(owner_id, match_key)` to return the existing ticket on an identical retry. The browser adapter now takes advantage of this: it persists the exact create body and matchKey before sending, retries an ambiguous response once with the same body, and retains the pending create across reload if both attempts fail.
- Added `retryPendingCreate()` so the saved creation intent can be retried after reload. A different create is blocked while an unresolved create exists; a second active live session is not silently started from the same adapter state.
- The adapter persists `snapshotVersion` on clock reads as well as command acknowledgements.
- Added Node adapter test cases for same-key/same-setup create retry, and pending-create persistence/recovery across reload. Existing command retry tests remain in the suite.

### Commits

- Adapter create-recovery: `907083398c741464089aaebcb771ca868b98596c`
- Create recovery tests: `54674b8185011d94cb453b26d90268391d893917`
- Test isolation correction: `b3c98bd4f67e277638afdebba33a4e1a35ebc261`, `871c180172a533ad9953dd0c1f70543f2909c7b7`
- Snapshot version persistence: `9d8459a728541385975a5ba05266a6f8d1b000e1`

### Remaining work across the six stages

1. Complete session recovery needs authoritative session-status lookup and a safe resume path for finished/abandoned/expired sessions, plus authenticated browser validation. The current local cursor alone is not sufficient evidence of a live server session.
2. Team parity is unresolved: `div_create` currently builds a fresh server opponent fixture via `buildFixture('wide', seed, true)`; it does not yet accept and reconcile the exact pre-match opponent selected/rendered by Coach mode. Do not connect it to `startMatch()` until this contract is fixed.
3. Server-only rendering still requires replacing the local `CG` engine, local timer, local event generation, and local replay as sources of truth with a server snapshot renderer. No such switch has been made.
4. Full control parity still needs a command/state contract for all current player controls and lifecycle semantics (halftime confirmation, pause budget, lineup/stats sheets, substitutions, swaps, set pieces, penalties, exit).
5. Final settlement still needs the authoritative result integrated with division standings/rewards/rematch and existing end-screen presentation without client-derived values.
6. Acceptance is not complete: the adapter tests are committed, but no successful CI run has yet been observed for the newest create-recovery commits; no authenticated browser test, two-account test, before/after gameplay parity, reconnect E2E, or production performance acceptance has been run.

No changes were made to gameplay rules, UI, match engine authority, other game modes, or feature gates. Do not deploy/activate this integration until the remaining stages and tests pass.


## Whole-game script integrity CI milestone (2026-12-15)

- Added `supabase/functions/gg-match/tests/game-integrity.test.cjs`.
- The test reads the actual ordered local-script manifest embedded in `index.html`, verifies all 62 referenced local JS files exist, checks that there are no duplicate entries, and asserts the required shared-engine/Coach/Division adapter load order.
- It runs Node's JavaScript parser check against every local script in that manifest. This is a syntax and load-manifest regression check; it is not a browser runtime, visual, or gameplay test.
- The first CI attempt exposed an incorrect repository-root path in the new test. The test path was corrected; the production game scripts were not modified to hide or bypass the failure.
- Final verification passed on commit `e1cbc43f9f58c2a0b94321ae551fa8d98e53442c`:
  - Adapter tests: 5 passed, 0 failed.
  - Whole-game manifest/syntax checks: 2 passed, 0 failed; all 62 loaded scripts parsed.
  - Deno division/service tests: 22 passed, 0 failed (8 division + 14 service).
  - Total automated assertions/tests across these suites: 29 passed, 0 failed.
  - GitHub Actions: [GG match engine tests run 49642605434](https://github.com/32FRIT/GG/actions/runs/49642605434) and [build-manifest run 49642605401](https://github.com/32FRIT/GG/actions/runs/49642605401) both completed successfully.
- No browser was launched, no real account/gameplay session was exercised, no production Edge Function was deployed, and no match mode or feature gate was switched. Server-authoritative migration remains incomplete.
