-- ── «ربط المساعد»: the private copy an assistant may read ─────────
--
-- Meran's log lives on the phone. When Hamza links an assistant
-- (Settings › الخصوصية › ربط المساعد) the app keeps a one-way copy of
-- his saved sessions here — date, exercise names, weights and their
-- unit, sets and reps, nothing else — and, since 22 Dec 2026, of his
-- plan as the app works it out: today and the days ahead, each a
-- workout or a rest, with the planned exercises, sets and target reps;
-- and, since 28 Dec 2026, of the session he has just started (that it
-- started, when, and what it holds — then that it ended).
-- A linked assistant may READ these. Nothing in this file lets an
-- assistant change any of them.
--
-- Since 29 Dec 2026 an assistant he allowed to may also FILE A REQUEST
-- for a change (to his plan, today's weights, his settings): a row in
-- `requests`, and nothing more. Only the phone — with the link's device
-- key — can settle a request, and it does so after he approves it in the
-- app. The assistant's token can make one, read how its own ended, and
-- take one back; it cannot approve one.
--
-- The database is the authority. The web functions that call it hold no
-- secret: they reach these functions with the project's publishable
-- key, which is public by design. So every function below checks the
-- caller's own secret itself — the phone's device key, a pairing code,
-- an authorization code with its PKCE verifier, an access or refresh
-- token — and only hashes of those are ever stored. The tables sit in a
-- schema the API does not expose, with row security on and no policy.
--
-- Every function takes one jsonb and returns one jsonb:
--   { "ok": true, … }   or   { "ok": false, "error": "<code>" }
--
-- Idempotent: safe to run again on a database that already has it.

create schema if not exists meran_link;

create table if not exists meran_link.links (
  id           text primary key,
  device_hash  text not null,
  since        date,                       -- sessions before this day are never kept
  created_at   timestamptz not null default now(),
  last_sync_at timestamptz,
  last_read_at timestamptz,
  seen_at      timestamptz                 -- when the phone last spoke for this link
);
alter table meran_link.links add column if not exists seen_at timestamptz;

-- Whose server this is. The first phone to start a link claims it; from
-- then on only that phone (its owner key, kept on the device) may start
-- one. Hamza: «اربط الوصول بحسابي فقط» — the app is a public page, and a
-- stranger who opens it must not be able to park a log of their own here.
-- To hand the server to a new phone: delete this row.
create table if not exists meran_link.owner (
  one        boolean primary key default true check (one),
  key_hash   text not null,
  claimed_at timestamptz not null default now()
);

create table if not exists meran_link.sessions (
  link_id    text   not null references meran_link.links(id) on delete cascade,
  session_id text   not null,
  day        date   not null,
  seq        bigint not null default 0,     -- order within a day
  data       jsonb  not null,               -- the shared shape, nothing more
  updated_at timestamptz not null default now(),
  primary key (link_id, session_id)
);
create index if not exists sessions_by_day on meran_link.sessions (link_id, day, seq);

-- The plan as the phone last worked it out: one row a link, replaced
-- whole each time. It ends with its link, like everything else.
create table if not exists meran_link.plans (
  link_id    text primary key references meran_link.links(id) on delete cascade,
  data       jsonb not null,               -- the shared plan shape, nothing more
  updated_at timestamptz not null default now()
);

-- The session he has running, as the phone last reported it: one row a
-- link, replaced when a session starts and again when it ends. It ends
-- with its link, like everything else.
-- `finished` is the last session he saved and ended («احفظ وأنهِ»): set
-- only by a report that says 'finished', and left alone by whatever is
-- reported after it — a session he starts, or one he drops — so that a
-- workout he finished is not hidden by one he backed out of.
create table if not exists meran_link.active (
  link_id    text primary key references meran_link.links(id) on delete cascade,
  data       jsonb not null,               -- the shared start-of-session shape, nothing more
  updated_at timestamptz not null default now(),
  finished   jsonb                         -- the last report that said 'finished', same shape
);

-- What an assistant asked to have changed, and how it ended. A request
-- changes nothing by being here: the phone fetches it, he approves or
-- refuses it in the app, and the phone says which.
create table if not exists meran_link.requests (
  id          text primary key,
  link_id     text not null references meran_link.links(id) on delete cascade,
  client_id   text not null,                 -- which assistant asked
  data        jsonb not null,                -- the shared request shape, nothing more
  status      text not null default 'pending'
              check (status in ('pending', 'applied', 'rejected', 'failed', 'expired', 'withdrawn')),
  result      jsonb,                         -- a few words from the phone on how it ended
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  seen_at     timestamptz,                   -- when the phone first fetched it
  resolved_at timestamptz
);
create index if not exists requests_by_link on meran_link.requests (link_id, created_at desc);

create table if not exists meran_link.pairings (
  code_hash  text primary key,
  link_id    text not null references meran_link.links(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists meran_link.clients (
  id            text primary key,
  name          text,
  redirect_uris jsonb not null,
  created_at    timestamptz not null default now()
);

create table if not exists meran_link.auth_codes (
  code_hash    text primary key,
  link_id      text not null references meran_link.links(id) on delete cascade,
  client_id    text not null,
  redirect_uri text not null,
  challenge    text not null,
  resource     text,
  scope        text,
  expires_at   timestamptz not null
);

create table if not exists meran_link.tokens (
  hash       text primary key,
  link_id    text not null references meran_link.links(id) on delete cascade,
  client_id  text not null,
  kind       text not null check (kind in ('access', 'refresh')),
  resource   text,
  scope      text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists tokens_by_link on meran_link.tokens (link_id);

-- Which assistants hold a grant on a link, for the app's «مربوط مع …».
create table if not exists meran_link.grants (
  link_id      text not null references meran_link.links(id) on delete cascade,
  client_id    text not null,
  client_name  text,
  linked_at    timestamptz not null default now(),
  last_used_at timestamptz,
  primary key (link_id, client_id)
);

create table if not exists meran_link.throttle (
  bucket text primary key,
  n      integer not null default 0,
  at     timestamptz not null default now()
);

alter table meran_link.owner      enable row level security;
alter table meran_link.links      enable row level security;
alter table meran_link.sessions   enable row level security;
alter table meran_link.plans      enable row level security;
alter table meran_link.active     enable row level security;
alter table meran_link.requests   enable row level security;
alter table meran_link.pairings   enable row level security;
alter table meran_link.clients    enable row level security;
alter table meran_link.auth_codes enable row level security;
alter table meran_link.tokens     enable row level security;
alter table meran_link.grants     enable row level security;
alter table meran_link.throttle   enable row level security;

-- ── helpers (not reachable from the API: the schema is not exposed) ──

create or replace function meran_link.h(v text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(v, ''), 'UTF8')), 'hex')
$$;

-- PKCE S256: base64url(sha256(verifier)), unpadded.
create or replace function meran_link.s256(v text) returns text
language sql immutable set search_path = '' as $$
  select rtrim(translate(encode(sha256(convert_to(coalesce(v, ''), 'UTF8')), 'base64'), '+/', '-_'), '=')
$$;

create or replace function meran_link.bucket(kind text, win integer) returns text
language sql stable set search_path = '' as $$
  select kind || ':' || floor(extract(epoch from now()) / win)::bigint::text
$$;

-- Counts one event of `kind` in the current window; false once past `cap`.
create or replace function meran_link.hit(kind text, cap integer, win integer) returns boolean
language plpgsql set search_path = '' as $$
declare c integer;
begin
  insert into meran_link.throttle as t (bucket, n) values (meran_link.bucket(kind, win), 1)
    on conflict (bucket) do update set n = t.n + 1, at = now()
    returning n into c;
  return c <= cap;
end $$;

create or replace function meran_link.over(kind text, cap integer, win integer) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select n >= cap from meran_link.throttle where bucket = meran_link.bucket(kind, win)), false)
$$;

