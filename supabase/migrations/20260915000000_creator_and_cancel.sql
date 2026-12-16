-- Nakrahh · who added a booking, and cancelling instead of deleting
--
-- created_by / created_by_handle are filled automatically from the signed-in user
-- (the handle is the part of the email before the @). Cancelling sets cancelled_at;
-- a cancelled booking stays on record but no longer occupies its time.
--
-- Safe to run more than once.

alter table public.appointments
  add column if not exists created_by uuid default auth.uid(),
  add column if not exists created_by_handle text default nullif(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1), ''),
  add column if not exists cancelled_at timestamptz;

-- Only live bookings may not overlap. Rebuild the rule so cancelled rows are ignored.
-- Skipped once a later migration has replaced this rule with the capacity one
-- (two clients may share a time), so re-running this file cannot undo it.
do $$ begin
  if exists (select 1 from pg_trigger where tgname = 'appointments_capacity') then
    return;
  end if;

  alter table public.appointments
    drop constraint if exists appointments_no_overlap;

  alter table public.appointments
    add constraint appointments_no_overlap exclude using gist (
      date with =,
      (int4range(
        public.minute_of_day(start_time),
        public.minute_of_day(start_time) + duration_minutes,
        '[)'
      )) with &&
    ) where (cancelled_at is null);
end $$;
