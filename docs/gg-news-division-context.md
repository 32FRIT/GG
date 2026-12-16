# Division match context for the news filter (clubs + team ratings)

Status: proposed on branch `division-match-context`. Not on `main`. Nothing deployed.

## Why

The match-post filter (`sql/gg-news-filter.sql`) has five rules. Two of them never fire in
division matches:

1. **Derby.** `gg_news_on_division_match` always passed `p_derby => null`, because a division
   row carried no club names.
2. **Both teams 80+.** The trigger read team strength from `gg_news_squad_ovr()`, which joins
   `gg_state.club->'starters'` to `gg_card_catalog.card_ref`. `starters` holds player *names*
   (`"Oliver Kahn"`), not card refs, so the join returns nothing and the function returns
   `NULL` for every player. Checked live on three real accounts: all `NULL`. The rule has
   therefore never fired anywhere, not only in division.

Measured live before the change: 306 division matches, 16 division posts, 0 derby posts.

## Where the data comes from

Division matches are single-player replays against a server-built opponent (`div_play` always
answers `mode: "ai"`; `divisionOpponentTeam` builds the opponent and sets `club: ""`). The
browser does not hold either club name, so it is not the right source. The server already has
everything in `actionDivFinish`:

| value | source on the server |
| --- | --- |
| my club | `myClubName(db, G, user.id)` — the club from `gg_season_runs.state` (same value the global ranking shows as `team`) |
| opponent club | `teamNameOf(db, G, ticket.opp_id)` — the matched player's club; `null` when no real player was matched |
| my team rating | `avg` — already computed from the 11 names in the posted `xi` |
| opponent team rating | `them.baseAvg` from `divisionOpponentTeam` |

No client value is trusted, so a player cannot fabricate a derby or an 80+ squad.

## Changes

### 1. `sql/gg-news-division-context.sql` (new file, idempotent)

- Adds `club_a`, `club_b`, `ovr_a`, `ovr_b` to `gg_division_matches` (all nullable).
- `gg_division_apply` / `gg_division_apply_for` take four optional parameters and store them
  in the row. Clubs are trimmed to 60 chars, ratings clamped to 0..99. The old 6-argument
  signature is dropped first so there is no ambiguous overload; an old 6-argument call still
  resolves through the defaults and behaves exactly as before.
- `gg_news_on_division_match` reads the row's own clubs and ratings, looks the derby up with
  `gg_news_derby`, and posts `kind = 'derby'` with `home_club`/`away_club` slugs (so the feed
  shows both club badges, as the season trigger already does). When the columns are empty it
  falls back to the old behaviour line for line.

### 2. `gg-season` edge function — `actionDivFinish` (not in this repo)

Before the `db.rpc("gg_division_apply", …)` call:

```js
  /* سياق الفلتر: الأندية وتقييم الفريقين — كله من السيرفر */
  const myClub = await myClubName(db, G, user.id);
  const oppClub = ticket.opp_id ? await teamNameOf(db, G, ticket.opp_id) : null;
  const hint = body && body.clubs && typeof body.clubs === "object" ? body.clubs : {};
  const cleanClub = (v) => (typeof v === "string" ? v.trim().slice(0, 60) : null);
  const clubA = myClub || cleanClub(hint.home);
  const clubB = oppClub || cleanClub(hint.away);
  const ovrA = xi.length === 11 ? avg : null;
  const ovrB = them ? Math.round(Number(them.baseAvg) || Number(them.clubRating) || 0) || null : null;
```

and pass them in the same call:

```js
    p_division: 10,
    p_club_a: clubA,
    p_club_b: clubB,
    p_ovr_a: ovrA,
    p_ovr_b: ovrB
```

`hint` is optional and only fills a gap the server cannot fill (a player with no season run has
no club); it is never preferred over a server value. The browser does not need to send it today.

### 3. Client

No change. `js/05b-league.js` already posts `xi`, `formation`, `tactics` and `setup`; the server
derives the rest. Nothing in `sw.js`, the asset manifest or the card/market code is touched.

## Test evidence (production data, inside a transaction that was rolled back)

Real account `shady_morsy`, division 7. Same score posted to the same function before and after.

| | before | after |
| --- | --- | --- |
| 2–1 win, no clubs (old call) | rating 1169 → 1176, delta +7, **no post** | unchanged, delta +6 at the next rating, **no post** |
| 2–1 win, Real Madrid v Barcelona, 72/71 | — | `derby \| الكلاسيكو: shady_morsy كسب بنتيجة 2-1 \| real-madrid v barcelona` |
| 1–1 draw, Ajax v Porto, 84/81 | — | `match \| shady_morsy تعادل بنتيجة 1-1 في ديفيجن 7` |
| 1–0 win, Ajax v Porto, 72/74 | no post | no post (filter still blocks ordinary matches) |
| `gg_news_squad_ovr` for the account | `NULL` | `NULL` (unchanged; see risks) |

The rating deltas match the same Elo formula before and after (24 × (score − expected) × margin
multiplier): +7 at rating 1169 against a 1000 opponent, +6 at 1176. The match result, events and
rating maths are untouched — only the posting decision and the row's new columns change.

After the rollback: 0 `ctx-*` rows, 0 `ctx-*` posts, 0 new columns, `gg_division_apply` still
6 arguments. Production is exactly as it was.

## Risks

- **Old rows.** Safe by construction: the four columns are nullable and the trigger falls back
  to the old code path when they are empty. Verified with a 6-argument call after the migration.
- **`gg_news_squad_ovr` is still broken** for every mode (names vs card refs). Division no longer
  depends on it, but the season trigger still calls it, so the 80+ rule stays dead in season
  mode. Fixing it means matching `starters` against `gg_card_catalog.name` or storing card refs
  in the squad — a separate change.
- **Derby in division is rare by design.** It only fires when the matched opponent is a real
  player and both players picked clubs that are in the 15-pair dictionary. Against the built-in
  opponent (`club: ""`) it cannot fire. That is the honest limit of the current division model.
- **Rating trust.** `ovr_a`/`ovr_b` are server-computed; a future online two-player match will
  need the same treatment for the opponent side rather than trusting the other device.
- **Two-step deploy.** The SQL can go first (harmless on its own: the columns stay empty and
  behaviour is unchanged). The function must be redeployed for the values to start arriving.

## Deploy steps (not run)

1. Run `sql/gg-news-division-context.sql` in the Supabase SQL editor (project `mprpjjfqmhfxrpgrsqai`).
   Nothing changes in the feed at this point.
2. Edit `gg-season` → `index.ts`, `actionDivFinish`, as above, and deploy the function.
3. Play one division match and check the new row:
   `select club_a, club_b, ovr_a, ovr_b from gg_division_matches order by created_at desc limit 1;`
   and the feed post for it.
