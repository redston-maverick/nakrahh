#!/bin/sh
# Applies the migrations to a throwaway local Postgres database and proves the
# salon's capacity rule: two clients may share a time, a third may not, and two
# bookings written at the very same moment can never push a time over the limit.
#
# Needs a local `psql` that can reach a Postgres server (PG14+).
#   PGHOST/PGPORT/PGUSER may be set as usual. Example: npm run test:db
set -eu

fail() { echo "FAIL: $1"; exit 1; }

DB="nakrahh_test_$$"
MIGRATIONS="$(dirname "$0")/../supabase/migrations"
STAFF_FILE="$(dirname "$0")/../supabase/staff.example.sql"

cleanup() { [ -n "${KEEP:-}" ] && return; psql -X -q -d postgres -c "drop database if exists $DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql -X -q -d postgres -c "create database $DB"

# Things a real Supabase project already has.
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end \$\$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
create publication supabase_realtime;
-- Supabase's auth helpers, stubbed: no signed-in user during this test.
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claims'', true)::jsonb ->> ''sub'', '''')::uuid';
create or replace function auth.jwt() returns jsonb language sql stable as 'select coalesce(nullif(current_setting(''request.jwt.claims'', true), ''''), ''{}'')::jsonb';
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text);
insert into auth.users (email) values ('asha@example.com');
-- Supabase Storage, stubbed down to the two tables the migrations touch.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text, name text
);
alter table storage.objects enable row level security;
grant select, insert, delete on storage.objects to anon, authenticated;
SQL

