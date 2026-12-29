create table if not exists sa_questions (
  slug text primary key,
  category text not null,
  last_try timestamptz
);
create table if not exists sa_weeks (
  slug text not null,
  week date not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  primary key (slug, week)
);
-- 서버 함수만 읽고 쓴다
alter table sa_questions enable row level security;
alter table sa_weeks enable row level security;
revoke all on sa_questions, sa_weeks from anon, authenticated;
