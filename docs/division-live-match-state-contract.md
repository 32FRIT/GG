# Division live match state contract

Status: contract proposal grounded in the current server replay output. This is **not** a claim that the browser is server-authoritative yet.
Version: 1
Engine version: the exact `engineVersion` exported by `engine.generated.mjs` (opaque, immutable identifier).

## Authority and transport

- The server owns the match seed, home/away squads, engine version, command journal, sequence, clock, pause state, simulation, events, score, ratings, and final result.
- The browser may send only a player intent. It must never send a minute, score, event, rating, result, opponent action, or a replacement state.
- The browser renders the latest accepted server snapshot. No local engine, local timer, local event generation, or client replay may decide match state.
- Current `div_clock` rebuilds a snapshot by deterministic replay of the server-owned journal. It is a server computation, but not yet a persistent serialized engine checkpoint. This distinction remains a migration blocker.
- Current implementation is single-owner division sessions. It is not a two-participant online match contract.

## Session envelope

Current live division responses expose:
- `ok: true`
- `matchKey: UUID`
- `seq: non-negative integer` — accepted command journal cursor.
- `minute: integer 0..90` — server clock minute.
- `phase: first_half | halftime | second_half | finished` — clock RPC phase.
- `paused: boolean`
- `snapshotVersion: 1` — explicit version of the rendered snapshot schema, present on clock/command responses.
- `snapshot: DivisionSnapshot` for clock/command responses.
- `engineVersion: string` and `seed: uint32` are supplied by create ticket; clients must treat both as opaque and immutable.

Session lifecycle values in storage/API: `active`, `finished`, `abandoned`. Clock phase and session status are related but distinct. At full time, the clock may report `finished` while the session still awaits the explicit finish/finalization call.

## DivisionSnapshot (actual replay shape)

```ts
type PlayerView = {
  id: string;
  n: string;       // display name
  p: string;       // catalog position code
  role: string;    // current role
  r: number;       // catalog rating
  stats: Record<string, number>;
};

type DivisionSnapshot = {
  clock: {
    minute: number;        // 0..90
    half: 1 | 2;
    elapsed: number;       // 0..45 within current half
    status: "active" | "finished";
  };
  score: { me: number; opp: number };
  home: {
    players: Array<PlayerView | null>; // on-pitch slots, ordered
    bench: Array<PlayerView | null>;   // bench slots, ordered
    formation: string;
    tactics: Record<string, unknown> | null;
    subsLeft: number;
    used: string[];
    sentOff: string[];
    ratings: Array<Record<string, unknown>>;
  };
  away: {
    players: Array<PlayerView | null>;
    bench: Array<PlayerView | null>;
    formation: string;
    tactics: Record<string, unknown> | null;
    ratings: Array<Record<string, unknown>>;
  };
  events: Array<Record<string, unknown>>;
};
```

The above is intentionally a faithful description of the current `replayDivision(...).snapshot`; it does not invent unavailable fields. Current snapshot does **not** expose team names, stable event IDs, full per-team stats, pause metadata, pending engine queue, substitution budget for away, or a serialized engine continuation object. Those must not be assumed by a renderer or added by guesswork.

## Commands currently accepted by the service

Every command is wrapped as `{ action:"div_command", matchKey, expectedSeq, commandId, command }`. `commandId` is a UUID used for idempotency; `expectedSeq` is the last acknowledged journal sequence.

- `{ k:"tac", g:string, v:unknown }` — tactical group / set-piece selector. Server replay validates it against the engine.
- `{ k:"sub", out:string, inn:string }` — substitute a home player with a home bench player.
- `{ k:"swap", a:string, b:string }` — swap home on-pitch placement.
- `{ k:"pen", who:string }` — select the home penalty taker only when a home penalty event exists at the server's current minute and the selected player is on pitch.

Accepted commands are timestamped with the server clock minute. Client-supplied time is not part of the schema. The database journal is capped at 40 entries. Acknowledgment returns the authoritative `seq`, `minute`, `phase`, `paused`, and resulting `snapshot`.

Errors include `bad_request`, `bad_command`, `stale_seq`, `stale_clock`, `command_limit`, `match_finished`, `session_closed`, `illegal_command`, and `penalty_choice_unavailable`. A retry must reuse the same commandId and identical intent; the client must not generate a new ID for a network retry.

## Clock and lifecycle operations

- `div_clock(matchKey)`: read server clock and server-computed snapshot.
- `div_pause(matchKey)` / `div_resume(matchKey)`: server-owned pause transitions; do not simulate elapsed time locally.
- `div_finish(matchKey)`: allowed only once server clock reaches full time; server computes and stores official result from its journal.
- `div_abandon(matchKey)`: server records abandonment; cannot override a completed result.
- `div_create(matchKey, setup)`: validates the home squad, chooses seed and away fixture server-side, stores immutable setup.

## Reconnect / resync target behavior

1. Reauthenticate and request `div_clock` for the existing matchKey.
2. Replace the entire rendered state with the returned snapshot; do not merge untrusted local match state.
3. Set local cursor to the returned seq/minute/phase and continue rendering server updates.
4. For an ambiguous command timeout, the browser adapter persists the exact command body and commandId before sending, retries once automatically with the same body, and retains it across reload if the retry also fails. The UI must call `retryPendingCommand()` before allowing a different command; never mint a new ID for the same intent. If the response is stale, fetch clock/snapshot and reconcile before accepting another player action.
5. If engineVersion differs from the client's compatible renderer contract, stop the match UI and require a compatible client; never silently reinterpret fields.

Current implementation can recover the single-owner cursor from localStorage and fetch a replayed snapshot, but does not yet implement the complete participant reconnect protocol above.

## Explicit parity / implementation gaps

Before enabling this runtime, the integration must resolve:
- Server-generated away fixture versus the existing client-selected opponent and its exact lineup/bench/formation/coach.
- Full command surface parity: formation/lineup edits, placement/role edits, pause holds, halftime interactions, exit flow, and every currently visible coach control.
- A server-owned live simulation loop or resumable deterministic state machine. The current command journal plus replay-on-read is not enough to claim a persistent live runtime.
- Stable event identity/cursors and explicit snapshot schema versioning.
- Two authenticated participants, authorization/ownership, online synchronization, reconnect, and concurrency behavior.
- A render-only browser path that does not call `ggEngine`, `recompute`, local `loop`, or client event/clock logic.

No mode flag may be enabled until the baseline/parity, command, adversarial, two-account, reconnect, browser, and performance acceptance tests pass.
