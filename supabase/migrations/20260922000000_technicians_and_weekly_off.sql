-- Nakrahh · nail technicians, managers, off days and "what's new"
--
-- 1. Nail technicians: the people a booking can be "done by". Until now that list
--    was everyone who can sign in. Now it is its own short list, each person has
--    a display name, and someone on it does not need a sign-in at all.
--
--    To add someone with a sign-in: Table Editor → nail_technicians → Insert row,
--    type their sign-in email and their name.
--    To add someone without one: leave the email empty and type a name.
--    To take someone off the list, delete the row. Bookings they did keep their
--    name.
--
-- 2. Managers: a short list of emails, like admins, with one power: marking a
--    day as the weekly off. Admins can do that too. Being a manager gives none of
--    an admin's other powers.
--
-- 3. Off days: single dates the salon is closed. Nothing repeats: each one is
--    set by hand. Bookings are still allowed on them; the app warns.
--
-- 4. Seen updates: which "What's new" notes each person has tapped OK on, so
--    each note shows once per person, on any phone.
--
-- The people themselves are not in this file. See supabase/staff.example.sql.
--
-- Safe to run more than once.

-- ---- Nail technicians -----------------------------------------------------

create table if not exists public.nail_technicians (
  -- For someone with a sign-in this is their account's id, so bookings they did
  -- before this list existed still point at them.
  id       uuid        primary key default gen_random_uuid(),
  -- Empty for someone with no sign-in.
  email    text        unique,
  -- The name shown in the app, e.g. "Asha".
  name     text        not null,
  added_at timestamptz not null default now()
);

-- Typed by hand in the table editor, so the email is tidied up and matched to an
-- account, and the name always starts with a capital letter (which is also how
-- the app tells a name from a sign-in handle: handles are always lower case).
create or replace function public.prepare_nail_technician()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  account public.salon_users%rowtype;
begin
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  new.name := btrim(coalesce(new.name, ''));
  if new.email is not null then
    select * into account from public.salon_users where email = new.email;
    if not found then
      raise exception 'No sign-in account has the email %. Leave the email empty to add someone without one.', new.email
        using errcode = '23503';
    end if;
    new.id := account.id;
    if new.name = '' then
      new.name := account.handle;
    end if;
  elsif new.name = '' then
    raise exception 'Someone without a sign-in needs a name.'
      using errcode = '23514';
  end if;
  new.name := upper(left(new.name, 1)) || substr(new.name, 2);
  return new;
end;
$$;

drop trigger if exists nail_technicians_prepare on public.nail_technicians;

create trigger nail_technicians_prepare
  before insert or update on public.nail_technicians
  for each row
  execute function public.prepare_nail_technician();

alter table public.nail_technicians
  drop constraint if exists nail_technicians_name_check;

alter table public.nail_technicians
  add constraint nail_technicians_name_check
  check (length(name) between 1 and 64);

-- Signed-in salon users may read the list; nobody may change it through the API.
alter table public.nail_technicians enable row level security;

drop policy if exists "authenticated users read nail technicians" on public.nail_technicians;

create policy "authenticated users read nail technicians"
  on public.nail_technicians for select to authenticated
  using (true);

grant select on public.nail_technicians to authenticated;

-- ---- Admins and managers --------------------------------------------------

create table if not exists public.managers (
  email    text        primary key,
  added_at timestamptz not null default now()
);

drop trigger if exists managers_normalise on public.managers;

-- Same tidying as the admins list.
create trigger managers_normalise
  before insert or update on public.managers
  for each row
  execute function public.normalise_admin_email();

alter table public.managers
  drop constraint if exists managers_email_check;

alter table public.managers
  add constraint managers_email_check
  check (position('@' in email) > 1 and length(email) between 3 and 254);

-- Signed-in salon users may read the list, so the app knows who is a manager.
-- Nobody may change it through the API: it is edited in Supabase only.
alter table public.managers enable row level security;

drop policy if exists "authenticated users read managers" on public.managers;

create policy "authenticated users read managers"
  on public.managers for select to authenticated
  using (true);

grant select on public.managers to authenticated;

-- True when the signed-in user is an admin or a manager.
create or replace function public.can_set_off_days()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
     where email = lower(coalesce(auth.jwt() ->> 'email', ''))
    union all
    select 1 from public.managers
     where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

-- ---- Off days -------------------------------------------------------------

create table if not exists public.off_days (
  date     date        primary key,
  added_by uuid        default auth.uid(),
  added_at timestamptz not null default now()
);

-- Everyone signed in sees the off days; only admins and managers set or clear one.
alter table public.off_days enable row level security;

drop policy if exists "authenticated users read off days" on public.off_days;
drop policy if exists "managers add off days" on public.off_days;
drop policy if exists "managers remove off days" on public.off_days;

create policy "authenticated users read off days"
  on public.off_days for select to authenticated
  using (true);

create policy "managers add off days"
  on public.off_days for insert to authenticated
  with check (public.can_set_off_days());

create policy "managers remove off days"
  on public.off_days for delete to authenticated
  using (public.can_set_off_days());

grant select, insert, delete on public.off_days to authenticated;

-- ---- "What's new" notes each person has already read ------------------------

-- One row per person per note, written when they tap OK. Each person sees and
-- writes only their own rows.
create table if not exists public.seen_updates (
  user_id   uuid        not null default auth.uid(),
  update_id text        not null check (length(update_id) between 1 and 64),
  seen_at   timestamptz not null default now(),
  primary key (user_id, update_id)
);

alter table public.seen_updates enable row level security;

drop policy if exists "users read their own seen updates" on public.seen_updates;
drop policy if exists "users mark their own updates seen" on public.seen_updates;

create policy "users read their own seen updates"
  on public.seen_updates for select to authenticated
  using (user_id = auth.uid());

create policy "users mark their own updates seen"
  on public.seen_updates for insert to authenticated
  with check (user_id = auth.uid());

grant select, insert on public.seen_updates to authenticated;
