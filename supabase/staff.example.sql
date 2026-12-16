-- Example staff and roles. The names and emails here are made up.
--
-- Copy this file to private/staff.sql (git skips that folder), put the real
-- people in the copy, and run the copy in Supabase after the migrations.
-- Safe to run more than once.

-- First run only: Asha, Kavya and Nail staff 2. After that the list is only
-- ever changed by hand. An email with no account yet is skipped, not an error.
do $$
begin
  if not exists (select 1 from public.nail_technicians) then
    insert into public.nail_technicians (email, name)
    select s.email, wanted.name
      from (values ('asha@example.com', 'Asha'),
                   ('kavya@example.com', 'Kavya')) as wanted (email, name)
      join public.salon_users s on s.email = wanted.email;
    insert into public.nail_technicians (email, name) values (null, 'Nail staff 2');
  end if;
end;
$$;

-- Bookings already marked as done by someone on the list now carry their name,
-- so "@asha" on an old booking reads "Asha" like a new one.
update public.appointments a
   set served_by_handle = t.name
  from public.nail_technicians t
 where a.served_by = t.id
   and a.served_by_handle is distinct from t.name;

-- The admin, who may change a booking of any age.
insert into public.admins (email) values ('asha@example.com')
on conflict (email) do nothing;

-- The manager, who may mark off days.
insert into public.managers (email) values ('kavya@example.com')
on conflict (email) do nothing;
