-- Nakrahh · admins
--
-- A short list of salon emails that may change a booking of any age. Everyone
-- else can still only change a booking up to a day after it happened.
--
-- To make someone an admin: Supabase → Table Editor → admins → Insert row, and
-- type their sign-in email. To take it away, delete the row. Nothing else to do;
-- the app picks it up the next time they open it.
--
-- Safe to run more than once.

create table if not exists public.admins (
  email    text        primary key,
  added_at timestamptz not null default now()
);

-- Typed by hand in the table editor, so "Asha@Example.com" must still match.
create or replace function public.normalise_admin_email()
returns trigger
language plpgsql
as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

drop trigger if exists admins_normalise on public.admins;

create trigger admins_normalise
  before insert or update on public.admins
  for each row
  execute function public.normalise_admin_email();

alter table public.admins
  drop constraint if exists admins_email_check;

alter table public.admins
  add constraint admins_email_check
  check (position('@' in email) > 1 and length(email) between 3 and 254);

-- Signed-in salon users may read the list, so the app knows who is an admin.
-- Nobody may change it through the API: it is edited in Supabase only.
alter table public.admins enable row level security;

drop policy if exists "authenticated users read admins" on public.admins;

create policy "authenticated users read admins"
  on public.admins for select to authenticated
  using (true);

grant select on public.admins to authenticated;