create or replace function meran_link.sweep() returns void
language plpgsql set search_path = '' as $$
begin
  delete from meran_link.pairings   where expires_at < now();
  delete from meran_link.auth_codes where expires_at < now();
  delete from meran_link.tokens     where expires_at < now();
  delete from meran_link.throttle   where at < now() - interval '1 day';
  delete from meran_link.links      where meran_link.stale(id);
end $$;

-- A link whose phone has been silent for ninety days is over: the phone
-- was lost, or the app removed, and nobody is left to end it. Its copy
-- and its grants go (here, and the moment an assistant next asks).
create or replace function meran_link.stale(p_link text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from meran_link.links
    where id = p_link and coalesce(seen_at, created_at) < now() - interval '90 days'
  )
$$;

-- The phone spoke for its link (at most one write an hour).
create or replace function meran_link.touch(p_link text) returns void
language sql set search_path = '' as $$
  update meran_link.links set seen_at = now()
  where id = p_link and (seen_at is null or seen_at < now() - interval '1 hour')
$$;

create or replace function meran_link.owns(p_link text, p_key text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from meran_link.links
    where id = p_link and length(coalesce(p_key, '')) >= 32 and device_hash = meran_link.h(p_key)
  )
$$;

-- May a token with this scope file requests? («changes.propose», granted
-- on the consent page beside «workouts.read», or not at all.)
create or replace function meran_link.may_propose(p_scope text) returns boolean
language sql immutable set search_path = '' as $$
  select 'changes.propose' = any (string_to_array(coalesce(p_scope, ''), ' '))
