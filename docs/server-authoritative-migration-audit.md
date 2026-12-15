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
