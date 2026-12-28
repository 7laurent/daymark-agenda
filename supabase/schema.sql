-- Daymark tasks schema for Supabase.
-- Run this in the Supabase SQL Editor. All rows are scoped to the signed-in user.
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category text not null default 'Travail',
  priority text not null default 'normal' check (priority in ('high', 'normal', 'low')),
  description text,
  started boolean not null default false,
  start_confirmation_response text check (start_confirmation_response is null or start_confirmation_response in ('started', 'not_started')),
  start_confirmed_at timestamptz,
  scheduled_date date,
  start_at timestamptz,
  end_at timestamptz,
  start_notification_sent_at timestamptz,
  due_at timestamptz,
  reminder_minutes smallint check (reminder_minutes is null or reminder_minutes between 0 and 1440),
  reminder_sent_at timestamptz,
  validation_at timestamptz,
  validation_sent_at timestamptz,
  validation_response text check (validation_response is null or validation_response in ('completed', 'not_completed')),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tasks add column if not exists start_at timestamptz;
alter table public.tasks add column if not exists end_at timestamptz;
alter table public.tasks add column if not exists start_notification_sent_at timestamptz;
alter table public.tasks add column if not exists scheduled_date date;
alter table public.tasks add column if not exists description text;
alter table public.tasks add column if not exists started boolean not null default false;
alter table public.tasks add column if not exists start_confirmation_response text;
alter table public.tasks add column if not exists start_confirmed_at timestamptz;
alter table public.tasks add column if not exists validation_at timestamptz;
alter table public.tasks add column if not exists validation_sent_at timestamptz;
alter table public.tasks add column if not exists validation_response text;

create index if not exists tasks_user_priority_due_idx
  on public.tasks (user_id, priority, due_at);

alter table public.tasks enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='tasks' and policyname='tasks_select_own') then
    create policy tasks_select_own on public.tasks for select to authenticated using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='tasks' and policyname='tasks_insert_own') then
    create policy tasks_insert_own on public.tasks for insert to authenticated with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='tasks' and policyname='tasks_update_own') then
    create policy tasks_update_own on public.tasks for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='tasks' and policyname='tasks_delete_own') then
    create policy tasks_delete_own on public.tasks for delete to authenticated using (auth.uid() = user_id);
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='tasks') then
    execute 'alter publication supabase_realtime add table public.tasks';
  end if;
end $$;
