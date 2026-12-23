-- 수학 시험 연습 DB 설정 (PyNest Supabase 프로젝트에 별도 테이블로 만듦. 적용 완료)
-- 비밀번호와 열쇠 값은 이 파일에 적지 않음
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.me_key (id int primary key default 1 check (id = 1), k text not null);
create table if not exists public.me_login (id int primary key default 1 check (id = 1), uid text not null, pw_hash text not null);
create table if not exists public.me_fails (at timestamptz not null default now());
alter table public.me_key enable row level security;
alter table public.me_login enable row level security;
alter table public.me_fails enable row level security;
revoke all on public.me_key, public.me_login, public.me_fails from anon, authenticated;

-- 맞으면 열쇠, 틀리면 null. 최근 10분 동안 30번 넘게 틀리면 잠금
create or replace function public.me_open(p_id text, p_pw text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a me_login;
begin
  delete from me_fails where at < now() - interval '1 day';
  if (select count(*) from me_fails where at > now() - interval '10 minutes') >= 30 then raise exception 'locked'; end if;
  select * into a from me_login where id = 1;
  if a.uid = lower(trim(coalesce(p_id, ''))) and a.pw_hash = crypt(coalesce(p_pw, ''), a.pw_hash) then
    return (select k from me_key where id = 1);
  end if;
  insert into me_fails default values;
  return null;
end $$;
revoke all on function public.me_open(text, text) from public;
grant execute on function public.me_open(text, text) to anon, authenticated;

insert into public.me_key (id, k) values (1, encode(extensions.gen_random_bytes(32), 'base64')) on conflict (id) do nothing;
-- 아이디·비밀번호 바꾸기 (SQL Editor에서 직접)
-- insert into public.me_login values (1, '아이디', extensions.crypt('비밀번호', extensions.gen_salt('bf', 10)))
--   on conflict (id) do update set uid = excluded.uid, pw_hash = excluded.pw_hash;