for file in "$MIGRATIONS"/*.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$file"
done
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$STAFF_FILE" || fail "the example staff file failed"
# The later migrations must survive being run a second time, in any order, without
# an older one putting back a rule a newer one replaced.
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260918000000_shared_bookings.sql" || fail "re-running the shared-bookings migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260915000000_creator_and_cancel.sql" || fail "re-running the creator/cancel migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260916000000_amount.sql" || fail "re-running the amount migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260919000000_admins.sql" || fail "re-running the admins migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260920000000_served_by.sql" || fail "re-running the served-by migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260921000000_booking_photos.sql" || fail "re-running the booking-photos migration failed"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$MIGRATIONS/20260922000000_technicians_and_weekly_off.sql" || fail "re-running the technicians/weekly-off migration failed"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from pg_constraint where conname = 'appointments_no_overlap'")" = "0" ] || fail "an older migration put the no-overlap rule back"
echo "migrations applied"

book() { psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('$1', '$2', '$3', $4)"; }

# Capacity: a time takes two clients and no more.
book A 2026-09-13 11:45 60 >/dev/null || fail "valid booking rejected"
book B 2026-09-13 11:00 60 >/dev/null || fail "a second client sharing 11:45–12:00 was rejected"
book C 2026-09-13 11:30 60 2>/dev/null && fail "a third client in the same time was accepted"
book D 2026-09-13 12:45 30 >/dev/null || fail "booking starting exactly when another ends was rejected"
book E 2026-09-14 11:00 60 >/dev/null || fail "same time on another date was rejected"

# Hours, grid and durations are unchanged by the capacity rule.
book OT 2026-09-13 19:00 90 >/dev/null || fail "overtime booking ending 8:30 PM was rejected"
book OT2 2026-09-13 23:30 60 2>/dev/null && fail "booking ending after midnight was accepted"
psql -X -q -d "$DB" -c "delete from appointments where client_name = 'OT'" >/dev/null
book F 2026-09-13 10:45 30 2>/dev/null && fail "booking before 11 AM was accepted"
book F 2026-09-13 18:10 30 2>/dev/null && fail "off-grid start was accepted"
book F 2026-09-13 18:00 45 2>/dev/null && fail "45-minute duration was accepted"
book F 2026-09-13 18:00 120 >/dev/null || fail "booking ending exactly 8 PM was rejected"

# Edits obey the same limit, and never collide with the row being edited.
psql -X -q -d "$DB" -c "update appointments set start_time = '18:00' where client_name = 'F'" >/dev/null || fail "no-op edit of own row collided with itself"
psql -X -q -d "$DB" -c "update appointments set start_time = '11:45' where client_name = 'F'" 2>/dev/null && fail "edit onto a time that already holds two was accepted"
psql -X -q -d "$DB" -c "update appointments set start_time = '12:45' where client_name = 'F'" >/dev/null || fail "edit sharing a time with one booking was rejected"

# Cancelling frees a place; a cancelled booking never occupies anything.
book One 2026-09-17 12:00 60 >/dev/null || fail "setup insert failed"
book Two 2026-09-17 12:30 60 >/dev/null || fail "second client on a free day was rejected"
book Three 2026-09-17 12:45 30 2>/dev/null && fail "third client overlapping both was accepted"
psql -X -q -d "$DB" -c "update appointments set cancelled_at = now() where client_name = 'One'" >/dev/null || fail "cancel failed"
book Three 2026-09-17 12:45 30 >/dev/null || fail "the place freed by a cancellation was still blocked"
psql -X -q -d "$DB" -c "update appointments set cancelled_at = null where client_name = 'One'" 2>/dev/null && fail "un-cancelling into a full time was accepted"

# Rows that existed before the creator column are attributed to Asha.
book "Old row" 2026-09-02 11:00 30 >/dev/null
psql -X -q -d "$DB" -c "update appointments set created_by = (select id from auth.users where email = 'asha@example.com'), created_by_handle = 'asha' where created_by is null" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from appointments where created_by_handle <> 'asha' or created_by_handle is null")" = "0" ] || fail "backfill left rows without a creator"

psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, amount_inr) values ('Paid', '2026-09-18', '11:00', 30, 800)" >/dev/null || fail "cost was rejected"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, amount_inr) values ('Neg', '2026-09-18', '12:00', 30, -5)" 2>/dev/null && fail "negative cost was accepted"
book Free 2026-09-18 13:00 30 >/dev/null || fail "booking without a cost was rejected"
echo "constraints ok"

# Two clients written by one statement must be counted against each other.
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('P1', '2026-09-19', '11:00', 60), ('P2', '2026-09-19', '11:00', 60)" >/dev/null || fail "booking two clients at once was rejected"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('T1', '2026-09-19', '13:00', 60), ('T2', '2026-09-19', '13:00', 60), ('T3', '2026-09-19', '13:00', 60)" 2>/dev/null && fail "three clients written in one statement were accepted"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from appointments where date = '2026-09-19'")" = "2" ] || fail "the rejected statement left rows behind"
echo "same-statement limit ok"

# Row Level Security: anon (signed out) sees and changes nothing; authenticated has full access.
TOTAL=$(psql -X -qtA -d "$DB" -c "select count(*) from appointments")
ANON_SEEN=$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from appointments")
[ "$ANON_SEEN" = "0" ] || fail "anon could read $ANON_SEEN rows"
psql -X -q -d "$DB" -c "set role anon; insert into appointments (client_name, date, start_time, duration_minutes) values ('anon', '2026-09-16', '11:00', 30)" 2>&1 | grep -q "row-level security" || fail "anon insert was not blocked"
psql -X -q -d "$DB" -c "set role anon; delete from appointments" >/dev/null
psql -X -q -d "$DB" -c "set role anon; update appointments set client_name = 'hacked'" >/dev/null
AFTER=$(psql -X -qtA -d "$DB" -c "select count(*) from appointments where client_name <> 'hacked'")
[ "$AFTER" = "$TOTAL" ] || fail "anon could delete or edit rows"
AUTH_SEEN=$(psql -X -qtA -d "$DB" -c "set role authenticated; select count(*) from appointments")
[ "$AUTH_SEEN" = "$TOTAL" ] || fail "authenticated saw $AUTH_SEEN of $TOTAL rows"
psql -X -q -d "$DB" -c "set role authenticated; insert into appointments (client_name, date, start_time, duration_minutes) values ('staff', '2026-09-16', '11:00', 30)" >/dev/null || fail "authenticated insert blocked"
psql -X -q -d "$DB" -c "set role authenticated; update appointments set client_name = 'staff 2' where client_name = 'staff'" >/dev/null || fail "authenticated update blocked"
psql -X -q -d "$DB" -c "set role authenticated; delete from appointments where client_name = 'staff 2'" >/dev/null || fail "authenticated delete blocked"
echo "row level security ok"

# Admins: staff may read the list, only Supabase itself may change it.
psql -X -q -d "$DB" -c "insert into admins (email) values ('  Owner@Example.COM ')" >/dev/null || fail "adding an admin failed"
[ "$(psql -X -qtA -d "$DB" -c "select email from admins where email like 'owner%'")" = "owner@example.com" ] || fail "an admin email typed with capitals was not tidied up"
psql -X -q -d "$DB" -c "insert into admins (email) values ('not-an-email')" 2>/dev/null && fail "a value with no @ was accepted as an admin"
[ "$(psql -X -qtA -d "$DB" -c "set role authenticated; select count(*) from admins")" = "2" ] || fail "staff could not read the admin list"
[ "$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from admins")" = "0" ] || fail "signed-out visitors could read the admin list"
psql -X -q -d "$DB" -c "set role authenticated; insert into admins (email) values ('sneaky@example.com')" 2>&1 | grep -q "row-level security" || fail "staff could make themselves an admin"
psql -X -q -d "$DB" -c "set role authenticated; delete from admins" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from admins")" = "2" ] || fail "staff could remove an admin"
echo "admins ok"

# The people who can sign in: the list follows auth.users by itself, staff may read
# it, and nobody may edit it through the API.
[ "$(psql -X -qtA -d "$DB" -c "select handle from salon_users")" = "asha" ] || fail "the existing account was not copied into salon_users"
psql -X -q -d "$DB" -c "insert into auth.users (email) values ('Meera@Example.COM')" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select handle from salon_users where email = 'meera@example.com'")" = "meera" ] || fail "a new account did not reach salon_users"
psql -X -q -d "$DB" -c "update auth.users set email = 'meera.k@example.com' where email = 'Meera@Example.COM'" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select handle from salon_users where email = 'meera.k@example.com'")" = "meera.k" ] || fail "a changed email did not reach salon_users"
[ "$(psql -X -qtA -d "$DB" -c "set role authenticated; select count(*) from salon_users")" = "2" ] || fail "staff could not read the list of people"
[ "$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from salon_users")" = "0" ] || fail "signed-out visitors could read the list of people"
psql -X -q -d "$DB" -c "set role authenticated; insert into salon_users (id, email, handle) values (gen_random_uuid(), 'ghost@example.com', 'ghost')" 2>&1 | grep -q "row-level security" || fail "staff could invent a colleague"
echo "salon users ok"

# Who did the appointment: both halves together, or neither.
MEERA=$(psql -X -qtA -d "$DB" -c "select id from salon_users where handle = 'meera.k'")
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, served_by, served_by_handle) values ('Done', '2026-09-22', '11:00', 30, '$MEERA', 'meera.k')" >/dev/null || fail "a booking with who did it was rejected"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, served_by) values ('Half', '2026-09-22', '12:00', 30, '$MEERA')" 2>/dev/null && fail "a booking with an id but no name was accepted"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, served_by_handle) values ('Half', '2026-09-22', '12:00', 30, 'meera.k')" 2>/dev/null && fail "a booking with a name but no id was accepted"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('Nobody', '2026-09-22', '13:00', 30)" >/dev/null || fail "a booking with nobody recorded was rejected"
echo "who did it ok"

# Photos: two per booking, nothing oversized, and they go when the booking's row does.
PHOTO_BOOKING=$(psql -X -qtA -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('Shot', '2026-09-23', '11:00', 30) returning id")
addphoto() { psql -X -q -d "$DB" -c "insert into booking_photos (appointment_id, path, bytes) values ('$PHOTO_BOOKING', '$PHOTO_BOOKING/$1.jpg', ${2:-240000})"; }
addphoto p1 >/dev/null || fail "a first photo was rejected"
addphoto p2 >/dev/null || fail "a second photo was rejected"
addphoto p3 2>/dev/null && fail "a third photo on one booking was accepted"
addphoto p4 900000 2>/dev/null && fail "an oversized photo was accepted"
[ "$(psql -X -qtA -d "$DB" -c "select file_size_limit from storage.buckets where id = 'booking-photos'")" = "512000" ] || fail "the bucket is not capped at 512 KB"
[ "$(psql -X -qtA -d "$DB" -c "select public from storage.buckets where id = 'booking-photos'")" = "f" ] || fail "the photo bucket is public"
[ "$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from booking_photos")" = "0" ] || fail "signed-out visitors could read the photo list"
[ "$(psql -X -qtA -d "$DB" -c "set role authenticated; select count(*) from booking_photos")" = "2" ] || fail "staff could not read the photo list"
psql -X -q -d "$DB" -c "delete from appointments where id = '$PHOTO_BOOKING'" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from booking_photos")" = "0" ] || fail "photos outlived the booking they belonged to"
echo "photos ok"

# Nail technicians: seeded once with Asha, Kavya and Nail staff 2, matched to
# accounts by email, and read-only from the app. Kavya's account only appears
# now, so the staff file is run again on a fresh list to seed her too.
psql -X -q -d "$DB" -c "insert into auth.users (email) values ('kavya@example.com')" >/dev/null
ASHA=$(psql -X -qtA -d "$DB" -c "select id from auth.users where email = 'asha@example.com'")
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes, served_by, served_by_handle) values ('Old done', '2026-09-24', '11:00', 30, '$ASHA', 'asha')" >/dev/null
psql -X -q -d "$DB" -c "delete from nail_technicians" >/dev/null
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$STAFF_FILE" 2>/dev/null || fail "running the staff file failed"
[ "$(psql -X -qtA -d "$DB" -c "select string_agg(name, ',' order by name collate \"C\") from nail_technicians")" = "Asha,Kavya,Nail staff 2" ] || fail "the technicians list was not seeded with Asha, Kavya and Nail staff 2"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from nail_technicians t join auth.users u on u.id = t.id where u.email in ('asha@example.com', 'kavya@example.com')")" = "2" ] || fail "a technician with a sign-in does not share their account's id"
[ "$(psql -X -qtA -d "$DB" -c "select served_by_handle from appointments where client_name = 'Old done'")" = "Asha" ] || fail "an old booking done by Asha did not take her name"
psql -X -q -d "$DB" -c "insert into nail_technicians (email) values ('  Meera.K@Example.com ')" >/dev/null || fail "adding a technician by email failed"
[ "$(psql -X -qtA -d "$DB" -c "select name from nail_technicians where email = 'meera.k@example.com'")" = "Meera.k" ] || fail "a technician added by email with no name did not get one"
psql -X -q -d "$DB" -c "insert into nail_technicians (email) values ('nobody@example.com')" 2>/dev/null && fail "a technician with an unknown email was accepted"
psql -X -q -d "$DB" -c "insert into nail_technicians (name) values ('  ')" 2>/dev/null && fail "a technician with neither email nor name was accepted"
psql -X -q -d "$DB" -c "insert into nail_technicians (name) values ('riya')" >/dev/null || fail "a technician without a sign-in was rejected"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from nail_technicians where name = 'Riya'")" = "1" ] || fail "a plain name did not get its capital letter"
psql -X -q -d "$DB" -c "delete from nail_technicians where name = 'Nail staff 2'" >/dev/null
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$STAFF_FILE" 2>/dev/null || fail "re-running the staff file failed"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from nail_technicians where name = 'Nail staff 2'")" = "0" ] || fail "re-running the staff file put back someone who was removed"
[ "$(psql -X -qtA -d "$DB" -c "set role authenticated; select count(*) from nail_technicians")" = "4" ] || fail "staff could not read the technicians list"
[ "$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from nail_technicians")" = "0" ] || fail "signed-out visitors could read the technicians list"
psql -X -q -d "$DB" -c "set role authenticated; insert into nail_technicians (name) values ('Ghost')" 2>&1 | grep -q "row-level security" || fail "staff could add a technician"
echo "nail technicians ok"

# Roles: Asha is an admin, Kavya a manager but not an admin.
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from admins where email = 'asha@example.com'")" = "1" ] || fail "Asha is not an admin"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from admins where email = 'kavya@example.com'")" = "0" ] || fail "Kavya was made an admin"
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from managers where email = 'kavya@example.com'")" = "1" ] || fail "Kavya is not a manager"
psql -X -q -d "$DB" -c "set role authenticated; insert into managers (email) values ('sneaky@example.com')" 2>&1 | grep -q "row-level security" || fail "staff could make themselves a manager"
echo "roles ok"

# Off days: single dates, everyone reads them, only admins and managers set or clear one.
jwt() { echo "set request.jwt.claims = '{\"email\":\"$1\"}'"; }
STAFF=$(jwt meera.k@example.com); BOSS=$(jwt asha@example.com); MANAGER=$(jwt kavya@example.com)
psql -X -q -d "$DB" -c "$STAFF; set role authenticated; insert into off_days (date) values ('2026-10-06')" 2>&1 | grep -q "row-level security" || fail "staff could mark an off day"
psql -X -q -d "$DB" -c "$MANAGER; set role authenticated; insert into off_days (date) values ('2026-10-06')" >/dev/null || fail "a manager could not mark an off day"
psql -X -q -d "$DB" -c "$BOSS; set role authenticated; insert into off_days (date) values ('2026-10-07')" >/dev/null || fail "the boss could not mark an off day"
[ "$(psql -X -qtA -d "$DB" -c "$STAFF; set role authenticated; select string_agg(date::text, ',' order by date) from off_days")" = "2026-10-06,2026-10-07" ] || fail "staff could not see the off days"
psql -X -q -d "$DB" -c "$STAFF; set role authenticated; delete from off_days" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from off_days")" = "2" ] || fail "staff could clear an off day"
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('On off day', '2026-10-06', '11:00', 30)" >/dev/null || fail "a booking on an off day was refused"
psql -X -q -d "$DB" -c "$MANAGER; set role authenticated; delete from off_days where date = '2026-10-06'" >/dev/null
psql -X -q -d "$DB" -c "$BOSS; set role authenticated; delete from off_days where date = '2026-10-07'" >/dev/null
[ "$(psql -X -qtA -d "$DB" -c "select count(*) from off_days")" = "0" ] || fail "an admin or manager could not clear an off day"
echo "off days ok"

# What's new: each person marks a note seen for themselves only, and sees only their own marks.
A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222
as_user() { echo "set request.jwt.claims = '{\"sub\":\"$1\"}'; set role authenticated"; }
psql -X -q -d "$DB" -c "$(as_user $A); insert into seen_updates (update_id) values ('note-1')" >/dev/null || fail "a person could not mark a note seen"
psql -X -q -d "$DB" -c "$(as_user $A); insert into seen_updates (update_id) values ('note-1') on conflict do nothing" >/dev/null || fail "tapping OK twice failed"
[ "$(psql -X -qtA -d "$DB" -c "$(as_user $A); select count(*) from seen_updates")" = "1" ] || fail "a person could not see their own seen note"
[ "$(psql -X -qtA -d "$DB" -c "$(as_user $B); select count(*) from seen_updates")" = "0" ] || fail "a person could see someone else's seen notes"
psql -X -q -d "$DB" -c "$(as_user $B); insert into seen_updates (user_id, update_id) values ('$A', 'note-2')" 2>&1 | grep -q "row-level security" || fail "a person could mark a note seen for someone else"
[ "$(psql -X -qtA -d "$DB" -c "set role anon; select count(*) from seen_updates")" = "0" ] || fail "signed-out visitors could read seen notes"
echo "what's new ok"

# Concurrency, part one: two sessions book the same free time at the same moment.
# Both belong there, so both must succeed.
psql -X -q -d "$DB" -c "delete from appointments" >/dev/null
OUT1=$(mktemp); OUT2=$(mktemp)
psql -X -q -d "$DB" >"$OUT1" 2>&1 <<SQL &
begin;
insert into appointments (client_name, date, start_time, duration_minutes) values ('first', '2026-09-20', '16:00', 60);
select pg_sleep(1.5);
commit;
SQL
sleep 0.4
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('second', '2026-09-20', '16:00', 60)" >"$OUT2" 2>&1 || true
wait
COUNT=$(psql -X -qtA -d "$DB" -c "select count(*) from appointments where date = '2026-09-20'")
[ "$COUNT" = "2" ] || { cat "$OUT1" "$OUT2"; fail "expected both racing bookings to be kept, found $COUNT"; }

# Concurrency, part two: a time already holds one client and two sessions race for
# the last place. Session 1 holds its transaction open; session 2 must wait on the
# day's lock and then lose.
psql -X -q -d "$DB" -c "delete from appointments" >/dev/null
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('held', '2026-09-21', '14:00', 60)" >/dev/null
psql -X -q -d "$DB" >"$OUT1" 2>&1 <<SQL &
begin;
insert into appointments (client_name, date, start_time, duration_minutes) values ('first', '2026-09-21', '14:30', 60);
select pg_sleep(1.5);
commit;
SQL
sleep 0.4
psql -X -q -d "$DB" -c "insert into appointments (client_name, date, start_time, duration_minutes) values ('second', '2026-09-21', '14:15', 60)" >"$OUT2" 2>&1 || true
wait
COUNT=$(psql -X -qtA -d "$DB" -c "select count(*) from appointments where date = '2026-09-21'")
grep -q "already has 2 bookings" "$OUT2" || { cat "$OUT1" "$OUT2"; fail "the losing booking did not get the capacity error"; }
[ "$COUNT" = "2" ] || fail "expected exactly 2 bookings, found $COUNT"
echo "concurrency ok: two at once are kept, a third is refused even in a race"
rm -f "$OUT1" "$OUT2"
echo "all database checks passed"
