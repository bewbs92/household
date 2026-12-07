create table public.user_notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reminder_time time not null default '09:00',
  timezone text not null default 'Asia/Kolkata'
    check (char_length(timezone) between 1 and 100),
  updated_at timestamptz not null default now()
);

alter table public.user_notification_preferences enable row level security;
revoke all on table public.user_notification_preferences from anon, authenticated;
grant select, insert, update on table public.user_notification_preferences to authenticated;

create policy "Users can read their own notification preferences"
  on public.user_notification_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own notification preferences"
  on public.user_notification_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own notification preferences"
  on public.user_notification_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into public.user_notification_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;

create table public.push_reminder_runs (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

alter table public.push_reminder_runs enable row level security;
revoke all on table public.push_reminder_runs from anon, authenticated;