$$;

-- A request nobody answered in time is over.
create or replace function meran_link.lapse(p_link text) returns void
language sql set search_path = '' as $$
  update meran_link.requests set status = 'expired', resolved_at = now()
  where link_id = p_link and status = 'pending' and expires_at <= now()
$$;

-- ── the phone's side: it holds the link's device key ─────────────

create or replace function public.ml_link_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id  text := p->>'link_id';
  v_key text := p->>'device_key';
  v_owner text := p->>'owner_key';
  v_since date;
begin
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]{16,64}$' or length(coalesce(v_key, '')) < 32
     or length(coalesce(v_owner, '')) < 32 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  begin
    v_since := nullif(p->>'since', '')::date;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end;
  -- The first phone claims the server; any other is turned away.
  insert into meran_link.owner (key_hash) values (meran_link.h(v_owner)) on conflict (one) do nothing;
  if not exists (select 1 from meran_link.owner where key_hash = meran_link.h(v_owner)) then
    return jsonb_build_object('ok', false, 'error', 'not_owner');
  end if;
  if not meran_link.hit('start', 60, 3600) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  perform meran_link.sweep();
  if (select count(*) from meran_link.links) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'full');
  end if;
  begin
    insert into meran_link.links (id, device_hash, since) values (v_id, meran_link.h(v_key), v_since);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- A one-time code the phone shows and Hamza types on the consent page.
create or replace function public.ml_pair_code(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   text := p->>'link_id';
  v_code text := p->>'code';
  v_ttl  integer := least(900, greatest(60, coalesce((p->>'ttl')::integer, 600)));
  v_exp  timestamptz := now() + make_interval(secs => v_ttl);
begin
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  perform meran_link.touch(v_id);
  if length(coalesce(v_code, '')) < 9 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  delete from meran_link.pairings where link_id = v_id or expires_at < now();
  -- A code another link holds right now is never taken over: the caller
  -- draws a new one. (Taking it over would pair that person's assistant
  -- with this link.)
  begin
    insert into meran_link.pairings (code_hash, link_id, expires_at) values (meran_link.h(v_code), v_id, v_exp);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'retry');
  end;
  return jsonb_build_object('ok', true, 'expires_at', v_exp);
end $$;

