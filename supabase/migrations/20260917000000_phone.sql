-- Nakrahh · optional phone number per booking.
-- Safe to run more than once.

alter table public.appointments
  add column if not exists phone text;

alter table public.appointments
  drop constraint if exists appointments_phone_check;

alter table public.appointments
  add constraint appointments_phone_check
  check (phone is null or length(btrim(phone)) between 4 and 20);
