import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

// Applies supabase/migrations to a throwaway Postgres (with stubs for Supabase-managed
// schemas: auth, storage, vault, cron, net) and checks RLS, search and server helpers.
// Usage: cd scripts/db-check && npm install && npm run check

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2] ?? path.join(here, '../../supabase/migrations');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nhip-pg-'));
fs.chmodSync(dataDir, 0o777);
const pgs = new EmbeddedPostgres({ databaseDir: path.join(dataDir, 'data'), user: 'postgres', password: 'pw', port: 54329, persistent: false });
await pgs.initialise();
await pgs.start();
await pgs.createDatabase('t');
const c = new pg.Client({ host: 'localhost', port: 54329, user: 'postgres', password: 'pw', database: 't' });
await c.connect();

const stubs = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon, service_role;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text, metadata jsonb);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
alter table storage.objects enable row level security; grant usage on schema storage to authenticated, anon, service_role;
grant select, insert, update, delete on storage.objects to authenticated; grant execute on function storage.foldername(text) to authenticated;
create schema vault; create table vault.secrets (id uuid primary key default gen_random_uuid(), name text, secret text, description text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text default null, d text default null) returns uuid language sql as $$ insert into vault.secrets(name, secret, description) values (n, s, d) returning id $$;
create function vault.update_secret(i uuid, s text) returns void language sql as $$ update vault.secrets set secret = s where id = i $$;
create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$
  insert into cron.job values (a, b, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command;
  select 1::bigint $$;
create schema extensions; create schema net; create table net.calls (url text, body jsonb, headers jsonb);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$
  insert into net.calls values (url, body, headers); select 1::bigint $$;
create role supabase_auth_admin nologin; grant usage on schema auth to supabase_auth_admin; grant insert on auth.users to supabase_auth_admin;
grant usage on schema public to authenticated, anon, service_role;
-- Same as a new hosted project: the API roles get no read/write rights on new tables by default.
alter default privileges in schema public grant truncate, references, trigger on tables to authenticated, anon, service_role;
`;
await c.query(stubs);

for (const f of fs.readdirSync(dir).sort()) {
  let sql = fs.readFileSync(path.join(dir, f), 'utf8');
  sql = sql.replace(/create extension if not exists pg_cron;/, '').replace(/create extension if not exists pg_net with schema extensions;/, '');
  try {
    await c.query(sql);
    console.log('OK  ', f);
  } catch (e) {
    console.log('FAIL', f, e.message, e.position ? sql.slice(Math.max(0, e.position - 200), Number(e.position) + 50) : '');
    process.exitCode = 1;
  }
}

try {
if (!process.exitCode) {
  const A = '11111111-1111-1111-1111-111111111111';
  const B = '22222222-2222-2222-2222-222222222222';
  const q = async (sql, params) => (await c.query(sql, params)).rows;
  const as = async (uid, fn) => {
    await c.query('begin');
    await c.query('set local role authenticated'); await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    try { return await fn(); } finally { await c.query('rollback'); }
  };
  const fails = async (sql, params) => { await c.query('savepoint s'); try { await c.query(sql, params); await c.query('release savepoint s'); return false; } catch { await c.query('rollback to savepoint s'); return true; } };
  const check = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) process.exitCode = 1; };

  await q(`insert into auth.users(id, raw_user_meta_data) values ($1, '{"full_name":"An"}'), ($2, '{}')`, [A, B]);
  check((await q('select count(*)::int n from work_hours where user_id=$1', [A]))[0].n === 7, 'signup creates 7 work_hours rows');
  check((await q('select count(*)::int n from capacity_settings where user_id=$1', [A]))[0].n === 14, 'signup creates 14 capacity rows');
  check((await q('select display_name from profiles where id=$1', [A]))[0].display_name === 'An', 'profile display_name from metadata');

  // A creates data (committed, as superuser for setup with user_id A)
  const [col] = await q(`insert into collections(user_id, space, kind, name) values ($1,'study','subject','Mạng máy tính') returning id`, [A]);
  await q(`insert into tasks(user_id, space, collection_id, title, description) values ($1,'study',$2,'Báo cáo môn Mạng','Viết phần định tuyến')`, [A, col.id]);
  await q(`insert into notes(user_id, space, title, plain_text) values ($1,'study','Bài giảng đầu tiên','Giao thức TCP và đường truyền')`, [A]);

  await as(B, async () => {
    check((await q('select * from tasks')).length === 0, 'RLS: B cannot see A tasks');
    check((await q('select * from search_all($1)', ['bao cao'])).length === 0, 'RLS: B search returns nothing');
    const blocked = await fails(`insert into tasks(user_id, space, title) values ($1,'work','x')`, [A]);
    check(blocked, 'RLS: B cannot insert rows for A');
    const fkBlocked = await fails(`insert into tasks(space, title, collection_id) values ('study','x',$1)`, [col.id]);
    check(fkBlocked, "B cannot attach a task to A's collection");
  });

  await as(A, async () => {
    check((await q('select * from tasks')).length === 1, 'RLS: A sees own task');
    const r1 = await q('select kind, title from search_all($1)', ['bao cao mang']);
    check(r1.length === 1 && r1[0].kind === 'task', 'search without diacritics matches "Báo cáo môn Mạng"');
    const r2 = await q('select kind from search_all($1)', ['duong truy']);
    check(r2.length === 1 && r2[0].kind === 'note', 'prefix + đ→d search matches note "đường truyền"');
    const r3 = await q('select kind from search_all($1)', ["'):*&|!"]);
    check(r3.length === 0, 'garbage query is safe');
    const [t] = await q(`insert into tasks(space, title) values ('work','Gọi khách hàng A') returning id, user_id`);
    check(t.user_id === A, 'user_id defaults to auth.uid()');
    const colBlocked = await fails(`update profiles set daily_ai_calls = 0`);
    check(colBlocked, 'user cannot reset daily_ai_calls');
    await q(`update profiles set ai_privacy_mode = true`);
    const secretBlocked = await fails('select refresh_token_secret_id from google_connections');
    check(secretBlocked, 'vault secret id not selectable by user');
    const rpcBlocked = await fails('select read_google_refresh_token($1)', [A]);
    check(rpcBlocked, 'user cannot call read_google_refresh_token');
    const doneBad = await fails(`update tasks set status='done' where id=$1`, [t.id]);
    check(doneBad, 'done requires completed_at');
  });

  // service role helpers
  await q(`update profiles set daily_ai_calls = 0 where id = $1`, [A]);
  const calls = [];
  for (let i = 0; i < 3; i++) calls.push((await q('select consume_ai_call($1, 2) ok', [A]))[0].ok);
  check(JSON.stringify(calls) === '[true,true,false]', 'consume_ai_call enforces daily limit');
  await q(`select store_google_refresh_token($1, 'tok-1')`, [A]);
  await q(`select store_google_refresh_token($1, 'tok-2')`, [A]);
  check((await q('select read_google_refresh_token($1) t', [A]))[0].t === 'tok-2', 'refresh token stored/rotated in vault');
  check((await q(`select count(*)::int n from vault.secrets where name like 'google_refresh_%'`))[0].n === 1, 'single vault secret per user');
  await q('select delete_google_refresh_token($1)', [A]);
  check((await q(`select count(*)::int n from vault.secrets where name like 'google_refresh_%'`))[0].n === 0, 'disconnect deletes vault secret');

  // Habit profile (migration 006)
  await as(A, async () => {
    await q(`insert into habit_settings(answers) values ('{"overrun":"often"}')`);
    await q(`insert into vocab_entries(short, meaning, collection_id) values ('mmt','Mạng máy tính',$1)`, [col.id]);
    const dupCaught = await fails(`insert into vocab_entries(short, meaning) values (' MMT ','x')`);
    check(dupCaught, 'vocab: one entry per abbreviation (case/space-insensitive)');
    await q(`insert into vocab_entries(short, meaning) values ('MMT','x') on conflict (user_id, short_key) do nothing`);
    check((await q('select count(*)::int n from vocab_entries'))[0].n === 1, 'vocab: upsert on short_key ignores duplicates');
    for (let i = 0; i < 35; i++) await q(`insert into ai_corrections(input_text, field, user_value) values ($1,'collection','Mạng máy tính')`, [`câu ${i}`]);
    check((await q('select count(*)::int n from ai_corrections'))[0].n === 30, 'corrections trimmed to the last 30');
  });
  await as(B, async () => {
    check((await q('select * from vocab_entries')).length === 0 && (await q('select * from habit_settings')).length === 0, 'RLS: B cannot see A habit profile');
    const colBad = await fails(`insert into vocab_entries(short, meaning, collection_id) values ('x','y',$1)`, [col.id]);
    check(colBad, "B cannot point a nickname at A's subject");
    const forA = await fails(`insert into ai_corrections(user_id, input_text, field) values ($1,'x','space')`, [A]);
    check(forA, 'B cannot write corrections for A');
  });

  // Audio retention (migration 007)
  const [recNote] = await q(`insert into notes(user_id, space, title) values ($1,'study','Ghi âm') returning id`, [A]);
  const [audio] = await q(
    `insert into attachments(user_id, owner_type, owner_id, type, storage_path, transcript_status) values ($1,'note',$3,'audio',$2,'none') returning id`,
    [A, `${A}/rec/seg-000.m4a`, recNote.id],
  );
  await q(`insert into storage.objects(bucket_id, name, owner_id, metadata) values ('attachments', $1, $2, '{"size": 3000000, "mimetype": "audio/mp4"}'), ('attachments', $3, $2, '{"size": 400000, "mimetype": "image/jpeg"}'), ('attachments', $4, $5, '{"size": 9999999, "mimetype": "audio/mp4"}')`,
    [`${A}/rec/seg-000.m4a`, A, `${A}/img/1.jpg`, `${B}/rec/x.m4a`, B]);
  await as(A, async () => {
    const [{ storage_usage: u }] = await q('select public.storage_usage()');
    check(u.audio === 3000000 && u.image === 400000, 'storage_usage counts only my own files', JSON.stringify(u));
    const cantSet = await fails(`update attachments set audio_deleted_at = now() where id = $1`, [audio.id]);
    check(cantSet, 'app cannot mark audio deleted itself (server only)');
  });
  await c.query('begin'); await c.query('set local role anon');
  check(await fails('select public.storage_usage()'), 'anon cannot read storage usage');
  await c.query('rollback');

  // Cron → Edge Functions without the service_role key (migration 013): a random token in
  // Vault, checked by the database; only the service role may ask.
  const [{ decrypted_secret: token }] = await q(`select decrypted_secret from vault.decrypted_secrets where name = 'cron_token'`);
  check(typeof token === 'string' && token.length >= 32, 'migration creates a long random cron token');
  check((await q('select public.check_cron_token($1) ok', [token]))[0].ok === true, 'cron token accepted');
  check((await q(`select public.check_cron_token('x') ok`))[0].ok === false, 'short token rejected');
  check((await q('select public.check_cron_token($1) ok', [token.replace(/.$/, '0') === token ? token.replace(/.$/, '1') : token.replace(/.$/, '0')]))[0].ok === false, 'wrong token rejected');
  for (const role of ['anon', 'authenticated']) {
    await c.query('begin'); await c.query(`set local role ${role}`);
    check(await fails('select public.check_cron_token($1)', [token]), `${role} cannot test cron tokens`);
    await c.query('rollback');
  }
  check((await q(`select has_function_privilege('service_role', 'public.check_cron_token(text)', 'execute') v`))[0].v, 'service role can check cron tokens');
  await q(`select vault.create_secret('https://example.test', 'project_url'), vault.create_secret('anon-jwt', 'anon_key')`);
  await q('delete from net.calls');
  await q(`select public.invoke_edge_function('push-dispatch', '{}')`);
  const [call] = await q(`select url, headers from net.calls`);
  check(call?.url === 'https://example.test/functions/v1/push-dispatch' && call.headers.Authorization === 'Bearer anon-jwt' && call.headers['x-nhip-cron'] === token,
    'jobs call functions with the anon JWT + cron token when no service key is stored');
  await q(`delete from vault.secrets where name in ('project_url', 'anon_key')`);

  // Expired audio is purged even when nothing waits for transcription (migration 010):
  // the transcribe job must fire for an expired recording and stay quiet otherwise.
  await q(`select vault.create_secret('https://example.test', 'project_url'), vault.create_secret('test-key', 'service_role_key')`);
  const [{ command }] = await q(`select command from cron.job where jobname = 'nhip-transcribe'`);
  const fires = async () => {
    await q('delete from net.calls');
    await q(command);
    return (await q(`select count(*)::int n from net.calls where url = 'https://example.test/functions/v1/transcribe-audio'`))[0].n === 1;
  };
  check(!(await fires()), 'transcribe job stays quiet when there is no work');
  await q(`update attachments set transcript_status = 'done', audio_expires_at = now() - interval '1 minute' where id = $1`, [audio.id]);
  check(await fires(), 'transcribe job fires when a recording passed its 14 days (purge)');
  await q(`update attachments set audio_deleted_at = now() where id = $1`, [audio.id]);
  check(!(await fires()), 'transcribe job stays quiet once the audio is purged');

  // Trigger functions are not callable by app roles (migration 011), yet triggers still fire.
  const exposed = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.prorettype = 'trigger'::regtype
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
  check(exposed.length === 0, `no SECURITY DEFINER trigger function executable by anon/authenticated (${exposed.map((r) => r.proname).join(', ')})`);
  const C = '33333333-3333-3333-3333-333333333333';
  await c.query('begin'); await c.query('set local role supabase_auth_admin');
  await c.query(`insert into auth.users(id, raw_user_meta_data) values ($1, '{}')`, [C]);
  await c.query('commit');
  check((await q('select count(*)::int n from reminder_settings where user_id = $1', [C]))[0].n === 1, 'signup trigger still runs for the auth role');
  check((await q(`select proconfig from pg_proc where oid = 'public.set_updated_at()'::regprocedure`))[0].proconfig?.includes('search_path=""'), 'set_updated_at has a fixed search_path');

  // Table rights on a new hosted project (migration 012): the server can read and write every
  // table, anon reads nothing, the Vault id stays hidden, and later tables get the same default.
  const [rights] = await q(`select
      string_agg(c.relname, ',') filter (where has_table_privilege('anon', c.oid, 'select')) as anon_select,
      string_agg(c.relname, ',') filter (where not has_table_privilege('service_role', c.oid, 'select,insert,update,delete')) as service_missing
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`);
  check(!rights.anon_select, `anon cannot select any table (${rights.anon_select ?? ''})`);
  check(!rights.service_missing, `service role can read and write every table (${rights.service_missing ?? ''})`);
  check(!(await q(`select has_column_privilege('authenticated', 'public.google_connections', 'refresh_token_secret_id', 'select') v`))[0].v, 'authenticated cannot read the Vault secret id');
  await q('create table public.zz_future (id int primary key)');
  const [future] = await q(`select has_table_privilege('authenticated', 'public.zz_future', 'select,insert,update,delete') auth, has_table_privilege('anon', 'public.zz_future', 'select') anon`);
  check(future.auth && !future.anon, 'tables added later: rights for authenticated, none for anon');
  await q('drop table public.zz_future');

  // Góp ý / Báo lỗi (migration 014): sender and admins read it, only admins change the status.
  await q('insert into app_admins(user_id) values ($1) on conflict do nothing', [C]);
  const fid = await as(A, async () => {
    const [row] = await q(`insert into feedback(kind, message, platform, route) values ('bug', 'Nút lưu không chạy', 'web', '/settings') returning id`);
    check((await q('select count(*)::int n from feedback'))[0].n === 1, 'feedback: the sender reads their own message');
    check(await fails(`insert into feedback(user_id, kind, message) values ($1, 'idea', 'x')`, [B]), 'feedback: cannot send as someone else');
    check(await fails(`insert into feedback(kind, message, status) values ('idea', 'x', 'done')`), 'feedback: a new message cannot pre-set its status');
    check(await fails(`insert into feedback(kind, message) values ('idea', '   ')`), 'feedback: an empty message is refused');
    await q(`update feedback set status = 'done'`);
    check((await q('select status from feedback'))[0].status === 'new', 'feedback: the sender cannot change the status');
    return row.id;
  });
  await q(`insert into feedback(id, user_id, kind, message) values ($1, $2, 'bug', 'Nút lưu không chạy')`, [fid, A]);
  await as(B, async () => {
    check((await q('select count(*)::int n from feedback'))[0].n === 0, 'feedback: another user cannot read it');
    check((await q('select count(*)::int n from feedback_senders()'))[0].n === 0, 'feedback: senders list is empty for non-admins');
  });
  await as(C, async () => {
    check((await q('select count(*)::int n from feedback'))[0].n === 1, 'feedback: the admin reads every message');
    await q(`update feedback set status = 'read' where id = $1`, [fid]);
    check((await q('select status from feedback where id = $1', [fid]))[0].status === 'read', 'feedback: the admin marks it read');
    check(await fails(`update feedback set message = 'sửa' where id = $1`, [fid]), 'feedback: nobody edits the message');
    const senders = await q('select display_name from feedback_senders()');
    check(senders.length === 1 && senders[0].display_name === 'An', 'feedback: the admin sees the sender name, not the email');
  });
  check(!(await q(`select has_table_privilege('anon', 'public.feedback', 'select') v`))[0].v, 'feedback: anon has no access');
  await as(A, async () => {
    for (let i = 0; i < 19; i++) await q(`insert into feedback(kind, message) values ('idea', 'ý ' || $1)`, [String(i)]);
    check(await fails(`insert into feedback(kind, message) values ('idea', 'thêm nữa')`), 'feedback: at most 20 messages a day');
  });
  const shot = (uid) => `${uid}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`;
  await as(A, async () => {
    check(!(await fails(`insert into storage.objects(bucket_id, name) values ('feedback', $1)`, [shot(A)])), 'feedback screenshot: upload into own folder');
    check(await fails(`insert into storage.objects(bucket_id, name) values ('feedback', $1)`, [shot(B)]), 'feedback screenshot: not into another user folder');
  });
  await q(`insert into storage.objects(bucket_id, name) values ('feedback', $1)`, [shot(A)]);
  await as(B, async () => check((await q(`select count(*)::int n from storage.objects where bucket_id = 'feedback'`))[0].n === 0, 'feedback screenshot: hidden from other users'));
  await as(C, async () => check((await q(`select count(*)::int n from storage.objects where bucket_id = 'feedback'`))[0].n === 1, 'feedback screenshot: visible to the admin'));
  check((await q(`select public from storage.buckets where id = 'feedback'`))[0].public === false, 'feedback bucket is private');

  // Own AI keys (migration 015): only the service role reads or writes a key; the app sees last4.
  const asService = async (fn) => {
    await c.query('begin'); await c.query('set local role service_role');
    try { return await fn(); } finally { await c.query('commit'); }
  };
  await as(A, async () => {
    check(await fails(`select store_user_ai_key($1, 'AQ.fake-key-1234', '1234')`, [A]), 'ai key: a user cannot store a key directly');
    check(await fails(`select read_user_ai_key($1)`, [A]), 'ai key: a user cannot read a key back');
  });
  await asService(() => q(`select store_user_ai_key($1, 'AQ.fake-key-1234', '1234')`, [A]));
  await asService(() => q(`select store_user_ai_key($1, 'AQ.fake-key-5678', '5678')`, [A]));
  const aiSecrets = async (uid) => (await q(`select count(*)::int n from vault.secrets where name = 'ai_key_' || $1`, [uid]))[0].n;
  check((await aiSecrets(A)) === 1, 'ai key: replacing a key keeps one Vault secret');
  check((await asService(() => q('select read_user_ai_key($1) k', [A])))[0].k === 'AQ.fake-key-5678', 'ai key: the server reads the newest key');
  await as(A, async () => {
    const rows = await q('select last4 from user_ai_keys');
    check(rows.length === 1 && rows[0].last4 === '5678', 'ai key: the owner sees only the last 4 characters');
    check(await fails('select secret_id from user_ai_keys'), 'ai key: the Vault id stays hidden');
  });
  await as(B, async () => check((await q('select count(*)::int n from user_ai_keys'))[0].n === 0, 'ai key: other users see nothing'));
  await asService(() => q('select delete_user_ai_key($1)', [A]));
  check((await aiSecrets(A)) === 0 && (await q('select count(*)::int n from user_ai_keys'))[0].n === 0, 'ai key: removing it deletes the Vault secret');
  await asService(() => q(`select store_user_ai_key($1, 'AQ.fake-key-9999', '9999')`, [B]));
  await q('delete from auth.users where id = $1', [B]);
  check((await aiSecrets(B)) === 0, 'ai key: leaving Nhịp deletes the Vault secret');
  const shared = async (uid) => (await asService(() => q('select may_use_shared_ai($1) v', [uid])))[0].v;
  check((await shared(A)) === false && (await shared(C)) === true, 'ai key: without a key only admins use the project key');
  await as(A, async () => {
    await q('update app_config set ai_shared = true');
    check((await q('select ai_shared from app_config'))[0].ai_shared === false, 'ai key: a non-admin cannot open the shared key');
  });
  await as(C, async () => {
    await q('update app_config set ai_shared = true');
    check((await q('select ai_shared from app_config'))[0].ai_shared === true, 'ai key: the admin can switch sharing on');
  });
  await q('update app_config set ai_shared = true');
  check((await shared(A)) === true, 'ai key: the admin can let everyone use the project key');
  check(!(await q(`select has_table_privilege('anon', 'public.app_config', 'select') v`))[0].v, 'app_config: anon has no access');

  // Web Push keys made by the server (migration 017): users read the public key only.
  await as(A, async () => {
    check(await fails(`select store_vapid_keys('pub-a', 'priv-a')`), 'vapid: a user cannot store keys');
    check(await fails('select * from read_vapid_keys()'), 'vapid: a user cannot read the private key');
  });
  const first = (await asService(() => q(`select store_vapid_keys('pub-1', 'priv-1') k`)))[0].k;
  const second = (await asService(() => q(`select store_vapid_keys('pub-2', 'priv-2') k`)))[0].k;
  check(first === 'pub-1' && second === 'pub-1', 'vapid: the first key pair wins');
  const keys = await asService(() => q('select * from read_vapid_keys()'));
  check(keys.length === 1 && keys[0].private_key === 'priv-1', 'vapid: the server reads the stored pair');
  check((await q(`select count(*)::int n from vault.secrets where name = 'vapid_private'`))[0].n === 1, 'vapid: one Vault secret');
  await as(A, async () => {
    check((await q('select vapid_public from app_config'))[0].vapid_public === 'pub-1', 'vapid: users read the public key');
    await q(`update app_config set vapid_public = 'evil'`).catch(() => null);
  });
  check((await q('select vapid_public from app_config'))[0].vapid_public === 'pub-1', 'vapid: users cannot change the public key');
}

} catch (e) { console.log('FAIL exception', e.message); process.exitCode = 1; }
await c.end();
await pgs.stop();
fs.rmSync(dataDir, { recursive: true, force: true });