-- One-way: the phone's saved sessions in, never out to the phone.
create or replace function public.ml_sync(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id    text := p->>'link_id';
  v_since date;
  v_item  jsonb;
  v_day   date;
  v_n     integer;
  v_up    jsonb := coalesce(p->'upsert', '[]'::jsonb);
  v_rm    jsonb := coalesce(p->'remove', '[]'::jsonb);
  v_plan  jsonb := p->'plan';                -- optional: a phone that sends none leaves the stored one as it is
  v_act   jsonb := p->'active';              -- optional, the same way: a session that started, or ended
begin
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  perform meran_link.touch(v_id);
  if jsonb_typeof(v_up) <> 'array' or jsonb_typeof(v_rm) <> 'array'
     or jsonb_array_length(v_up) > 200 or jsonb_array_length(v_rm) > 500 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  if v_plan is not null and (jsonb_typeof(v_plan) <> 'object' or length(v_plan::text) > 200000) then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  if v_act is not null and (jsonb_typeof(v_act) <> 'object' or length(v_act::text) > 20000) then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  select since into v_since from meran_link.links where id = v_id;

  -- All or nothing: every item is checked before anything is written.
  for v_item in select * from jsonb_array_elements(v_up) loop
    if length(coalesce(v_item->>'id', '')) not between 1 and 64
       or jsonb_typeof(v_item->'data') is distinct from 'object'
       or length((v_item->'data')::text) > 40000
       or coalesce(v_item->>'day', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(v_item->>'seq', '0') !~ '^[0-9]{1,18}$' then
      return jsonb_build_object('ok', false, 'error', 'bad_request');
    end if;
    begin
      v_day := (v_item->>'day')::date;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'bad_request');
    end;
  end loop;

  delete from meran_link.sessions s
    where s.link_id = v_id
      and s.session_id in (select jsonb_array_elements_text(v_rm));

  for v_item in select * from jsonb_array_elements(v_up) loop
    v_day := (v_item->>'day')::date;
    -- A day before the link's start is never kept, whatever the phone sends.
    if v_since is not null and v_day < v_since then
      delete from meran_link.sessions where link_id = v_id and session_id = v_item->>'id';
      continue;
    end if;
    insert into meran_link.sessions as s (link_id, session_id, day, seq, data)
      values (v_id, v_item->>'id', v_day, coalesce((v_item->>'seq')::bigint, 0), v_item->'data')
      on conflict (link_id, session_id) do update
        set day = excluded.day, seq = excluded.seq, data = excluded.data, updated_at = now();
  end loop;

  select count(*) into v_n from meran_link.sessions where link_id = v_id;
  if v_n > 5000 then
    raise exception 'meran_link: too many sessions' using errcode = 'P0001';
  end if;
  if v_plan is not null then
    insert into meran_link.plans (link_id, data) values (v_id, v_plan)
      on conflict (link_id) do update set data = excluded.data, updated_at = now();
  end if;
  if v_act is not null then
    insert into meran_link.active as a (link_id, data, finished)
      values (v_id, v_act, case when v_act->>'status' = 'finished' then v_act end)
      on conflict (link_id) do update
        set data = excluded.data, updated_at = now(),
            finished = coalesce(excluded.finished, a.finished);
  end if;
  update meran_link.links set last_sync_at = now() where id = v_id;
  -- «plan», «active»: said only when one was kept, so the phone knows not to send it again.
  return jsonb_build_object('ok', true, 'count', v_n)
    || case when v_plan is not null then jsonb_build_object('plan', true) else '{}'::jsonb end
    || case when v_act is not null then jsonb_build_object('active', true) else '{}'::jsonb end;
exception when sqlstate 'P0001' then
  return jsonb_build_object('ok', false, 'error', 'full');
end $$;

create or replace function public.ml_status(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p->>'link_id';
  l    meran_link.links%rowtype;
begin
  select * into l from meran_link.links where id = v_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  perform meran_link.touch(v_id);
  perform meran_link.sweep();
  return jsonb_build_object(
    'ok', true,
    'since', l.since,
    'created_at', l.created_at,
    'last_sync_at', l.last_sync_at,
    'last_read_at', l.last_read_at,
    'sessions', (select count(*) from meran_link.sessions where link_id = v_id),
    'pair_expires_at', (select max(expires_at) from meran_link.pairings where link_id = v_id and expires_at > now()),
    'assistants', coalesce((
      select jsonb_agg(jsonb_build_object('name', g.client_name, 'linked_at', g.linked_at, 'last_used_at', g.last_used_at)
                       order by g.linked_at)
      from meran_link.grants g
      where g.link_id = v_id
        and exists (select 1 from meran_link.tokens t
                    where t.link_id = g.link_id and t.client_id = g.client_id and t.expires_at > now())
    ), '[]'::jsonb)
  );
end $$;

-- Ends the link: its copy of the sessions and every grant on it go.
create or replace function public.ml_revoke(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'link_id';
begin
  if not exists (select 1 from meran_link.links where id = v_id) then
    return jsonb_build_object('ok', true, 'gone', true);
  end if;
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  delete from meran_link.links where id = v_id;      -- cascades to everything it owns
  return jsonb_build_object('ok', true);
end $$;

-- The requests waiting for him, and the last few that ended — for the
-- phone, which alone may settle one. `enabled`: some assistant on this
-- link may file requests (so the app knows whether to keep looking).
create or replace function public.ml_requests_pull(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'link_id';
begin
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  perform meran_link.touch(v_id);
  perform meran_link.lapse(v_id);
  update meran_link.requests set seen_at = now() where link_id = v_id and status = 'pending' and seen_at is null;
  return jsonb_build_object(
    'ok', true,
    'enabled', exists (select 1 from meran_link.tokens t
                       where t.link_id = v_id and t.expires_at > now() and meran_link.may_propose(t.scope)),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'data', r.data, 'created_at', r.created_at, 'expires_at', r.expires_at,
               'from', (select g.client_name from meran_link.grants g where g.link_id = r.link_id and g.client_id = r.client_id))
             order by r.created_at)
      from meran_link.requests r where r.link_id = v_id and r.status = 'pending'), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data, 'status', x.status, 'result', x.result,
                                          'created_at', x.created_at, 'resolved_at', x.resolved_at)
                       order by x.created_at desc)
      from (select * from meran_link.requests r where r.link_id = v_id and r.status <> 'pending'
            order by r.created_at desc limit 10) x), '[]'::jsonb)
  );
