-- Nakrahh · two clients may share one time
--
-- Until now two live bookings could never cover the same minute. The salon can
-- take two at once, so the flat no-overlap rule is replaced by a capacity rule:
-- at most two live bookings may cover any given minute of a day. A third is
-- refused with the same error code the old rule used, so the app's "that time
-- was just taken" handling keeps working untouched.
--
-- Safe to run more than once.

-- The one place the limit is written down.
create or replace function public.appointment_capacity()
returns integer
language sql
immutable
parallel safe
as $$ select 2 $$;

create or replace function public.appointments_capacity_guard()
returns trigger
language plpgsql
as $$
declare
  sharing integer;
begin
  -- A cancelled booking occupies nothing.
  if new.cancelled_at is not null then
    return null;
  end if;

  -- Serialise writes for one day so two racing bookings cannot both pass the
  -- count below. Released automatically when the transaction ends.
  perform pg_advisory_xact_lock(hashtext(new.date::text));

  select count(*)
    into sharing
    from public.appointments a
   where a.date = new.date
     and a.cancelled_at is null
     and a.id <> new.id
     and int4range(
           public.minute_of_day(a.start_time),
           public.minute_of_day(a.start_time) + a.duration_minutes,
           '[)'
         ) && int4range(
           public.minute_of_day(new.start_time),
           public.minute_of_day(new.start_time) + new.duration_minutes,
           '[)'
         );

  if sharing >= public.appointment_capacity() then
    raise exception 'That time already has % bookings.', sharing
      using errcode = '23P01';
  end if;

  return null;
end;
$$;

-- The old rule allowed no overlap at all.
alter table public.appointments
  drop constraint if exists appointments_no_overlap;

-- An AFTER trigger, so rows written by the same statement are counted too:
-- booking two clients at once cannot slip past the limit.
drop trigger if exists appointments_capacity on public.appointments;

create trigger appointments_capacity
  after insert or update of date, start_time, duration_minutes, cancelled_at
  on public.appointments
  for each row
  execute function public.appointments_capacity_guard();
