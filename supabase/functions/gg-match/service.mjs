import { createStandard, buildFixture } from './standard.mjs';
import { createDivision, replayDivision, validateDivisionSetup, normalizeLog } from './division.mjs';
import { engineVersion } from './engine.generated.mjs';

const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const exact = (object, keys) => !!object && Object.getPrototypeOf(object) === Object.prototype &&
  Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
const nonnegative = x => Number.isInteger(x) && x >= 0 && x <= 2147483647;
const fail = error => ({ok:false,error});
const seeds = () => crypto.getRandomValues(new Uint32Array(1))[0];
const tickMs = Math.round(30000 / 90);
const payload = (s, events = []) => ({ok:true,sessionId:s.id,seq:s.seq,minute:s.minute,status:s.status,
  teams:s.state.teams,events,result:s.status === 'finished' ? s.result : null});

export function makeMatchService(db, {now = Date.now, seed = seeds} = {}) {
  return async function serve(owner, body) {
    if (!owner) return fail('not_signed_in');
    const action = body?.action;
    if (action === 'create') {
      if (!exact(body,['action','setup','requestId']) || !uuid(body.requestId) ||
          !exact(body.setup,['mode','fixture']) || body.setup.mode !== 'standard' ||
          !['wide','balanced'].includes(body.setup.fixture)) return fail('bad_request');
      const fixture = body.setup.fixture;
      const startSeed = seed();
      const s = await db.create({owner_id:owner,create_id:body.requestId,mode:'standard',engine_version:engineVersion,
        seed:startSeed,state:{...createStandard(fixture,startSeed), fixture}});
      if (s.state.fixture !== fixture) return fail('request_id_reused');
      // Return the original create acknowledgment on retry, never a later cursor.
      return payload({...s,seq:0,minute:0,status:'active'});
    }
    const fields = ['action','sessionId'];
    const actions = {
      snapshot:[...fields,'afterSeq'],
      advance:[...fields,'requestId','expectedSeq','targetMinute'],
      command:[...fields,'expectedSeq','commandId','command'],
      finish:[...fields,'requestId','expectedSeq'],
      abandon:[...fields,'requestId','expectedSeq']
    };
    if (!Object.hasOwn(actions, action) || !exact(body,actions[action]) || !uuid(body.sessionId)) return fail('bad_request');
    if (action === 'snapshot' ? !nonnegative(body.afterSeq) : !nonnegative(body.expectedSeq)) return fail('bad_request');
    if (action !== 'snapshot' && !uuid(action === 'command' ? body.commandId : body.requestId)) return fail('bad_request');
    if (action === 'advance' && (!nonnegative(body.targetMinute) || body.targetMinute > 90)) return fail('bad_request');
    const s = await db.get(owner,body.sessionId);
    if (!s || Date.parse(s.expires_at) <= now()) return fail('session_not_found');
    if (action === 'snapshot') {
      if (body.afterSeq > s.seq) return fail('bad_cursor');
      return payload(s,await db.events(s.id,body.afterSeq,s.seq));
    }
    // Standard has no live player-issued tactics or substitutions today.
    if (action === 'command') return fail('unsupported_command');
    const intent = {action,...(action === 'advance' ? {targetMinute:body.targetMinute} : {})};
    const receipt = await db.receipt(s.id,body.requestId);
    if (receipt) return receipt.intent.action === intent.action && receipt.intent.targetMinute === intent.targetMinute
      ? receipt.response : fail('request_id_reused');
    if (s.status === 'finished' && action === 'finish') return payload(s);
    if (s.status === 'abandoned' && action === 'abandon') return payload(s);
    if (s.status !== 'active') return fail('session_closed');
    if (s.seq !== body.expectedSeq) return {...fail('stale_seq'),seq:s.seq};
    const clockMinute = Math.max(0, Math.min(90,Math.floor((now()-Date.parse(s.created_at))/tickMs)));
    if (action === 'finish' && clockMinute < 90) return fail('match_in_progress');
    const minute = action === 'abandon' ? s.minute : action === 'finish' ? 90 :
      Math.max(s.minute,Math.min(clockMinute,body.targetMinute));
    const events = s.state.timeline.filter(e => e.m > s.minute && e.m <= minute);
    return db.commit({p_owner:owner,p_session:s.id,p_expected_seq:s.seq,p_request:body.requestId,p_intent:intent,
      p_minute:minute,p_status:action === 'finish' ? 'finished' : action === 'abandon' ? 'abandoned' : 'active',
      p_state:s.state,p_events:events,p_result:action === 'finish' ? s.state.result : null});
  };
}

