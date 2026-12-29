-- Apply after schema.sql. Server-only notification queue.
alter table public.tasks add column if not exists time_zone text not null default 'UTC';
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.push_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  anchor timestamptz not null,
  slot integer not null default 0,
  created_at timestamptz not null default now(),
  lease_until timestamptz,
  delivered_at timestamptz,
  unique(task_id, kind, anchor, slot)
);
alter table public.push_events enable row level security;
revoke all on public.push_events from anon, authenticated;

-- Only the server may enqueue or claim notifications.
create or replace function public.claim_daymark_push()
returns setof public.push_events
language plpgsql security definer set search_path = public as $$
begin
  insert into push_events(task_id,user_id,kind,anchor)
    select id,user_id,'start',start_at from tasks
    where not completed and not started and start_at <= now()
      and start_at > now() - interval '24 hours'
      and exists(select 1 from push_subscriptions s where s.user_id=tasks.user_id)
    on conflict do nothing;
  insert into push_events(task_id,user_id,kind,anchor,slot)
    select t.id,t.user_id,'retry',t.start_at,e.slot+1
    from tasks t join lateral (
      select slot, delivered_at from push_events
      where task_id=t.id and anchor=t.start_at and kind in ('start','retry')
      order by slot desc limit 1
    ) e on true
    where not t.completed and not t.started and e.delivered_at is not null
      and now() >= e.delivered_at + interval '8 minutes'
      and now() < t.start_at + interval '24 hours'
    on conflict do nothing;
  insert into push_events(task_id,user_id,kind,anchor)
    select id,user_id,'reminder',start_at from tasks
    where not completed and not started and reminder_minutes > 0
      and start_at - make_interval(mins => reminder_minutes) <= now()
      and start_at > now()
    on conflict do nothing;
  insert into push_events(task_id,user_id,kind,anchor)
    select id,user_id,'end',validation_at from tasks
    where not completed and validation_response is null and validation_at <= now()
      and validation_at > now() - interval '24 hours'
      and exists(select 1 from push_subscriptions s where s.user_id=tasks.user_id)
    on conflict do nothing;
  return query
    with picked as (
      select id from push_events where delivered_at is null
        and (lease_until is null or lease_until < now())
        order by created_at limit 100 for update skip locked
    )
    update push_events e set lease_until=now()+interval '2 minutes'
      from picked where e.id=picked.id returning e.*;
end; $$;
revoke all on function public.claim_daymark_push() from public, anon, authenticated;
grant execute on function public.claim_daymark_push() to service_role;

-- Keep a task's duration and the gaps to later tasks when a late start is confirmed.
-- Run on the server so every device sees the same schedule.
create or replace function public.shift_daymark_schedule()
returns trigger language plpgsql security definer set search_path = public as $$
declare delay interval;
begin
  if new.started and not old.started and old.start_at is not null
     and new.start_confirmed_at > old.start_at then
    delay := new.start_confirmed_at - old.start_at;
    update tasks set start_at=start_at+delay, end_at=end_at+delay,
      due_at=due_at+delay, validation_at=validation_at+delay,
      scheduled_date=((start_at+delay) at time zone coalesce(
        (select name from pg_timezone_names where name=tasks.time_zone limit 1),'UTC'))::date,
      start_notification_sent_at=null, reminder_sent_at=null,
      validation_sent_at=null, updated_at=now()
    where id=new.id;
    update tasks set start_at=start_at+delay, end_at=end_at+delay,
      due_at=due_at+delay, validation_at=validation_at+delay,
      scheduled_date=((start_at+delay) at time zone coalesce(
        (select name from pg_timezone_names where name=tasks.time_zone limit 1),'UTC'))::date,
      start_notification_sent_at=null, reminder_sent_at=null,
      validation_sent_at=null, updated_at=now()
    where user_id=new.user_id and id<>new.id and not completed and not started
      and start_at >= old.start_at;
  end if;
  return null;
end; $$;
drop trigger if exists daymark_shift on public.tasks;
create trigger daymark_shift after update of started on public.tasks
  for each row execute function public.shift_daymark_schedule();
