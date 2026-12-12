# GG security hardening — ownership audit checkpoint

Date: 2026-12-12

## Scope checked

Live Supabase project: `mprpjjfqmhfxrpgrsqai`.

Reviewed PostgreSQL routines that write to card inventory, pack grants/wins, coach inventory, tombstones, and division rewards. Checked effective function ACLs for those routines and inspected the active `gg-season` Edge Function (version 34).

## Findings

- The previously hardened inventory, pack, sale, trade, coach-sale, division-claim, and season-pass claim routines are callable by `authenticated` only where they are intended user actions.
- Internal inventory helpers `gg_inventory_move` and `gg_inventory_burn` have no `anon` or `authenticated` EXECUTE grant.
- `gg_coach_sync(jsonb)`, which can replace a user's coach inventory from a supplied JSON object, currently has only the `postgres` EXECUTE grant. It is not exposed to client roles.
- `gg_owner_grant` is restricted to `service_role`; `gg_owner_send` checks membership in `gg_owners` before allowing an owner transfer.
- The remaining direct client result path `league_report_result` still accepts matching reports from both participants. This prevents unilateral mismatch but is not server-authoritative against colluding clients.
- The active `gg-season` function (v34) replays Season, Division, and Tournament results server-side using a server-issued seed/opponent, but still accepts client-supplied lineup and match-change log. It is therefore a replay-validation design, not yet fully server-executed gameplay.
- No `gg-match` Edge Function is currently deployed.

## Verification performed

- Read live function definitions and ACLs from `pg_proc`.
- Confirmed the ownership-writing routine set found by source scan and checked effective EXECUTE ACLs.
- No live user inventory or wallet rows were modified during this audit.

## Outstanding work

1. Capture all already-applied live database hardening in a reproducible, reviewed Supabase migration. The live changes are not yet represented by a committed migration in this repository.
2. Exercise pass-pack tickets end-to-end with a dedicated test account, including concurrent open/claim attempts.
3. Replace client-submitted league result acceptance with server-issued match tickets and server-calculated results.
4. Implement the server match executor and integrate it across every match mode (computer matches, season, league, divisions, tournaments, and online play) without replacing unrelated engines or changing gameplay/UI.
5. Do not describe any mode as fully server-authoritative until the server owns match simulation, state transitions, and reward decisions for that mode.

## Safety note

This file is an audit checkpoint only. It does not itself apply SQL or claim that the live Supabase changes have been migrated or deployed from this repository.