/* ================= Division =================
   Replay-at-finish: the server issues the seed and the opponent, the device plays the coach
   match locally, and the change log it posts is replayed here. The official score, ratings and
   man of the match are stored once, in gg_live_division_match. No division rating, no rewards,
   no gg-season calls. */
const DIVISION_LOG_LIMIT = 40;
const DIVISION_SNAPSHOT_VERSION = 1;
const stableJson = value => JSON.stringify(value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(item => JSON.parse(stableJson(item)))
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, JSON.parse(stableJson(value[key]))]))
  : value);

export function makeDivisionService(db, {seed = seeds} = {}) {
  return async function serveDivision(owner, body) {
    if (!owner) return fail('not_signed_in');
    const action = body?.action;

    if (['div_clock', 'div_pause', 'div_resume'].includes(action)) {
      if (!exact(body, ['action', 'matchKey']) || !uuid(body.matchKey)) return fail('bad_request');
      if (action === 'div_clock') {
        const {data: row, error} = await db.from('gg_live_division_match')
          .select('match_key, seed, engine_version, home, away, change_log, seq, status')
          .eq('owner_id', owner).eq('match_key', body.matchKey).maybeSingle();
        if (error) throw error;
        if (!row) return fail('match_not_found');
        if (row.engine_version !== engineVersion) return fail('engine_changed');
        const {data: clock, error: clockError} = await db.rpc('gg_division_clock_read',
          {p_owner: owner, p_match_key: body.matchKey});
        if (clockError) throw clockError;
        if (!clock?.ok) return fail(clock?.error || 'clock_unavailable');
        const game = createDivision(
          {mode: 'division', squad: row.home, tactics: row.home.tactics ?? null},
          row.away, Number(row.seed)
        );
        const played = replayDivision(game, row.change_log || [], clock.minute);
        if (!played.ok || played.problems.length) return fail('server_replay_rejected');
        return {ok:true, snapshotVersion:DIVISION_SNAPSHOT_VERSION, matchKey:row.match_key, seq:row.seq, minute:clock.minute,
          phase:clock.phase, paused:clock.paused, snapshot:played.snapshot};
      }
      const {data, error} = await db.rpc('gg_division_clock_transition', {
        p_owner: owner, p_match_key: body.matchKey, p_pause: action === 'div_pause'
      });
      if (error) throw error;
      return data?.ok ? data : fail(data?.error || 'clock_transition_failed');
    }

    if (action === 'div_command') {
      if (!exact(body, ['action', 'matchKey', 'expectedSeq', 'commandId', 'command']) ||
          !uuid(body.matchKey) || !nonnegative(body.expectedSeq) || !uuid(body.commandId) ||
          !body.command || typeof body.command !== 'object') return fail('bad_request');
      const command = body.command;
      let entry;
      if (command.k === 'tac' && exact(command, ['k','g','v'])) entry = {k:'tac',g:command.g,v:command.v};
      else if (command.k === 'sub' && exact(command, ['k','out','inn']) &&
          typeof command.out === 'string' && typeof command.inn === 'string') entry = {k:'sub',out:command.out,inn:command.inn};
      else if (command.k === 'swap' && exact(command, ['k','a','b']) &&
          typeof command.a === 'string' && typeof command.b === 'string') entry = {k:'swap',a:command.a,b:command.b};
      else if (command.k === 'pen' && exact(command, ['k','who']) &&
          typeof command.who === 'string' && command.who.length > 0 && command.who.length <= 80)
        entry = {k:'pen',who:command.who};
      else return fail('bad_command');

      const {data: row, error} = await db.from('gg_live_division_match')
        .select('match_key, seed, engine_version, home, away, change_log, seq, status, request_receipts')
        .eq('owner_id', owner).eq('match_key', body.matchKey).maybeSingle();
      if (error) throw error;
      if (!row) return fail('match_not_found');
      if (row.engine_version !== engineVersion) return fail('engine_changed');
      const {data: clock, error: clockError} = await db.rpc('gg_division_clock_read',
        {p_owner: owner, p_match_key: body.matchKey});
      if (clockError) throw clockError;
      if (!clock?.ok) return fail(clock?.error || 'clock_unavailable');
      const prior = row.request_receipts?.[body.commandId];
      if (prior) {
        const replayed = await db.rpc('gg_division_append_command', {
          p_owner:owner, p_match_key:body.matchKey, p_expected_seq:body.expectedSeq,
          p_request_id:body.commandId, p_command:entry, p_minute:clock.minute
        });
        if (replayed.error) throw replayed.error;
        if (!replayed.data?.ok) return replayed.data || fail('command_rejected');
        const game = createDivision(
          {mode:'division',squad:row.home,tactics:row.home.tactics ?? null},
          row.away,Number(row.seed)
        );
        const current = replayDivision(game,row.change_log || [],clock.minute);
        if (!current.ok || current.problems.length) return fail('server_replay_rejected');
        return {ok:true,snapshotVersion:DIVISION_SNAPSHOT_VERSION,matchKey:row.match_key,seq:replayed.data.seq,minute:replayed.data.minute,
          phase:clock.phase,paused:clock.paused,snapshot:current.snapshot};
      }
      if (clock.phase === 'finished') return fail('match_finished');
      if (row.status !== 'active') return fail('session_closed');
      if (row.seq !== body.expectedSeq) return {...fail('stale_seq'),seq:row.seq};
      const log = normalizeLog(row.change_log || []);
      if (!log || log.length >= DIVISION_LOG_LIMIT) return fail('command_limit');
      const candidate = {...entry,m:clock.minute};
      const game = createDivision(
        {mode:'division',squad:row.home,tactics:row.home.tactics ?? null},
        row.away,Number(row.seed)
      );
      if (entry.k === 'pen') {
        const current = replayDivision(createDivision(
          {mode:'division',squad:row.home,tactics:row.home.tactics ?? null},
          row.away,Number(row.seed)
        ),log,clock.minute);
        const penaltyForHome = current.ok && current.snapshot.events.some(event =>
          event.type === 'pen' && event.m === clock.minute && event.mine === true);
        const takerOnPitch = current.ok && current.snapshot.home.players.some(player =>
          player && player.n === entry.who);
        if (!penaltyForHome || !takerOnPitch) return fail('penalty_choice_unavailable');
      }
      const preview = replayDivision(game,[...log,candidate],clock.minute);
      if (!preview.ok || preview.problems.length) return fail('illegal_command');
      const {data: accepted, error: appendError} = await db.rpc('gg_division_append_command', {
        p_owner:owner, p_match_key:body.matchKey, p_expected_seq:body.expectedSeq,
        p_request_id:body.commandId, p_command:entry, p_minute:clock.minute
      });
      if (appendError) throw appendError;
      if (!accepted?.ok) return accepted || fail('command_rejected');
      return {ok:true,snapshotVersion:DIVISION_SNAPSHOT_VERSION,matchKey:row.match_key,seq:accepted.seq,minute:accepted.minute,
        phase:clock.phase,paused:clock.paused,snapshot:preview.snapshot};
    }

    if (action === 'div_create') {
      if (!exact(body, ['action', 'matchKey', 'setup']) || !uuid(body.matchKey)) return fail('bad_request');
      const badSetup = validateDivisionSetup(body.setup);
      if (badSetup) return fail(badSetup);
      const startSeed = seed() >>> 0;
      const away = buildFixture('wide', startSeed, true)[1];
      const home = {
        lineup: body.setup.squad.lineup.slice(),
        bench: body.setup.squad.bench.slice(),
        formation: body.setup.squad.formation,
        coach: body.setup.squad.coach,
        tactics: body.setup.tactics ?? null
      };
      const awaySetup = {
        lineup: away.players.map(card => card.id),
        bench: away.benchPlayers.map(card => card.id),
        formation: away.formation,
        coach: away.coach.n
      };
      const {data, error} = await db.from('gg_live_division_match')
        .insert({owner_id: owner, match_key: body.matchKey, seed: startSeed, engine_version: engineVersion,
          home, away: awaySetup})
        .select('match_key, seed')
        .single();
      if (error) {
        if (error.code !== '23505') throw error;
        const existing = await db.from('gg_live_division_match')
          .select('match_key, seed, home, away')
          .eq('owner_id', owner).eq('match_key', body.matchKey).single();
        if (existing.error) throw existing.error;
        if (stableJson(existing.data.home) !== stableJson(home)) return fail('request_id_reused');
        return divisionTicket(existing.data);
      }
      return divisionTicket(data);
    }

    if (action === 'div_abandon') {
      if (!exact(body, ['action', 'matchKey']) || !uuid(body.matchKey)) return fail('bad_request');
      const {data: row, error} = await db.from('gg_live_division_match')
        .select('match_key, seq, minute, status, result')
        .eq('owner_id',owner).eq('match_key',body.matchKey).maybeSingle();
      if (error) throw error;
      if (!row) return fail('match_not_found');
      if (row.result || row.status === 'finished') return {ok:true,status:'finished',result:row.result,stored:true};
      if (row.status === 'abandoned') return {ok:true,status:'abandoned',seq:row.seq,minute:row.minute,stored:true};
      if (row.status !== 'active') return fail('session_closed');
      const {data: clock, error:clockError} = await db.rpc('gg_division_clock_read',
        {p_owner:owner,p_match_key:body.matchKey});
      if (clockError) throw clockError;
      if (!clock?.ok) return fail(clock?.error || 'clock_unavailable');
      if (clock.phase === 'finished') return fail('match_finished_requires_finish');
      const {data: updated, error:updateError} = await db.from('gg_live_division_match')
        .update({status:'abandoned',finished_at:new Date().toISOString(),updated_at:new Date().toISOString()})
        .eq('owner_id',owner).eq('match_key',body.matchKey).eq('status','active').is('result',null)
        .select('seq,minute,status').maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return fail('session_closed');
      return {ok:true,status:'abandoned',seq:updated.seq,minute:updated.minute};
    }

    if (action === 'div_finish') {
      // Finalization is server-owned: clients cannot submit or replace the match log.
      if (!exact(body, ['action', 'matchKey']) || !uuid(body.matchKey)) return fail('bad_request');
      const {data: row, error} = await db.from('gg_live_division_match')
        .select('match_key, seed, engine_version, home, away, change_log, result, seq, status')
        .eq('owner_id', owner).eq('match_key', body.matchKey).maybeSingle();
      if (error) throw error;
      if (!row) return fail('match_not_found');
      if (row.engine_version !== engineVersion) return fail('engine_changed');
      if (row.result) return {ok:true, ...row.result, stored:true};
      if (row.status !== 'active') return fail('session_closed');

      const {data: clock, error: clockError} = await db.rpc('gg_division_clock_read',
        {p_owner:owner, p_match_key:body.matchKey});
      if (clockError) throw clockError;
      if (!clock?.ok) return fail(clock?.error || 'clock_unavailable');
      if (clock.minute < 90 || clock.phase !== 'finished') return fail('match_in_progress');

      const log = normalizeLog(row.change_log || []);
      if (!log) return fail('server_journal_invalid');
      const game = createDivision(
        {mode:'division', squad:row.home, tactics:row.home.tactics ?? null},
        row.away, Number(row.seed)
      );
      const played = replayDivision(game, log, 90);
      if (!played.ok || played.problems.length) return fail('server_replay_rejected');
      const result = {
        matchKey:row.match_key,
        engineVersion,
        seed:Number(row.seed),
        score:played.score,
        minute:played.minute,
        events:played.events,
        ratings:played.ratings,
        motm:played.motm,
        subs:played.subs,
        problems:[]
      };
      // The sequence predicate makes finalization race-safe against a concurrent command.
      const {data: updated, error:updateError} = await db.from('gg_live_division_match')
        .update({result, status:'finished', minute:90, finished_at:new Date().toISOString(), updated_at:new Date().toISOString()})
        .eq('owner_id',owner).eq('match_key',body.matchKey).eq('seq',row.seq)
        .eq('status','active').is('result',null)
        .select('result')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) {
        const again = await db.from('gg_live_division_match')
          .select('result, seq, status')
          .eq('owner_id',owner).eq('match_key',body.matchKey).single();
        if (again.error) throw again.error;
        if (again.data.result) return {ok:true, ...again.data.result, stored:true};
        return {...fail('stale_seq'),seq:again.data.seq,status:again.data.status};
      }
      return {ok:true, ...result};
    }

    return fail('bad_request');
  };
}

function divisionTicket(row) {
  const away = row.away;
  return {
    ok: true,
    matchKey: row.match_key,
    seed: Number(row.seed),
    engineVersion,
    opp: {lineup: away.lineup, bench: away.bench, formation: away.formation, coach: away.coach}
  };
}
