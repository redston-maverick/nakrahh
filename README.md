# Nakrahh 💅

A phone-first booking app for the Nakrahh nail salon, plus a virtual nail try-on for its customers.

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

```sh
cp .env.example .env.local   # add your Supabase URL and key
npm install
npm run dev
```

First time? Set up the [database](supabase/README.md) first.

## Privacy

Real names, emails and bookings live in `private/`, which git ignores.
Everyone named in this repo is made up.