end $$;

-- He approved it and the app applied it ('applied'), he refused it
-- ('rejected'), or it could not be applied as asked ('failed', with a few
-- words why). Only a request still waiting can be settled, and only once.
create or replace function public.ml_request_settle(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id     text := p->>'link_id';
  v_status text := p->>'status';
  v_result jsonb := p->'result';
begin
  if not meran_link.owns(v_id, p->>'device_key') then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  perform meran_link.touch(v_id);
  if v_status is null or v_status not in ('applied', 'rejected', 'failed')
     or (v_result is not null and (jsonb_typeof(v_result) <> 'object' or length(v_result::text) > 2000)) then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  perform meran_link.lapse(v_id);
  update meran_link.requests set status = v_status, result = v_result, resolved_at = now()
    where id = p->>'id' and link_id = v_id and status = 'pending';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ── the assistant's side: OAuth 2.1, public clients, PKCE ────────

create or replace function public.ml_client_register(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id   text := p->>'client_id';
  v_uris jsonb := p->'redirect_uris';
begin
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]{16,64}$'
     or jsonb_typeof(v_uris) <> 'array' or jsonb_array_length(v_uris) not between 1 and 5
     or length(v_uris::text) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  if not meran_link.hit('register', 120, 3600) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  -- Registrations nobody linked with do not pile up.
  delete from meran_link.clients c
    where c.created_at < now() - interval '1 day'
      and not exists (select 1 from meran_link.grants g where g.client_id = c.id)
      and not exists (select 1 from meran_link.auth_codes a where a.client_id = c.id);
  insert into meran_link.clients (id, name, redirect_uris)
    values (v_id, left(coalesce(p->>'name', ''), 80), v_uris);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'exists');
end $$;

create or replace function public.ml_client_get(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c meran_link.clients%rowtype;
begin
  select * into c from meran_link.clients where id = p->>'client_id';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'unknown_client');
  end if;
  return jsonb_build_object('ok', true, 'name', c.name, 'redirect_uris', c.redirect_uris);
end $$;

