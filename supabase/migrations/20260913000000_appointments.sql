-- Nakrahh · appointments
-- One shared salon schedule. Every authenticated user sees and edits the same rows.

create extension if not exists btree_gist;

-- Minutes since midnight for a time of day. Immutable so constraints and indexes may use it.
create or replace function public.minute_of_day(t time)
returns integer
language sql
immutable
strict
parallel safe
as $$
  select (extract(hour from t) * 60 + extract(minute from t))::integer;
$$;

create table public.appointments (
  id               uuid        primary key default gen_random_uuid(),
  client_name      text        not null,
  date             date        not null,
  start_time       time        not null,
  duration_minutes smallint    not null,
  service_name     text,
  created_at       timestamptz not null default now(),

  constraint appointments_client_name_check
    check (length(btrim(client_name)) between 1 and 80),

  constraint appointments_service_name_check
    check (service_name is null or length(btrim(service_name)) between 1 and 80),

  constraint appointments_duration_check
    check (duration_minutes in (30, 60, 90, 120)),

  -- Appointments start on the quarter hour.
  constraint appointments_quarter_hour_check
    check (
      public.minute_of_day(start_time) % 15 = 0
      and extract(second from start_time) = 0
    ),

  -- Open 11:00–20:00. The whole appointment must fit inside.
  constraint appointments_opening_hours_check
    check (
      public.minute_of_day(start_time) >= 11 * 60
      and public.minute_of_day(start_time) + duration_minutes <= 20 * 60
    ),

  -- The concurrency guard. Two rows on the same date can never cover overlapping
  -- minutes. Postgres enforces this at commit time, so of two racing bookings
  -- exactly one succeeds and the other fails with exclusion_violation (23P01).
  constraint appointments_no_overlap exclude using gist (
    date with =,
    (int4range(
      public.minute_of_day(start_time),
      public.minute_of_day(start_time) + duration_minutes,
      '[)'
    )) with &&
  )
);

create index appointments_date_start_idx
  on public.appointments (date, start_time);

-- Row Level Security: signed-in salon users get everything, everyone else gets nothing.
alter table public.appointments enable row level security;

create policy "authenticated users read appointments"
  on public.appointments for select to authenticated
  using (true);

create policy "authenticated users create appointments"
  on public.appointments for insert to authenticated
  with check (true);

create policy "authenticated users edit appointments"
  on public.appointments for update to authenticated
  using (true) with check (true);

create policy "authenticated users delete appointments"
  on public.appointments for delete to authenticated
  using (true);

-- Realtime: broadcast inserts, updates and deletes to logged-in clients.
alter publication supabase_realtime add table public.appointments;
