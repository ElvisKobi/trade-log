-- Optional cloud backup for Trade Log.
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Each row stores one trade / session / settings object as JSON, so adding
-- a field in the app never needs a database change.

create table if not exists trades   (id text primary key, data jsonb not null, updated_at timestamptz default now());
create table if not exists sessions (id text primary key, data jsonb not null, updated_at timestamptz default now());
create table if not exists settings (id text primary key, data jsonb not null, updated_at timestamptz default now());

-- This is a personal app with no login, so the anon key can read and write.
-- Keep your Vercel URL to yourself. If you later add Supabase Auth,
-- replace these policies with ones that check auth.uid().
alter table trades   enable row level security;
alter table sessions enable row level security;
alter table settings enable row level security;

create policy "anon all trades"   on trades   for all using (true) with check (true);
create policy "anon all sessions" on sessions for all using (true) with check (true);
create policy "anon all settings" on settings for all using (true) with check (true);