-- Hamza typed the phone's pairing code on the consent page and allowed
-- it: an authorization code for that link, for that client.
create or replace function public.ml_authorize(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_link   text;
  v_client text := p->>'client_id';
  v_redir  text := p->>'redirect_uri';
  v_code   text := p->>'code';
  v_chal   text := p->>'challenge';
  v_ttl    integer := least(300, greatest(30, coalesce((p->>'ttl')::integer, 120)));
begin
  if length(coalesce(v_code, '')) < 32 or length(coalesce(v_chal, '')) < 43 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  -- Guessing pairing codes: after 20 misses in ten minutes, nobody pairs
  -- until the window passes.
  if meran_link.over('pairfail', 20, 600) then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  if not exists (
    select 1 from meran_link.clients c
    where c.id = v_client and c.redirect_uris ? v_redir
  ) then
    return jsonb_build_object('ok', false, 'error', 'bad_client');
  end if;
  select link_id into v_link from meran_link.pairings
    where code_hash = meran_link.h(p->>'pair_code') and expires_at > now();
  if v_link is null then
    perform meran_link.hit('pairfail', 20, 600);
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  delete from meran_link.pairings where link_id = v_link;          -- one use
  insert into meran_link.auth_codes (code_hash, link_id, client_id, redirect_uri, challenge, resource, scope, expires_at)
    values (meran_link.h(v_code), v_link, v_client, v_redir, v_chal, p->>'resource', p->>'scope',
            now() + make_interval(secs => v_ttl));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ml_token(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a        meran_link.auth_codes%rowtype;
  v_access text := p->>'access_token';
  v_refresh text := p->>'refresh_token';
  v_attl   integer := least(86400, greatest(60, coalesce((p->>'access_ttl')::integer, 3600)));
  v_rttl   integer := least(31536000, greatest(3600, coalesce((p->>'refresh_ttl')::integer, 7776000)));
begin
  if length(coalesce(v_access, '')) < 32 or length(coalesce(v_refresh, '')) < 32 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  delete from meran_link.auth_codes where code_hash = meran_link.h(p->>'code') returning * into a;   -- one use
  if not found
     or a.expires_at <= now()
     or a.client_id is distinct from p->>'client_id'
     or a.redirect_uri is distinct from p->>'redirect_uri'
     or a.challenge is distinct from meran_link.s256(p->>'verifier') then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant');
  end if;
  insert into meran_link.tokens (hash, link_id, client_id, kind, resource, scope, expires_at) values
    (meran_link.h(v_access),  a.link_id, a.client_id, 'access',  a.resource, a.scope, now() + make_interval(secs => v_attl)),
    (meran_link.h(v_refresh), a.link_id, a.client_id, 'refresh', a.resource, a.scope, now() + make_interval(secs => v_rttl));
  insert into meran_link.grants as g (link_id, client_id, client_name)
    values (a.link_id, a.client_id, (select name from meran_link.clients where id = a.client_id))
    on conflict (link_id, client_id) do update set linked_at = now();
  return jsonb_build_object('ok', true, 'scope', a.scope, 'expires_in', v_attl);
end $$;

create or replace function public.ml_refresh(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t        meran_link.tokens%rowtype;
  v_access text := p->>'access_token';
  v_refresh text := p->>'new_refresh_token';
  v_attl   integer := least(86400, greatest(60, coalesce((p->>'access_ttl')::integer, 3600)));
  v_rttl   integer := least(31536000, greatest(3600, coalesce((p->>'refresh_ttl')::integer, 7776000)));
begin
  if length(coalesce(v_access, '')) < 32 or length(coalesce(v_refresh, '')) < 32 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  delete from meran_link.tokens
    where hash = meran_link.h(p->>'refresh_token') and kind = 'refresh'
      and client_id = p->>'client_id' and expires_at > now()
    returning * into t;                                              -- rotates: one use
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant');
  end if;
  if meran_link.stale(t.link_id) then
    delete from meran_link.links where id = t.link_id;
    return jsonb_build_object('ok', false, 'error', 'invalid_grant');
  end if;
  insert into meran_link.tokens (hash, link_id, client_id, kind, resource, scope, expires_at) values
    (meran_link.h(v_access),  t.link_id, t.client_id, 'access',  t.resource, t.scope, now() + make_interval(secs => v_attl)),
    (meran_link.h(v_refresh), t.link_id, t.client_id, 'refresh', t.resource, t.scope, now() + make_interval(secs => v_rttl));
  return jsonb_build_object('ok', true, 'scope', t.scope, 'expires_in', v_attl);
end $$;

-- The only thing an access token can do: read its own link's copy.
--   mode 'check'   nothing read, just «is this token good»
--   mode 'latest'  the newest saved session
--   mode 'since'   sessions on or after p.since, oldest first
--   mode 'plan'    the plan as the phone last sent it, when it did, and
--                  the recent days that have a saved session (to say
--                  whether a planned workout was done); and the session
--                  it last reported as started or ended, and when — with
--                  the last one it reported as saved and ended; and the
--                  last few requests this assistant filed, with how each ended
create or replace function public.ml_read(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t       meran_link.tokens%rowtype;
  v_mode  text := coalesce(p->>'mode', 'check');
  v_limit integer := least(200, greatest(1, coalesce((p->>'limit')::integer, 50)));
  v_since date;
  v_rows  jsonb;
  v_more  boolean := false;
begin
  select * into t from meran_link.tokens
    where hash = meran_link.h(p->>'access_token') and kind = 'access' and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  if meran_link.stale(t.link_id) then
    delete from meran_link.links where id = t.link_id;             -- and everything it owns
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  update meran_link.grants set last_used_at = now() where link_id = t.link_id and client_id = t.client_id;
  if v_mode = 'check' then
    return jsonb_build_object('ok', true, 'scope', t.scope, 'resource', t.resource);
  end if;

  if v_mode = 'latest' then
    select coalesce(jsonb_agg(x.data), '[]'::jsonb) into v_rows from (
      select s.data from meran_link.sessions s
      where s.link_id = t.link_id order by s.day desc, s.seq desc limit 1
    ) x;
  elsif v_mode = 'since' then
    begin
      v_since := (p->>'since')::date;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'bad_request');
    end;
    if v_since is null then
      return jsonb_build_object('ok', false, 'error', 'bad_request');
    end if;
    select coalesce(jsonb_agg(x.data order by x.day, x.seq), '[]'::jsonb), count(*) > v_limit
      into v_rows, v_more
    from (
      select s.data, s.day, s.seq from meran_link.sessions s
      where s.link_id = t.link_id and s.day >= v_since
      order by s.day, s.seq limit v_limit + 1
    ) x;
    if v_more then
      v_rows := (select jsonb_agg(e order by o) from jsonb_array_elements(v_rows) with ordinality as r(e, o) where o <= v_limit);
    end if;
  elsif v_mode = 'plan' then
    update meran_link.links set last_read_at = now() where id = t.link_id;
    return jsonb_build_object(
      'ok', true, 'scope', t.scope,
      'plan', (select pl.data from meran_link.plans pl where pl.link_id = t.link_id),
      'plan_updated_at', (select pl.updated_at from meran_link.plans pl where pl.link_id = t.link_id),
      'active', (select a.data from meran_link.active a where a.link_id = t.link_id),
      'active_updated_at', (select a.updated_at from meran_link.active a where a.link_id = t.link_id),
      'finished', (select a.finished from meran_link.active a where a.link_id = t.link_id),
      'requests', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data, 'status', x.status, 'result', x.result,
                                            'created_at', x.created_at, 'expires_at', x.expires_at, 'resolved_at', x.resolved_at)
                         order by x.created_at desc)
        from (select * from meran_link.requests r where r.link_id = t.link_id and r.client_id = t.client_id
              order by r.created_at desc limit 5) x), '[]'::jsonb),
      'trained', coalesce((
        select jsonb_agg(x.day order by x.day) from (
          select distinct s.day from meran_link.sessions s
          where s.link_id = t.link_id and s.day >= current_date - 45
        ) x), '[]'::jsonb)
    );
  else
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;

  update meran_link.links set last_read_at = now() where id = t.link_id;
  return jsonb_build_object('ok', true, 'scope', t.scope, 'workouts', v_rows, 'more', v_more);
