-- Nakrahh · who did the appointment
--
-- Two separate things now live on a booking: who *added* it (created_by, already
-- there) and who *did* it (served_by). The second is picked from a list of the
-- salon's sign-in accounts, kept in public.salon_users so the app can read names
-- without touching auth.users.
--
-- Bookings made before this change simply have no one recorded, and stay that way.
--
-- Safe to run more than once.

-- ---- The people who can sign in -------------------------------------------

create table if not exists public.salon_users (
  id       uuid        primary key references auth.users (id) on delete cascade,
  email    text        not null,
  handle   text        not null,
  added_at timestamptz not null default now()
);

alter table public.salon_users
  drop constraint if exists salon_users_handle_check;

alter table public.salon_users
  add constraint salon_users_handle_check
  check (length(btrim(handle)) between 1 and 64);

-- Mirrors auth.users. Runs as the owner so it may write a table the signing-in
-- user has no rights to.
create or replace function public.sync_salon_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null or position('@' in new.email) < 2 then
    return new;
  end if;
  insert into public.salon_users (id, email, handle)
  values (new.id, lower(new.email), split_part(lower(new.email), '@', 1))
  on conflict (id) do update
    set email = excluded.email,
        handle = excluded.handle;
  return new;
end;
$$;

drop trigger if exists salon_users_sync on auth.users;

create trigger salon_users_sync
  after insert or update of email on auth.users
  for each row
  execute function public.sync_salon_user();

-- Everyone who already has an account.
insert into public.salon_users (id, email, handle)
select u.id, lower(u.email), split_part(lower(u.email), '@', 1)
  from auth.users u
 where u.email is not null
   and position('@' in u.email) > 1
on conflict (id) do update
  set email = excluded.email,
      handle = excluded.handle;

-- Signed-in salon users may read the list; nobody may change it through the API.
alter table public.salon_users enable row level security;

drop policy if exists "authenticated users read salon users" on public.salon_users;

create policy "authenticated users read salon users"
  on public.salon_users for select to authenticated
  using (true);

grant select on public.salon_users to authenticated;

-- ---- Who did the appointment ----------------------------------------------

-- No default: an old booking has nobody recorded, and a new one only carries a
-- name when the person adding it picked one. No foreign key, like created_by:
-- removing someone's account must never rewrite the bookings they did.
alter table public.appointments
  add column if not exists served_by uuid,
  add column if not exists served_by_handle text;

alter table public.appointments
  drop constraint if exists appointments_served_by_check;

-- Either both columns are filled in or neither is.
alter table public.appointments
  add constraint appointments_served_by_check
  check (
    (served_by is null and served_by_handle is null)
    or (
      served_by is not null
      and served_by_handle is not null
      and length(btrim(served_by_handle)) between 1 and 64
    )
  );

create index if not exists appointments_served_by_idx
  on public.appointments (served_by)
  where served_by is not null;
