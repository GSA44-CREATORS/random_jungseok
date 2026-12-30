-- 회원가입 신청: 관리자가 수락하면 gc_user로 옮겨짐
create table gc_join (id uuid primary key default gen_random_uuid(), name text not null unique check (name ~ '^[0-9a-z가-힣_.-]{2,20}$'), pw_hash text not null, src text, at timestamptz not null default now());
create table gc_join_try (at timestamptz not null default now(), src text);
-- 관리자가 한 사람의 기록을 읽기만 하는 1시간짜리 토큰
create table gc_view (token_hash text primary key, uid uuid not null references gc_user on delete cascade, expires_at timestamptz not null);
alter table gc_join enable row level security; alter table gc_join_try enable row level security; alter table gc_view enable row level security;
revoke all on gc_join, gc_join_try, gc_view from anon, authenticated;

create function gc_join_ask(p_name text, p_pw text) returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare n text := lower(trim(coalesce(p_name, ''))); ip text; s text;
begin
  if n !~ '^[0-9a-z가-힣_.-]{2,20}$' then return 'name'; end if;
  if length(coalesce(p_pw, '')) < 4 or octet_length(p_pw) > 72 then return 'pw'; end if;
  ip := trim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1));
  s := encode(digest('gc' || ip, 'sha256'), 'hex');
  delete from gc_join_try where at < now() - interval '1 day';
  if (select count(*) from gc_join_try where src = s and at > now() - interval '1 hour') >= 8 or (select count(*) from gc_join_try) >= 300 or (select count(*) from gc_join) >= 60 then return 'full'; end if;
  insert into gc_join_try (src) values (s);
  if exists (select 1 from gc_user where name = n) then return 'dup'; end if;
  insert into gc_join (name, pw_hash, src) values (n, crypt(p_pw, gen_salt('bf', 9)), s) on conflict (name) do nothing;
  return case when found then 'ok' else 'dup' end;
end $$;

create function gc_joins(p_admin text) returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce((select json_agg(json_build_object('id', id, 'name', name, 'at', at) order by at) from gc_join), '[]'::json) where gc_is_admin(p_admin) $$;

create function gc_join_set(p_admin text, p_id uuid, p_ok boolean) returns text language plpgsql security definer set search_path to 'public' as $$
declare j gc_join;
begin
  if not gc_is_admin(p_admin) then return null; end if;
  delete from gc_join where id = p_id returning * into j;
  if j.id is null then return 'gone'; end if;
  if p_ok then
    insert into gc_user (name, pw_hash) values (j.name, j.pw_hash) on conflict (name) do nothing;
    if not found then return 'dup'; end if;
  end if;
  return 'ok';
end $$;

create or replace function gc_login(p_name text, p_pw text) returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare n text := left(lower(trim(coalesce(p_name, ''))), 20); u uuid; t text;
begin
  if (select count(*) from gc_fails where name = n and at > now() - interval '10 minutes') >= 10 then raise exception 'locked'; end if;
  select id into u from gc_user where name = n and active and pw_hash = crypt(coalesce(p_pw, ''), pw_hash);
  if u is null then
    if exists (select 1 from gc_join where name = n and pw_hash = crypt(coalesce(p_pw, ''), pw_hash)) then raise exception 'wait'; end if;
    insert into gc_fails (name) values (n); return null;
  end if;
  t := encode(gen_random_bytes(32), 'hex');
  insert into gc_sess (token_hash, uid) values (encode(digest(t, 'sha256'), 'hex'), u);
  return t;
end $$;

create function gc_view_open(p_admin text, p_uid uuid) returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare t text;
begin
  if not gc_is_admin(p_admin) or not exists (select 1 from gc_user where id = p_uid) then return null; end if;
  delete from gc_view where expires_at < now();
  t := 'v' || encode(gen_random_bytes(32), 'hex');
  insert into gc_view values (encode(digest(t, 'sha256'), 'hex'), p_uid, now() + interval '1 hour');
  return t;
end $$;

-- 읽기 토큰은 여기서만 통함. gc_save, gc_mark, gc_ping은 gc_uid만 보므로 거절됨
-- only_names 가 있는 앱은 그 아이디만 열 수 있음 (bio)
alter table gc_app add column if not exists only_names text[];
create or replace function gc_open(p_token text, p_app text) returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare u uuid := gc_uid(p_token); n text;
begin
  if u is null then
    select uid into u from gc_view where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and expires_at > now();
    if u is null then return null; end if;
  else
    update gc_user set last_at = now() where id = u;
  end if;
  select name into n from gc_user where id = u;
  if exists (select 1 from gc_app where app = p_app and only_names is not null and not (n = any(only_names))) then return json_build_object('no', true); end if;
  return (select json_build_object('k', a.k, 'name', n, 'data', d.data, 'rev', coalesce(d.rev, 0),
            'bio', exists (select 1 from gc_app where app = 'bio' and n = any(only_names)))
          from gc_app a left join gc_data d on d.app = a.app and d.uid = u where a.app = p_app);
end $$;