end $$;

-- An assistant files a request. Its token must carry «changes.propose».
-- Nothing of his changes: the row waits for the phone.
create or replace function public.ml_request_new(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t      meran_link.tokens%rowtype;
  v_id   text := p->>'id';
  v_data jsonb := p->'data';
  v_ttl  integer := least(604800, greatest(600, coalesce((p->>'ttl')::integer, 86400)));
  v_exp  timestamptz;
begin
  select * into t from meran_link.tokens
    where hash = meran_link.h(p->>'access_token') and kind = 'access' and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  if meran_link.stale(t.link_id) then
    delete from meran_link.links where id = t.link_id;
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  update meran_link.grants set last_used_at = now() where link_id = t.link_id and client_id = t.client_id;
  if not meran_link.may_propose(t.scope) then
    return jsonb_build_object('ok', false, 'error', 'insufficient_scope');
  end if;
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]{8,40}$'
     or jsonb_typeof(v_data) is distinct from 'object' or length(v_data::text) > 30000 then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  perform meran_link.lapse(t.link_id);
  -- He is asked about a few things at a time, not buried.
  if (select count(*) from meran_link.requests where link_id = t.link_id and status = 'pending') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'full');
  end if;
  if not meran_link.hit('propose', 120, 3600) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  v_exp := now() + make_interval(secs => v_ttl);
  insert into meran_link.requests (id, link_id, client_id, data, expires_at)
    values (v_id, t.link_id, t.client_id, v_data, v_exp);
  -- Old answers do not pile up: the last sixty a link are kept.
  delete from meran_link.requests r
    where r.link_id = t.link_id and r.status <> 'pending'
      and r.id not in (select q.id from meran_link.requests q where q.link_id = t.link_id order by q.created_at desc limit 60);
  return jsonb_build_object('ok', true, 'id', v_id, 'expires_at', v_exp);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'bad_request');
