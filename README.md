# Nakrahh

A mobile-first scheduling app for the Nakrahh nail salon. One shared calendar for
two or three staff, kept in sync in real time.

- Open every day, 11:00 AM – 8:00 PM. Day period 11–4, Evening period 4–8.
- Appointments are 30, 60, 90 or 120 minutes and start on any quarter hour.
- A time can hold two clients at once, never three. The database enforces the limit,
  so two people booking at the same moment can never push a time over it.
- A second client is added either way round: **Add another client** in the booking
  form books both together, and the same button on an existing booking adds one to a
  time already taken. The time picker lists busy times under **Already booked**,
  naming who is there. "Earliest available" only ever offers a time nobody has.
- Free time, "Day full" and the calendar markers keep counting one client at a time,
  so a shared time does not make a day look emptier than it is.
- An "Overtime booking" link in the booking form allows a booking to end after 8 PM.
  Overtime never counts towards Day or Evening availability.
- A booking records the client's name, an optional phone number, an optional service
  and an optional cost in rupees.
- Bookings are cancelled, not deleted: a cancelled booking frees its time but stays on
  record under Bookings → Cancelled. Every booking shows who added it ("you" or "@handle",
  from the email before the @), and the Bookings tab can filter by person.
- A booking can be rescheduled or cancelled until the end of the day after it happened.
  Anything older is a closed record and opens read-only.
- **Admins** are exempt from that limit: they can open a booking of any age and change
  every field. Who is an admin is a list of emails in the `admins` table, edited in
  Supabase. A cancelled booking stays a closed record for everyone, admins included.
  On screen the role is called **the boss**, never "admin": the code, the table and
  this file say admin, the app says boss.
- **Done by** is picked from the **nail technicians** list (`nail_technicians` table,
  edited in Supabase). Someone on it does not need a sign-in. Everyone is shown
  by name. A new booking starts on the person booking it if they are a
  technician; otherwise nobody is picked.
- **Weekly off**: an admin or a **manager** (`managers` table, edited in Supabase,
  like admins) opens a day from today on and taps **Mark as weekly off**. Only that
  one date is marked; nothing repeats. The day shows as "Weekly off" everywhere, and
  bookings are still allowed: the booking form just says the day is marked as weekly
  off. **Remove weekly off** undoes it. A manager has no other admin powers.
- The time picker shows each already-booked stretch as one row at the same time as the
  client there; **Other start times** opens the rest of that stretch.
- On the Bookings screen each row has a three-dot button: see everything written down,
  reschedule, or cancel.
- Insights → **Export to Excel** writes every booking between two chosen dates to an
  `.xlsx` file, cancelled ones included.
