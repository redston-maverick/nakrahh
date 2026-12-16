-- Nakrahh · optional cost per booking, in whole rupees.
-- Safe to run more than once.

alter table public.appointments
  add column if not exists amount_inr integer;

alter table public.appointments
  drop constraint if exists appointments_amount_check;

alter table public.appointments
  add constraint appointments_amount_check
  check (amount_inr is null or (amount_inr >= 0 and amount_inr <= 1000000));
