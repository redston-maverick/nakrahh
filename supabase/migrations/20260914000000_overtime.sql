-- Nakrahh · overtime bookings
-- Staff may occasionally book past 8 PM. Such a booking must still start on the
-- quarter hour at or after 11 AM, never overlap, and end by midnight.
-- Day/Evening availability in the app is unchanged; overtime never counts towards it.

alter table public.appointments
  drop constraint appointments_opening_hours_check;

alter table public.appointments
  add constraint appointments_hours_check check (
    public.minute_of_day(start_time) >= 11 * 60
    and public.minute_of_day(start_time) + duration_minutes <= 24 * 60
  );
