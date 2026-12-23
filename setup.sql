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