end $$;

-- The requests this assistant filed on its link, newest first, and how each ended.
create or replace function public.ml_request_list(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t       meran_link.tokens%rowtype;
  v_limit integer := least(30, greatest(1, coalesce((p->>'limit')::integer, 10)));
begin
  select * into t from meran_link.tokens
    where hash = meran_link.h(p->>'access_token') and kind = 'access' and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  if meran_link.stale(t.link_id) then
    delete from meran_link.links where id = t.link_id;
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  update meran_link.grants set last_used_at = now() where link_id = t.link_id and client_id = t.client_id;
  perform meran_link.lapse(t.link_id);
  return jsonb_build_object(
    'ok', true, 'scope', t.scope,
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data, 'status', x.status, 'result', x.result,
                                          'created_at', x.created_at, 'expires_at', x.expires_at, 'resolved_at', x.resolved_at)
                       order by x.created_at desc)
      from (select * from meran_link.requests r where r.link_id = t.link_id and r.client_id = t.client_id
            order by r.created_at desc limit v_limit) x), '[]'::jsonb)
  );
end $$;

-- An assistant takes back a request of its own that is still waiting.
create or replace function public.ml_request_withdraw(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t meran_link.tokens%rowtype;
begin
  select * into t from meran_link.tokens
    where hash = meran_link.h(p->>'access_token') and kind = 'access' and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;
  if not meran_link.may_propose(t.scope) then
    return jsonb_build_object('ok', false, 'error', 'insufficient_scope');
  end if;
  perform meran_link.lapse(t.link_id);
  update meran_link.requests set status = 'withdrawn', resolved_at = now()
    where id = p->>'id' and link_id = t.link_id and client_id = t.client_id and status = 'pending';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ml_keepalive(p jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('ok', true)
$$;

-- ── who may call what ────────────────────────────────────────────
-- The API's anonymous role may run the functions above and nothing
-- else; the tables are reachable only through them.
revoke all on schema meran_link from public;
do $$
declare f text;
begin
  foreach f in array array[
    'ml_link_start', 'ml_pair_code', 'ml_sync', 'ml_status', 'ml_revoke',
    'ml_client_register', 'ml_client_get', 'ml_authorize', 'ml_token', 'ml_refresh',
    'ml_read', 'ml_keepalive',
    'ml_requests_pull', 'ml_request_settle', 'ml_request_new', 'ml_request_list', 'ml_request_withdraw'
  ] loop
    execute format('revoke all on function public.%I(jsonb) from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('grant execute on function public.%I(jsonb) to anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%I(jsonb) to service_role', f);
    end if;
    -- Supabase hands every new function to signed-in users too. Nobody
    -- signs in here, so that role gets nothing.
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on function public.%I(jsonb) from authenticated', f);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on schema meran_link from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on schema meran_link from authenticated;
  end if;
end $$;
