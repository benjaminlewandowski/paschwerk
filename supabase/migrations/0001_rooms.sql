create table public.rooms (
  code text primary key,
  rev integer not null,
  host_id text not null,
  members jsonb not null,
  game jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index rooms_updated_at_idx on public.rooms (updated_at);

-- RLS ohne Policies: Browser kommen nicht an die Tabelle, nur der Nuxt-Server mit Secret Key.
alter table public.rooms enable row level security;
revoke all on public.rooms from anon, authenticated;
grant select, insert, update, delete on public.rooms to service_role;

-- Aufräumen, optional. Vorher die Erweiterung pg_cron im Dashboard aktivieren:
-- select cron.schedule('alte-raeume', '0 4 * * *',
--   $$delete from public.rooms where updated_at < now() - interval '7 days'$$);
