import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { makeMatchService, makeDivisionService } from './service.mjs';

const url = Deno.env.get('SUPABASE_URL') ?? '';
// Explicit project allowlist: the deployment only serves the project it is configured for, and
// only if that project is named in GG_MATCH_ALLOWED_PROJECTS. No other project can be reached by
// changing a single env value.
const project = (Deno.env.get('GG_MATCH_PROJECT') ?? '').trim();
const allowed = (Deno.env.get('GG_MATCH_ALLOWED_PROJECTS') ?? '').split(',').map(x => x.trim()).filter(Boolean);
const projectAllowed = /^[a-z0-9]{20}$/.test(project) && allowed.includes(project) &&
  url === `https://${project}.supabase.co`;
// Fixture matches are staging-only test data; the live game runs without them.
const fixturesEnabled = Deno.env.get('GG_MATCH_ENABLE_FIXTURES') === 'true';
// Division replay is switched on per project, so a deployment can carry the code without serving it.
const divisionEnabled = Deno.env.get('GG_MATCH_ENABLE_DIVISION') === 'true';
const origin = Deno.env.get('GG_MATCH_TEST_ORIGIN');
const headers = {'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS', ...(origin ? {'Access-Control-Allow-Origin':origin} : {})};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status,headers});
const error = (code: string, status: number) => reply({ok:false,error:code},status);

Deno.serve(async (req) => {
  if (!projectAllowed) return error('disabled',503);
  if (req.headers.has('origin') && req.headers.get('origin') !== origin) return error('origin_not_allowed',403);
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (req.method !== 'POST') return error('method_not_allowed',405);
  const token = req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return error('not_signed_in',401);
  try {
    const options = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
    const auth = createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,options);
    const {data:{user},error:authError} = await auth.auth.getUser(token);
    if (authError || !user || user.is_anonymous) return error('not_signed_in',401);
    // Staging operator supplies verified account IDs. No open fixture sessions.
    const testers = (Deno.env.get('GG_MATCH_TESTERS') ?? '').split(',').map(x => x.trim());
    if (!testers.includes(user.id)) return error('test_account_required',403);
    const reader = req.body?.getReader();
    if (!reader) return error('bad_request',400);
    let bytes = 0, raw = '';
    const decoder = new TextDecoder('utf-8',{fatal:true});
    let input;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 8192) { await reader.cancel(); return error('body_too_large',413); }
        raw += decoder.decode(value,{stream:true});
      }
      input = JSON.parse(raw + decoder.decode());
    } catch { return error('bad_request',400); }
    const db = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,options);
    // Division: replay-at-finish on its own table, no gg-season, no division rating.
    if (typeof input?.action === 'string' && input.action.startsWith('div_')) {
      if (!divisionEnabled) return error('division_disabled',403);
      const division = makeDivisionService(db);
      const divisionResult: any = await division(user.id, input);
      if (divisionResult.ok) return reply(divisionResult);
      return reply(divisionResult, divisionResult.error === 'match_not_found' ? 404 : 400);
    }
    // Standard fixture matches are staging test data only.
    if (!fixturesEnabled) return error('fixtures_disabled',403);
    const get = async (owner: string, id: string) => {
      const {data,error} = await db.from('gg_live_match_sessions').select('*').eq('id',id).eq('owner_id',owner).maybeSingle();
      if (error) throw error;
      return data;
    };
    const match = makeMatchService({
      async create(row: Record<string, unknown>) {
        const {data,error} = await db.from('gg_live_match_sessions').insert(row).select().single();
        if (!error) return data;
        if (error.code !== '23505') throw error;
        const previous = await db.from('gg_live_match_sessions').select('*').eq('owner_id',row.owner_id).eq('create_id',row.create_id).single();
        if (previous.error) throw previous.error;
        return previous.data;
      },
      get,
      async events(id: string, after: number, through: number) {
        const {data,error} = await db.from('gg_live_match_events').select('seq,event').eq('session_id',id)
          .gt('seq',after).lte('seq',through).order('seq');
        if (error) throw error;
        return data.map(row => ({...row.event,seq:row.seq}));
      },
      async receipt(id: string, requestId: string) {
        const {data,error} = await db.from('gg_live_match_receipts').select('intent,response').eq('session_id',id).eq('request_id',requestId).maybeSingle();
        if (error) throw error;
        return data;
      },
      async commit(args: Record<string, unknown>) {
        const {data,error} = await db.rpc('gg_live_match_commit',args);
        if (error) throw error;
        return data;
      }
    });
    const result = await match(user.id,input);
    if (result.ok) return reply(result);
    return reply(result, result.error === 'session_not_found' ? 404 : result.error === 'stale_seq' ? 409 : 400);
  } catch {
    return error('server_error',500);
  }
});
