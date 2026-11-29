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

-- Newer Supabase projects may not expose new tables to the API by default.
-- These grants let the app's publishable (anon) key reach the three tables.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on trades, sessions, settings to anon, authenticated;

-- Easy-to-read view of your trades, one column per field.
-- In Supabase: Table Editor -> trades_readable (or select * from trades_readable).
create or replace view trades_readable with (security_invoker = true) as
select
  data->>'date'          as date,
  data->>'time'          as time,
  data->>'index'         as instrument,
  data->>'setup'         as setup,
  data->>'side'          as side,
  data->>'status'        as status,
  (data->>'size')::text  as size,
  data->>'entry'         as entry,
  data->>'sl'            as stop,
  data->>'tp'            as target,
  data->>'plannedR'      as planned_r,
  data->>'riskAtSl'      as risk_at_stop,
  data->>'exit'          as exit,
  (nullif(data->>'pnl',''))::numeric as pnl,
  data->>'emotionBefore' as feeling_before,
  data->>'emotionAfter'  as feeling_after,
  data->>'mistake'       as mistake,
  data->>'inWindow'      as in_window,
  data->>'allRules'      as all_rules_followed,
  data->>'notes'         as notes,
  updated_at,
  coalesce((data->>'demo')::boolean, false) as demo
from trades
order by data->>'openedAt' desc;