- Daily, Weekly and Monthly views, a Bookings screen (today's list, the past log, and a quiet line of numbers computed in the browser from the same appointments), and email/password sign-in.

Built with Next.js (App Router, TypeScript), Supabase (Postgres, Auth, Realtime)
and deployed on Vercel.

## Nail Try-On

`/try-on` is a separate, public screen for customers. They photograph one hand,
check where their five nails are, and try colours, finishes and designs on their
own nails before anything is painted. Open it from **Bookings → Nail try-on**
(it opens in its own tab, so a customer holding the phone cannot press back into
the salon's bookings).

- **The photo never leaves the phone.** It is not uploaded, not stored, and not
  in the database. Refreshing the page loses it, which is the point.
- No sign-in, no accounts, no booking, no payment.
- Everything is drawn in the browser, so changing a colour is instant and costs
  nothing to run.
- The hand detector runs on the photo first. If it finds a hand the five nails are
  placed on it; if it looks and there is no hand, the screen says so and offers
  another photo rather than dropping nails onto a picture of something else.
  **Place the nails myself** is always there either way, and if the detector
  cannot load at all the nails simply appear ready to drag.
- Placing them is one gesture and two controls: **drag** a nail to move it, a
  **size** slider, and two buttons to **turn**. Nothing asks anyone to aim at the
  corner of a nail. Changes affect all five unless one nail has been tapped.
- **Pinch to zoom** on any screen, up to five times in, to look closely at a
  single nail. Two fingers move the photo around, two quick taps zoom in or back
  out, and a **Fit** button appears once it is zoomed.
- When the detector finds a hand, all five nails are sized from one measure of
  that hand rather than from each finger separately, so they come out as a set:
  thumb biggest, little finger smallest, all in proportion.
- Tap one nail to change just that nail; **Apply to all** puts it on the rest.
- The catalog: **71 colours** in 12 families, **24 designs** in 5 groups, 6 finishes,
  **7 shapes** (square to stiletto) and **5 lengths**. Long and Extra draw the nail
  past the fingertip, which is how an extension is previewed. Every list opens on a
  family rather than one endless row.
- **Save image** hands the picture to the phone's share sheet, where "Save
  Image" puts it in the camera roll.

| Path | What lives there |
| --- | --- |
| `lib/try-on/geometry.ts` | Where a nail is and what shape it is; the four grips |
| `lib/try-on/nail-state.ts` | The five nails and every move that may change them |
| `lib/try-on/renderer/` | The one renderer used by the preview, the saved picture and the swatches |
| `lib/try-on/catalog/` | Colours, finishes, designs and looks, as plain lists |
| `lib/try-on/image.ts` | Reading a photo, turning it the right way up, shrinking it |
| `lib/try-on/hand-detection.ts` | The optional hand detector, which may fail freely |
| `components/try-on/` | The four screens: photo, placement, try-on, result |

To add a colour, a look or a shape, add one line to the matching file in
`lib/try-on/catalog/`. A new design needs that line plus a case in
`lib/try-on/renderer/designs.ts`. There is no stock, no availability and no admin
screen: everything listed is available.

## What is private

This repository is public. These stay on your own computer, and `.gitignore`
keeps them out:

| Path | What it holds |
| --- | --- |
| `private/` | Real staff names and emails, real client bookings |
| `.env.local` | The Supabase URL and key |
| `.vercel/` | Which Vercel project this deploys to |

Every name, email and booking in the code, the tests and
`supabase/staff.example.sql` is made up.

## 1. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run each file in `supabase/migrations/`, oldest first:
   `20260913000000_appointments.sql` creates the `appointments` table, the
   overlap and hours rules, Row Level Security policies, and turns on Realtime;
   `20260914000000_overtime.sql` lets a booking run past 8 PM (until midnight);
   `20260915000000_creator_and_cancel.sql` records who added each booking and lets
   bookings be cancelled instead of deleted; `20260916000000_amount.sql` adds an
   optional cost in rupees; `20260917000000_phone.sql` adds an optional phone
   number; `20260918000000_shared_bookings.sql` replaces the flat no-overlap rule
   with the two-clients-at-once limit; `20260919000000_admins.sql` adds the list of
   emails allowed to change a booking of any age; `20260920000000_served_by.sql`
   copies the sign-in accounts into `salon_users` and records who did each
   appointment; `20260921000000_booking_photos.sql` creates the private
   `booking-photos` bucket and the list of what is in it;
   `20260922000000_technicians_and_weekly_off.sql` adds the nail technicians
   list, the managers list and the weekly off days. Run only the files you haven't run yet.

   Or, with the Supabase CLI:

   ```sh
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

3. Add the salon's users under **Authentication → Users → Add user**. Tick
   *Auto Confirm User* and set a password for each. Then turn off
   **Allow new users to sign up** under **Authentication → Sign In / Providers**.
   **Do not skip this.** Anyone with an account can read every booking, so leaving
   sign-up on lets strangers in.

4. To make someone an admin, open **Table Editor → admins → Insert row** and type
   their sign-in email (capitals and stray spaces are tidied up for you). Delete the
   row to take it away. The app notices it the next time they open the app. The list
   is readable to signed-in staff and can only be changed here, never from the app.

5. To change who appears under **Done by**, open **Table Editor → nail_technicians**.
   Someone with a sign-in: insert a row with their email and their name.
   Someone without one: leave the email empty and type a name. Delete a row to take
   someone off the list; bookings they already did keep their name.

6. Copy the **Project URL** and the **publishable** key from
   **Project Settings → API Keys**.

### Optional: add the staff in one go

Copy `supabase/staff.example.sql` to `private/staff.sql`, put the real names and
emails in the copy, and run the copy in the SQL Editor.

## 2. Run locally

```sh
cp .env.example .env.local   # then paste your URL and key
npm install
npm run dev
```

Open <http://localhost:3000> and sign in with one of the users you created.

## 3. Deploy to Vercel

1. Run `npx vercel` from this folder and follow the prompts (no git needed), or
   import the project in the Vercel dashboard.
2. In the Vercel project, add two environment variables (Settings → Environment
   Variables) for Production and Preview:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | your Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your publishable (or legacy anon) key |

3. Deploy. No other configuration is needed. Nothing privileged is used: the
   browser only ever holds the publishable key, and Row Level Security keeps
   signed-out visitors away from the data.

## Visitor counts

The Vercel dashboard's **Analytics** tab shows visits and page views. It is
Vercel's free page-view counter (`@vercel/analytics`), added in `app/layout.tsx`;
it stores no personal data and needs no configuration.

## Tests

```sh
npm test         # scheduling, dates, analytics, and the nail geometry and rendering rules
npm run test:db  # applies the migrations to a throwaway local Postgres and races bookings for the last place
```

`npm run test:db` needs a local Postgres you can reach with `psql`. It creates
and drops its own database.

## How it fits together

| Path | What lives there |
| --- | --- |
| `lib/scheduling.ts` | Every scheduling rule: hours, durations, quarter-hour grid, how many clients a minute may hold, earliest slot, Day/Evening availability, fully-booked checks |
| `lib/dates.ts` | Calendar dates as `YYYY-MM-DD` strings in local time, week and month helpers |
| `lib/analytics.ts` | Booking counts vs the previous period, busiest day and hours, top service, returning clients |
| `lib/export.ts` | The spreadsheet's columns and rows, and handing the file to the browser |
| `lib/xlsx.ts` | A dependency-free `.xlsx` writer: one sheet, packed into a ZIP by hand |
| `lib/appointments.ts` | The appointment record, database mapping, create/update/delete, conflict error mapping, the one-day edit window and the admin exemption |
| `lib/useCurrentUser.ts` | Who is signed in, and whether they are in the `admins` table |
| `lib/salon-users.ts` | The people a booking can be marked as done by, read from `salon_users` |
| `lib/photos.ts` | Shrinking a photo on the phone, and the two-per-booking and file-size limits that keep Storage inside the free plan |
| `lib/stats.ts` | The owner's month in numbers, counted only up to today: earnings day by day, regulars, who did the work, two-at-once |
| `lib/useAppointments.ts` | Loads appointments for a date range and keeps them current over Supabase Realtime |
| `components/schedule/` | Schedule screen, Daily/Weekly/Monthly views, appointment sheet |
| `components/bookings/` | Bookings screen: upcoming, past and cancelled lists, filters by person, insights, and the admin-only Stats sheet |
| `proxy.ts` | Refreshes the session and sends signed-out visitors to `/login`, except on the public `/try-on` |
| `supabase/migrations/` | The database schema |

The database is the source of truth for how many clients a minute may hold: a
trigger counts the live bookings covering it and refuses a third, taking a lock
on the day first so two bookings written at the same moment are counted against
each other. `CAPACITY` in `lib/scheduling.ts` and `appointment_capacity()` in the
migration are the two places the number 2 is written down. The app applies the
same rule up front so the form only offers times that fit, and shows a clear
message and refreshed availability if it loses a race.

The edit window and the admin exemption work the other way round: the database
lets any signed-in salon user change any booking, and the app is what holds
everyone except admins to the one-day limit. It is a house rule among colleagues
who all have full access anyway, not a wall.
