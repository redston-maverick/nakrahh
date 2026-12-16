-- Nakrahh · photos on a booking
--
-- Up to two pictures per booking, shrunk on the phone before they are sent. The
-- files live in a private Storage bucket; this table is the list of what is in
-- it, so the app can read a booking's photos without listing the bucket.
--
-- Everything here also keeps storage small. Supabase's free plan gives 1 GB of
-- files. Three limits keep the bucket inside that:
--   · the bucket refuses any file over 500 KB, whatever the app sends;
--   · the bucket accepts JPEG only, so nobody uploads a 40 MB camera file;
--   · a booking may hold two photos and no more.
-- At 250 KB a photo that is roughly four thousand photos before the free plan
-- is full.
--
-- Safe to run more than once.

-- ---- The bucket -------------------------------------------------------------

-- Storage is owned by its own role, and some projects will not let the SQL editor
-- touch it. If that happens this block says so and the rest of the file still
-- applies; set the bucket up by hand as the notice describes.
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('booking-photos', 'booking-photos', false, 512000, array['image/jpeg'])
  on conflict (id) do update
    set public             = false,
        file_size_limit    = 512000,
        allowed_mime_types = array['image/jpeg'];

  -- Private bucket: files are reached through short-lived signed links, never a
  -- public address, because these are pictures of clients' hands.
  execute 'drop policy if exists "salon users read booking photos" on storage.objects';
  execute 'drop policy if exists "salon users add booking photos" on storage.objects';
  execute 'drop policy if exists "salon users remove booking photos" on storage.objects';

  execute 'create policy "salon users read booking photos" on storage.objects '
       || 'for select to authenticated using (bucket_id = ''booking-photos'')';
  execute 'create policy "salon users add booking photos" on storage.objects '
       || 'for insert to authenticated with check (bucket_id = ''booking-photos'')';
  execute 'create policy "salon users remove booking photos" on storage.objects '
       || 'for delete to authenticated using (bucket_id = ''booking-photos'')';
exception
  when insufficient_privilege then
    raise notice 'Could not set Storage up from SQL. Do it in the Dashboard instead: Storage -> New bucket, name "booking-photos", Private, file size limit 512000 bytes, allowed MIME type image/jpeg. Then add policies on that bucket giving authenticated users SELECT, INSERT and DELETE.';
end $$;

-- ---- What is in it ----------------------------------------------------------

create table if not exists public.booking_photos (
  id                uuid        primary key default gen_random_uuid(),
  appointment_id    uuid        not null references public.appointments (id) on delete cascade,
  -- Where the file sits in the bucket: "<appointment id>/<photo id>.jpg".
  path              text        not null unique,
  bytes             integer     not null,
  created_at        timestamptz not null default now(),
  created_by        uuid        default auth.uid(),
  created_by_handle text        default nullif(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1), '')
);

alter table public.booking_photos
  drop constraint if exists booking_photos_bytes_check;

-- The same ceiling the bucket enforces, so a row can never claim more than the
-- file it points at is allowed to be.
alter table public.booking_photos
  add constraint booking_photos_bytes_check
  check (bytes between 1 and 512000);

create index if not exists booking_photos_appointment_idx
  on public.booking_photos (appointment_id, created_at);

-- ---- Two per booking, counted by the database -------------------------------

create or replace function public.booking_photo_limit()
returns integer
language sql
immutable
parallel safe
as $$ select 2 $$;

create or replace function public.booking_photos_guard()
returns trigger
language plpgsql
as $$
declare
  held integer;
begin
  -- Serialise writes for one booking so two photos sent at the same moment
  -- cannot both pass the count below. Released when the transaction ends.
  perform pg_advisory_xact_lock(hashtext(new.appointment_id::text));

  select count(*)
    into held
    from public.booking_photos p
   where p.appointment_id = new.appointment_id
     and p.id <> new.id;

  if held >= public.booking_photo_limit() then
    raise exception 'That booking already has % photos.', held
      using errcode = '23514';
  end if;

  return null;
end;
$$;

drop trigger if exists booking_photos_limit on public.booking_photos;

-- AFTER, so rows written by one statement are counted against each other too.
create trigger booking_photos_limit
  after insert or update of appointment_id
  on public.booking_photos
  for each row
  execute function public.booking_photos_guard();

-- ---- Who may see them -------------------------------------------------------

alter table public.booking_photos enable row level security;

drop policy if exists "authenticated users read booking photos" on public.booking_photos;
drop policy if exists "authenticated users add booking photos" on public.booking_photos;
drop policy if exists "authenticated users remove booking photos" on public.booking_photos;

create policy "authenticated users read booking photos"
  on public.booking_photos for select to authenticated
  using (true);

create policy "authenticated users add booking photos"
  on public.booking_photos for insert to authenticated
  with check (true);

create policy "authenticated users remove booking photos"
  on public.booking_photos for delete to authenticated
  using (true);
