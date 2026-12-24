-- 수학 시험 연습 DB 설정 (PyNest Supabase 프로젝트에 별도 테이블로 만듦. 적용 완료)
-- 입장코드와 열쇠 값은 이 파일에 적지 않음
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.me_key (id int primary key default 1 check (id = 1), k text not null);
create table if not exists public.me_login (id int primary key default 1 check (id = 1), uid text not null, pw_hash text not null);
alter table public.me_key enable row level security;
alter table public.me_login enable row level security;
revoke all on public.me_key, public.me_login from anon, authenticated;

-- 입장코드가 맞으면 열쇠, 틀리면 null. 대소문자와 앞뒤 빈칸은 무시
create or replace function public.me_open(p_code text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select m.k from me_key m, me_login a
  where m.id = 1 and a.id = 1 and a.pw_hash = crypt(lower(trim(coalesce(p_code, ''))), a.pw_hash)
$$;
revoke all on function public.me_open(text) from public;
grant execute on function public.me_open(text) to anon, authenticated;

insert into public.me_key (id, k) values (1, encode(extensions.gen_random_bytes(32), 'base64')) on conflict (id) do nothing;
-- 입장코드 바꾸기 (SQL Editor에서 직접, 코드는 소문자로)
-- insert into public.me_login values (1, 'code', extensions.crypt('입장코드', extensions.gen_salt('bf', 8)))
--   on conflict (id) do update set pw_hash = excluded.pw_hash;

-- 접속 통계와 관리자 페이지(/admin)
-- 기기마다 임의 번호 하나만 저장. 이름, 기기 종류, IP는 저장하지 않음
create table if not exists public.me_dev (id uuid primary key, first_at timestamptz not null default now(), last_at timestamptz not null default now(), solving_at timestamptz);
create table if not exists public.me_admin (id int primary key default 1 check (id = 1), pw_hash text not null);
create table if not exists public.me_sess (token_hash text primary key, expires_at timestamptz not null);
create table if not exists public.me_fails (at timestamptz not null default now());
alter table public.me_dev enable row level security;
alter table public.me_admin enable row level security;
alter table public.me_sess enable row level security;
alter table public.me_fails enable row level security;
revoke all on public.me_dev, public.me_admin, public.me_sess, public.me_fails from anon, authenticated;

-- 입장한 기기만(열쇠를 가진 쪽만) 신호를 보낼 수 있음
create or replace function public.me_ping(p_dev uuid, p_key text, p_solving boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_dev is null or not exists (select 1 from me_key where id = 1 and k = p_key) then return; end if;
  update me_dev set last_at = now(), solving_at = case when p_solving then now() end where id = p_dev;
  if not found and (select count(*) from me_dev) < 3000 then
    insert into me_dev (id, solving_at) values (p_dev, case when p_solving then now() end) on conflict (id) do nothing;
  end if;
end $$;

-- 비밀번호가 맞으면 6시간짜리 토큰, 틀리면 null. 10분에 10번 넘게 틀리면 잠금
create or replace function public.me_admin_login(p_pw text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if (select count(*) from me_fails where at > now() - interval '10 minutes') >= 10 then raise exception 'locked'; end if;
  if exists (select 1 from me_admin where id = 1 and pw_hash = crypt(coalesce(p_pw, ''), pw_hash)) then
    t := encode(gen_random_bytes(32), 'hex');
    insert into me_sess values (encode(digest(t, 'sha256'), 'hex'), now() + interval '6 hours');
    return t;
  end if;
  insert into me_fails default values;
  return null;
end $$;

-- 토큰이 살아 있으면 통계, 아니면 null
create or replace function public.me_stats(p_token text) returns json
language sql stable security definer set search_path = public, extensions as $$
  select json_build_object('total', (select count(*) from me_dev), 'solving', (select count(*) from me_dev where solving_at > now() - interval '50 seconds'))
  where exists (select 1 from me_sess where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and expires_at > now())
$$;
revoke all on function public.me_ping(uuid, text, boolean), public.me_admin_login(text), public.me_stats(text) from public;
grant execute on function public.me_ping(uuid, text, boolean), public.me_admin_login(text), public.me_stats(text) to anon, authenticated;

-- 관리자 그래프용 집계
-- me_act: 시간마다 기기 번호와 푼 시간(신호 1번 = 20초). me_ans: 날짜와 문제마다 맞음/틀림 횟수만(누가 풀었는지는 저장하지 않음)
create table if not exists public.me_act (h timestamptz not null, dev uuid not null, beats int not null default 0, primary key (h, dev));
create table if not exists public.me_ans (day date not null, pid text not null, ok int not null default 0, no int not null default 0, primary key (day, pid));
alter table public.me_act enable row level security;
alter table public.me_ans enable row level security;
revoke all on public.me_act, public.me_ans from anon, authenticated;
-- 함수 me_ping, me_mark, me_stats의 최신 내용은 Supabase 마이그레이션 math_exam_admin_charts에 있음
