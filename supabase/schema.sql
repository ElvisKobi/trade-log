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

-- ---------- Chart screenshots (Dec 2026 update) ----------
-- Images go in Supabase Storage (bucket "screenshots"), not the database.
-- This table maps each image to its trade: one trade -> many screenshots.
-- Deleting a trade cascades to these rows; the app removes the FILES first.
create table if not exists screenshots (
  id uuid primary key default gen_random_uuid(),
  trade_id text not null references trades(id) on delete cascade,
  kind text not null default 'other',          -- entry | exit | other
  path text not null unique,                   -- file path inside the bucket
  created_at timestamptz default now()
);
create index if not exists screenshots_trade_idx on screenshots(trade_id);
alter table screenshots enable row level security;
create policy "anon all screenshots" on screenshots for all using (true) with check (true);
grant select, insert, update, delete on screenshots to anon, authenticated;

-- Private bucket: images are shown through short-lived signed links.
insert into storage.buckets (id, name, public) values ('screenshots', 'screenshots', false)
on conflict (id) do nothing;
create policy "anon read screenshots"   on storage.objects for select to anon, authenticated using (bucket_id = 'screenshots');
create policy "anon upload screenshots" on storage.objects for insert to anon, authenticated with check (bucket_id = 'screenshots');
create policy "anon delete screenshots" on storage.objects for delete to anon, authenticated using (bucket_id = 'screenshots');

-- ---------- MT5 auto-import (Phase 2) ----------
-- Filled by the TradeSync robot in MT5: one row per CLOSED position.
-- position_id (MT5's position ticket) is the key, so a trade can never be
-- saved twice: the robot's repeat sends are simply ignored.
create table if not exists mt5_positions (
  position_id bigint primary key,
  account     bigint,
  server      text,
  is_demo     boolean,
  symbol      text not null,
  side        text not null,              -- Buy | Sell
  volume      numeric,
  open_time   timestamptz,                -- UTC
  close_time  timestamptz,                -- UTC
  open_price  numeric,
  close_price numeric,
  original_sl numeric,                    -- stop when the trade opened
  final_sl    numeric,                    -- stop when it closed (moved stops)
  tp          numeric,                    -- first take profit set (v1.2: also when dragged on after entry)
  final_tp    numeric,                    -- take profit when it closed (TradeSync v1.2)
  profit      numeric,
  commission  numeric,
  swap        numeric,
  net         numeric,                    -- profit + commission + swap
  mfe_price   numeric,                    -- best price for you while open
  mae_price   numeric,                    -- worst price against you while open
  close_reason text,                      -- sl | tp | manual | stopout
  created_at  timestamptz default now()
);
alter table mt5_positions enable row level security;
create policy "anon all mt5_positions" on mt5_positions for all using (true) with check (true);
grant select, insert, update, delete on mt5_positions to anon, authenticated;

-- v23: TradeSync v1.2 sends the final take profit (safe to run again)
alter table public.mt5_positions add column if not exists final_tp numeric;
