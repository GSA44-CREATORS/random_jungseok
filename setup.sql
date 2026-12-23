-- 수학 시험 연습 DB 설정 (PyNest Supabase 프로젝트에 별도 테이블로 만듦. 적용 완료)
create table if not exists public.me_rec (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pid text not null check (char_length(pid) between 1 and 20),
  ok boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, pid)
);
alter table public.me_rec enable row level security;
revoke all on public.me_rec from anon, authenticated;
grant select, insert, update, delete on public.me_rec to authenticated;
drop policy if exists me_rec_own on public.me_rec;
create policy me_rec_own on public.me_rec for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 문제·해설 파일을 여는 열쇠. 관리자만 읽음. 값은 이 파일에 적지 않음
create table if not exists public.me_key (id int primary key default 1 check (id = 1), k text not null);
alter table public.me_key enable row level security;
revoke all on public.me_key from anon, authenticated;
grant select on public.me_key to authenticated;
drop policy if exists me_key_admin on public.me_key;
create policy me_key_admin on public.me_key for select to authenticated using ((select public.is_admin()));
insert into public.me_key (id, k) values (1, encode(extensions.gen_random_bytes(32), 'base64')) on conflict (id) do nothing;
