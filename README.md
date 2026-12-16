# Nakrahh 💅

A phone-first booking app for a small nail salon, plus a virtual nail try-on for its customers.

Built with Next.js, TypeScript and Supabase. Hosted on Vercel.

## What it does

**For the staff**

- One shared calendar that updates live on every phone
- Day, week and month views
- Two clients can share a time, never three, even if two people book at the same second
- Photos, prices and who did the nails, saved on each booking
- Monthly stats and Excel export

**For customers** (`/try-on`, no sign-in)

- Take a photo of your hand and see polish on your own nails
- 71 colours, 24 designs, 7 shapes, 5 lengths
- The photo never leaves the phone

## Run it

You need Node and a free [Supabase](https://supabase.com) project.

1. In the Supabase SQL Editor, run every file in `supabase/migrations/`, oldest first.
2. Under **Authentication**, add your users, then turn off **Allow new users to sign up**.
   Anyone with an account can read every booking, so don't skip this.
3. Start the app:

```sh
cp .env.example .env.local   # add your Supabase URL and publishable key
npm install
npm run dev
```

To add staff, admins and managers, copy `supabase/staff.example.sql` to
`private/staff.sql`, fill in your people, and run it in the SQL Editor.

To deploy, add the same two keys to a Vercel project and run `npx vercel --prod`.

## Test it

```sh
npm test          # booking rules, dates, stats, nail drawing
npm run test:db   # database rules, needs a local Postgres
```

## Where things are

| Folder | What's in it |
| --- | --- |
| `app/` | Pages |
| `components/` | Screens and buttons |
| `lib/` | Booking rules, dates, stats |
| `lib/try-on/` | Nail try-on: hand detection, drawing, colours |
| `supabase/` | Database setup |

## Privacy

Real names, emails and bookings live in `private/`, which git ignores.
Everyone named in this repo is made up.
