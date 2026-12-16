# Database setup

1. Create a free [Supabase](https://supabase.com) project.
2. In the SQL Editor, run every file in `migrations/`, oldest first.
3. Under **Authentication**, add your users, then turn off **Allow new users to sign up**.
   Anyone with an account can read every booking, so don't skip this.
4. To add staff, admins and managers, copy `staff.example.sql` to `private/staff.sql`
   in the main folder, fill in your people, and run it in the SQL Editor.

`npm run test:db` checks the database rules. It needs a local Postgres.
