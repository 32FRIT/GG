# GG server-authoritative match migration

## Scope

Move match decisions to the server for every playable mode without changing match rules, match calculations, event ordering, or mode-specific presentation.

Modes in scope:
- Standard matches (including computer opponents)
- Coach mode
- League
- Season
- Division
- Tournaments
- Online friendly / online league

The player-guess mini-game is not a football match engine and is out of scope.

## Existing engine boundaries (must remain intact)

| Area | Existing implementation | Migration rule |
|---|---|---|
| Standard match | `js/08-simulation.js`, `js/07-game-end.js` | Preserve current simulation rules and its renderer |
| Coach + League | `js/06c-engines.js`, `js/06b-coach.js`, `js/05b-league.js` | Reuse the shared engine; do not fork or replace it |
| Season | `js/07a-season-engine.js`, `js/15a-myleague-engine.js` | Keep season and MyLeague state engines separate |
| Division | `js/07d-division-server.js` + division actions in `gg-season` | Preserve division rating / match application rules |
| Tournament | `js/07e-tournament-server.js` + tournament actions in `gg-season` | Preserve tournament progression and reward rules |
| Peer online | `js/10-network.js` | Replace peer-authoritative match decisions with a server-owned match session; keep peer transport only for presence / intent where appropriate |

## Required authority model

1. The server validates the mode, authenticated player, owned cards / players, lineup, formation, coach, opponent, and mode-specific state.
2. The server creates and stores a match session, seed, initial snapshot, engine version, and mode-specific adapter identifier.
3. Match time and all incidents are advanced by the server. Clients never submit a score, event list, player ratings, or authoritative match clock.
4. Tactical changes, substitutions, and position swaps are commands. The server validates each command against the current server snapshot and applies it at a server-approved match minute.
5. The server emits ordered, immutable events with a monotonically increasing sequence number. Clients render those events using the existing renderer for that mode.
6. The server stores the final result exactly once and applies mode progression / rewards through the existing protected mode-specific paths.
7. Reconnect resumes from the last acknowledged event sequence and server snapshot.
8. If the server is unavailable, a ranked / reward-bearing match must not silently fall back to a client-authoritative result. Guest-only offline play may retain its current local behavior until a separate policy is agreed.

## Adapter contract

Each engine adapter must expose the same orchestration surface while keeping its own game rules:

- `validateSetup(context, setup)`
- `createState(context, setup, seed)`
- `advance(state, targetMinute)`
- `applyCommand(state, command)`
- `snapshot(state)`
- `result(state)`

The adapter is responsible for preserving the engine's existing formulas and event ordering. The orchestration layer must not contain football calculations.

## Rollout order

1. Freeze current engine behavior with deterministic fixtures and baseline tests.
2. Extract server-compatible pure engine entry points without changing formulas.
3. Add server match-session storage and idempotent command / event handling.
4. Implement parity tests for standard, coach/league, season, division, and tournament adapters.
5. Add online match authority and reconnect handling.
6. Switch one mode at a time behind a server capability flag; retain the old renderer.
7. Enable all modes only after parity, authorization, replay, and reconnect tests pass.

## Safety constraints

- Work only on `server-match-engine-migration` until the user approves a tested release.
- Do not deploy a replacement for `gg-season` until its complete current source and all existing actions are preserved.
- Do not run schema imports or broad table replacements. Inspect RLS, constraints, and existing tickets before any additive migration.
- Do not change `main`, GitHub Pages production, coins, inventory, ownership, guest progress, or reward RPCs as part of the match-engine rollout.
- A branch build is not a valid test build until the server endpoint it calls is deployed to an isolated environment and the full integration suite passes.


## Transport foundation added

The isolated branch now contains `js/16-server-match.js`, loaded after the existing mode-specific server adapters. It exposes `window.GGMatchServer` with the transport-only operations:

- `create(setup)`
- `advance(targetMinute)`
- `command(command)`
- `snapshot()`
- `finish()` and `abandon()`

The module deliberately contains no match calculations and does not replace any local engine by itself. It is inert until a mode calls it. The expected server contract uses a server-owned session ID and sequence number; commands carry an idempotency ID and are checked against the expected sequence. The `gg-match` Edge Function and its persistent session storage are not implemented or deployed yet, so this adapter is not active in gameplay.