-- 한 사람: 사이트별 기록과 날짜별 푼 시간. 문제 이름을 보려고 파일 열쇠도 함께
create function gc_person(p_admin text, p_uid uuid) returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('name', u.name, 'active', u.active, 'last', u.last_at, 'since', u.created_at,
    'apps', (select json_object_agg(a.app, json_build_object('data', d.data, 'at', d.updated_at)) from gc_app a left join gc_data d on d.app = a.app and d.uid = u.id),
    'act', (select coalesce(json_agg(json_build_object('d', x.d, 'app', x.app, 'min', x.m)), '[]'::json) from (select to_char(h at time zone 'Asia/Seoul', 'YYYY-MM-DD') d, app, round(sum(beats) / 3.0, 1) m from gc_act where uid = u.id group by 1, 2) x))
  from gc_user u where u.id = p_uid and gc_is_admin(p_admin) $$;

create function gc_keys(p_admin text) returns json language sql stable security definer set search_path to 'public' as $$
  select json_object_agg(app, k) from gc_app where gc_is_admin(p_admin) $$;

-- 전체: 30일치. 'math'는 계정이 생기기 전 기기별 기록(me_*)도 합침
create function gc_over(p_admin text) returns json language sql stable security definer set search_path to 'public' as $$
  with act as (select h, app, uid as who, beats from gc_act union all select h, 'math', dev, beats from me_act),
  ans as (select day, app, pid, ok, no from gc_ans union all select day, 'math', pid, ok, no from me_ans),
  t as (select (now() at time zone 'Asia/Seoul')::date d)
  select json_build_object('today', (select d from t),
    'on', (select coalesce(json_agg(json_build_object('app', app, 'name', name)), '[]'::json) from gc_on join gc_user on id = uid where solving_at > now() - interval '50 seconds'),
    'users', (select count(*) from gc_user where active), 'wait', (select count(*) from gc_join),
    'ans', (select coalesce(json_agg(x), '[]'::json) from (select day d, app, sum(ok) ok, sum(no) no from ans, t where day > t.d - 30 group by 1, 2) x),
    'act', (select coalesce(json_agg(x), '[]'::json) from (select (h at time zone 'Asia/Seoul')::date d, app, count(distinct who) n, round(sum(beats) / 3.0, 1) min from act, t where (h at time zone 'Asia/Seoul')::date > t.d - 30 group by 1, 2) x),
    'who', (select coalesce(json_agg(x), '[]'::json) from (select (h at time zone 'Asia/Seoul')::date d, count(distinct who) n from act, t where (h at time zone 'Asia/Seoul')::date > t.d - 30 group by 1) x),
    'heat', (select coalesce(json_agg(x), '[]'::json) from (select extract(isodow from h at time zone 'Asia/Seoul')::int w, extract(hour from h at time zone 'Asia/Seoul')::int h, app, round(sum(beats) / 3.0, 1) min from act, t where (h at time zone 'Asia/Seoul')::date > t.d - 30 group by 1, 2, 3) x),
    'probs', (select coalesce(json_agg(x), '[]'::json) from (select app, pid p, sum(ok) ok, sum(no) no from ans group by 1, 2) x),
    'people', (select coalesce(json_agg(x), '[]'::json) from (select u.id, u.name, d.app,
        (select count(*) from jsonb_array_elements(case when jsonb_typeof(d.data->'log') = 'array' then d.data->'log' else '[]' end) e where case when jsonb_typeof(e->'t') = 'number' then (e->>'t')::numeric > extract(epoch from now() - interval '30 days') * 1000 end) n,
        (select count(*) from jsonb_array_elements(case when jsonb_typeof(d.data->'log') = 'array' then d.data->'log' else '[]' end) e where e->>'ok' = '1' and case when jsonb_typeof(e->'t') = 'number' then (e->>'t')::numeric > extract(epoch from now() - interval '30 days') * 1000 end) ok,
        coalesce((select round(sum(beats) / 3.0, 1) from gc_act a, t where a.uid = u.id and a.app = d.app and (h at time zone 'Asia/Seoul')::date > t.d - 30), 0) min
      from gc_user u join gc_data d on d.uid = u.id) x))
  where gc_is_admin(p_admin) $$;

do $$ declare f text; begin
  foreach f in array array['gc_join_ask(text,text)','gc_joins(text)','gc_join_set(text,uuid,boolean)','gc_view_open(text,uuid)','gc_person(text,uuid)','gc_keys(text)','gc_over(text)'] loop
    execute 'revoke all on function ' || f || ' from public'; execute 'grant execute on function ' || f || ' to anon, authenticated';
  end loop; end $$;

-- 관리자: only_names 가 있는 앱의 허용 계정 보기와 바꾸기
create or replace function gc_allow(p_admin text, p_app text, p_uid uuid default null, p_on boolean default null) returns json language plpgsql security definer set search_path to 'public' as $$
declare n text;
begin
  if gc_is_admin(p_admin) is not true then return null; end if;
  if p_uid is not null and p_on is not null then
    select name into n from gc_user where id = p_uid;
    if n is not null then
      update gc_app set only_names = array_remove(only_names, n) || case when p_on then array[n] else '{}'::text[] end where app = p_app and only_names is not null;
    end if;
  end if;
  return (select coalesce(json_agg(u.id), '[]'::json) from gc_user u join gc_app a on a.app = p_app where u.name = any(a.only_names));
end $$;
