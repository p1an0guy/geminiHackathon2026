create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  problem_id text not null,
  language text not null,
  interviewer_style text not null,
  final_code text not null,
  transcript jsonb not null default '[]',
  execution_results jsonb not null default '[]',
  feedback jsonb not null,
  duration_seconds integer not null,
  created_at timestamptz not null default now()
);

alter table sessions enable row level security;

create policy "users can insert own sessions"
  on sessions for insert
  with check (auth.uid() = user_id);

create policy "users can read own sessions"
  on sessions for select
  using (auth.uid() = user_id);
