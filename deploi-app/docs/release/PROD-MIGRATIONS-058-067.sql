-- =============================================================================================================
-- PROD-MIGRATIONS-058-067.sql  --  deploi-prod ONLY. Generated from supabase/migrations (do not edit by hand).
--
-- WHAT IT DOES: applies migrations 058..067 exactly as scripts/migrate.ts would, in ONE transaction, and records
-- each file name in _migrations (same names migrate.ts stores: the file name including .sql).
--   20261107000058_autonomy_events.sql
--   20261107000059_owner_crew_updates.sql
--   20261107000060_connections_crm_buildium.sql
--   20261107000061_agent_packs.sql
--   20261107000062_pack_crew_roster.sql
--   20261107000063_autonomy_on_connect.sql
--   20261107000064_app_redesign.sql
--   20261122000065_phone_agents.sql
--   20261122000066_pricing_metering.sql
--   20261129000067_regulated_industries.sql
-- All 10 files are additive (new tables, columns, policies, check-list extensions) except:
--   062  copies pack_crew_members into crew_members and repoints pack_work_orders.crew_member_id
--   066  reprices plan rows starter/growth/pro, retires office_starter/commerce_operations/business_workforce
--        (old values saved in plan_changes first), adds plans solo/team/business
-- No statement needs to run outside a transaction (no CREATE INDEX CONCURRENTLY, ALTER TYPE ADD VALUE, VACUUM).
--
-- BEFORE YOU RUN:
--   1. Make sure the SQL editor is connected to the deploi-prod project (check the project name top-left).
--   2. Take a backup: Supabase -> Database -> Backups (or note the current time if Point-in-Time Recovery is on).
--   3. Run PART 0 alone (select it, Run). Expect has_057 = true and none_of_058_067 = true.
-- RUN: select PART 1 (from "begin;" to "commit;") and Run. If anything fails the whole transaction is rolled back
--   and nothing changes; the guard at the top of PART 1 also refuses to run if PART 0's expectations are not met.
-- VERIFY: run PART 2. Every boolean must be true and migrations_recorded must be 10.
-- ROLLBACK: prefer promoting the previous Vercel production deployment (schema is additive and stays);
--   PROD-MIGRATIONS-058-067-ROLLBACK.sql is only for a migration that is itself broken.
-- =============================================================================================================

-- ------------------------------------------------------------------------------------------------ PART 0 (read only)
select name, applied_at from _migrations order by name desc limit 15;

select
  exists (select 1 from _migrations where name = '20261106000057_operations.sql') as has_057,
  not exists (select 1 from _migrations where name in (
  '20261107000058_autonomy_events.sql',  '20261107000059_owner_crew_updates.sql',  '20261107000060_connections_crm_buildium.sql',  '20261107000061_agent_packs.sql',  '20261107000062_pack_crew_roster.sql',  '20261107000063_autonomy_on_connect.sql',  '20261107000064_app_redesign.sql',  '20261122000065_phone_agents.sql',  '20261122000066_pricing_metering.sql',  '20261129000067_regulated_industries.sql'
  )) as none_of_058_067;

-- ------------------------------------------------------------------------------------------------ PART 1 (one transaction)
begin;

do $guard$ begin
  if not exists (select 1 from _migrations where name = '20261106000057_operations.sql') then
    raise exception 'refusing: 20261106000057_operations.sql is not applied on this database';
  end if;
  if exists (select 1 from _migrations where name in (
  '20261107000058_autonomy_events.sql',  '20261107000059_owner_crew_updates.sql',  '20261107000060_connections_crm_buildium.sql',  '20261107000061_agent_packs.sql',  '20261107000062_pack_crew_roster.sql',  '20261107000063_autonomy_on_connect.sql',  '20261107000064_app_redesign.sql',  '20261122000065_phone_agents.sql',  '20261122000066_pricing_metering.sql',  '20261129000067_regulated_industries.sql'
  )) then
    raise exception 'refusing: some of 058..067 are already applied (see PART 0)';
  end if;
end $guard$;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000058_autonomy_events.sql (verbatim)
-- =============================================================================
-- Autonomy, events and undo (launch workstream W1):
--   1. org_action_modes  the owner's setting per action type: 'act_and_tell' (default when no row) or
--                        'ask_first' (lib/autonomy). Every change is audited.
--   2. agent_events      every trigger (Shopify webhook, mail, CRM/QuickBooks/Buildium change, crew reply, the
--                        15-minute sweep) as one row, deduplicated by (source, organization, external id); a
--                        duplicate delivery only bumps the counter. Handler outcomes are recorded per agent.
--   3. agent_loops       one row per problem an agent is working on (the agent loop, lib/events/loop.ts):
--                        who owns it, the mode, the exact action shown to the owner, approval, reminders,
--                        escalation, attempts and the case that carries it. One open loop per problem.
--   4. undo_tokens       single-use, expiring undo links (/undo/<token>); only the SHA-256 of the token is kept.
-- Same RLS model as the rest: members read their own organization's rows, staff read all, every write goes
-- through server functions (service role). The undo token hash is never readable by user roles.
-- Rollback: supabase/rollback/20261107000058_autonomy_events.down.sql
-- =============================================================================

-- ---------------------------------------------------------------- 1. autonomy modes
create table if not exists org_action_modes (
  org_id uuid not null references agencies(id) on delete cascade,
  action_type text not null check (action_type ~ '^[a-z][a-z0-9_.]{1,63}$'),
  mode text not null check (mode in ('act_and_tell', 'ask_first')),
  updated_by text not null check (length(updated_by) between 1 and 160),
  updated_at timestamptz not null default now(),
  primary key (org_id, action_type)
);

-- ---------------------------------------------------------------- 2. events
create table if not exists agent_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  source text not null check (source in ('shopify', 'outlook', 'calendar', 'crm', 'quickbooks', 'buildium', 'mailbox', 'sweep', 'crew', 'manual')),
  type text not null check (type ~ '^[a-z][a-z0-9_./:-]{0,79}$'),
  external_id text not null check (length(external_id) between 1 and 300),
  occurred_at timestamptz not null default now(),
  received_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  -- routed: jobs queued for its handlers; no_handlers: nobody listens to the type; refused: the organization stopped its agents
  status text not null default 'routed' check (status in ('routed', 'no_handlers', 'refused')),
  handlers text[] not null default '{}',
  -- per agent key: { status: running|succeeded|failed, attempts, error, at }
  outcomes jsonb not null default '{}'::jsonb,
  duplicates int not null default 0 check (duplicates >= 0),
  last_duplicate_at timestamptz,
  unique (source, org_id, external_id)
);
create index if not exists agent_events_org_recent on agent_events (org_id, received_at desc);

-- ---------------------------------------------------------------- 3. agent loops
create table if not exists agent_loops (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  case_id uuid references cases(id) on delete cascade,
  agent_key text not null check (length(agent_key) between 1 and 120),
  agent_name text not null default '' check (length(agent_name) <= 160),
  action_type text not null check (length(action_type) between 1 and 64),
  problem_key text not null check (length(problem_key) between 1 and 300),
  mode text not null default 'act_and_tell' check (mode in ('act_and_tell', 'ask_first')),
  state text not null default 'acting' check (state in ('acting', 'awaiting_owner', 'approved', 'blocked', 'done', 'rejected', 'cleared', 'failed')),
  -- exactly what the owner is shown (title, what happened, what the agent will do or did)
  action jsonb not null default '{}'::jsonb,
  asked_at timestamptz,
  reminded_at timestamptz,
  escalated_at timestamptz,
  decided_by text check (length(decided_by) <= 160),
  decided_at timestamptz,
  attempts int not null default 0 check (attempts >= 0),
  last_error text check (length(last_error) <= 1000),
  next_retry_at timestamptz,
  undo_token_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- one open loop per problem: a second agent (or a second run) finds it and stops
create unique index if not exists agent_loops_one_open on agent_loops (org_id, problem_key) where state in ('acting', 'awaiting_owner', 'approved', 'blocked');
create index if not exists agent_loops_case on agent_loops (case_id);
create index if not exists agent_loops_org_recent on agent_loops (org_id, updated_at desc);

-- ---------------------------------------------------------------- 4. undo tokens
create table if not exists undo_tokens (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind ~ '^[a-z][a-z0-9_.:-]{1,63}$'),
  payload jsonb not null default '{}'::jsonb,
  summary text not null default '' check (length(summary) <= 500),
  case_id uuid references cases(id) on delete set null,
  agent_key text check (length(agent_key) <= 120),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by text check (length(used_by) <= 160),
  result jsonb
);
create index if not exists undo_tokens_org on undo_tokens (org_id, created_at desc);

-- ---------------------------------------------------------------- RLS
do $$ declare t text; begin
  foreach t in array array['org_action_modes', 'agent_events', 'agent_loops', 'undo_tokens'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
-- the undo token hash is a bearer secret's fingerprint: server only
revoke select on undo_tokens from authenticated;
grant select (id, org_id, kind, payload, summary, case_id, agent_key, created_at, expires_at, used_at, used_by, result) on undo_tokens to authenticated;
insert into _migrations (name) values ('20261107000058_autonomy_events.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000059_owner_crew_updates.sql (verbatim)
-- =============================================================================
-- Owner and crew updates (lib/notify):
--   1. notify_preferences  per person in the organization: which channels an update uses (email on by default,
--                          text and voice note off), the phone number for text/voice, and a daily digest option
--   2. owner_updates       every update an agent sent the owner (one row per update, recipient and channel):
--                          one update per (organization, dedupe key); status sent / held / failed / queued
--   3. notify_outbox       text messages and voice notes. With NOTIFY_SMS_PROVIDER=simulated (the default) the
--                          message is stored here and nothing leaves Deploi (docs/NOTIFY-CHANNELS.md)
--   4. crew_members        the business's own crew (packers, warehouse, field crew): name, role, email, phone
--   5. crew_jobs           jobs given to a crew member for a day: address, details, photos, status
--   6. crew_messages       every message to and from a crew member (job lists out, "done" replies in)
--   7. crew_job_links      one-time "mark done" links in a crew message (the token is signed, never stored)
--   8. morning_reports     one morning report per organization per day
-- Same RLS model as the rest: members read their own organization's rows, staff read all, every write goes
-- through server functions (service role).
-- Rollback: supabase/rollback/20261107000059_owner_crew_updates.down.sql
-- =============================================================================

-- ---------------------------------------------------------------- 1. preferences
create table if not exists notify_preferences (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  email_on boolean not null default true,
  text_on boolean not null default false,
  voice_on boolean not null default false,
  -- E.164, for text messages and voice notes
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- 'daily': routine updates wait for the morning report; updates that need the owner still go at once
  digest text not null default 'off' check (digest in ('off', 'daily')),
  updated_at timestamptz not null default now(),
  unique (org_id, profile_id)
);

-- ---------------------------------------------------------------- 2. owner updates
create table if not exists owner_updates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  kind text not null default 'update' check (kind in ('update', 'action_needed')),
  agent_key text not null check (length(agent_key) between 1 and 80),
  agent_name text not null check (length(agent_name) between 1 and 120),
  case_ref text check (length(case_ref) <= 40),
  headline text not null check (length(headline) between 1 and 300),
  severity text not null default 'info' check (severity in ('info', 'action', 'warning')),
  -- { whatHappened, whatIDid[], proof[], detailsPath, hasUndo }
  content jsonb not null default '{}'::jsonb,
  recipient_profile_id uuid,
  -- the address or phone number it went to
  recipient text check (length(recipient) <= 320),
  channel text not null check (channel in ('email', 'text', 'voice', 'digest')),
  status text not null check (status in ('sent', 'held', 'failed', 'queued', 'skipped')),
  status_reason text check (length(status_reason) <= 500),
  system_email_id uuid,
  outbox_id uuid,
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key, channel, recipient)
);
create index if not exists owner_updates_org_recent on owner_updates (org_id, created_at desc);

-- ---------------------------------------------------------------- 3. text and voice outbox
create table if not exists notify_outbox (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  audience text not null check (audience in ('owner', 'crew')),
  -- the profile (owner) or crew member it is for
  recipient_ref uuid,
  to_phone text not null check (to_phone ~ '^\+[1-9][0-9]{6,14}$'),
  channel text not null check (channel in ('text', 'voice')),
  provider text not null default 'simulated' check (provider ~ '^[a-z][a-z0-9_]{1,30}$'),
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  body text not null check (length(body) <= 4000),
  -- a voice note: what the voice says, word for word
  transcript text check (length(transcript) <= 6000),
  status text not null check (status in ('simulated', 'held', 'sent', 'failed')),
  status_reason text check (length(status_reason) <= 500),
  provider_message_id text check (length(provider_message_id) <= 120),
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key, channel)
);
create index if not exists notify_outbox_org_recent on notify_outbox (org_id, created_at desc);

-- ---------------------------------------------------------------- 4. crew
create table if not exists crew_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  role text not null default 'other' check (role in ('packer', 'warehouse', 'field', 'other')),
  email text check (email is null or (length(email) <= 320 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  channels text[] not null default array['email']::text[] check (channels <@ array['email', 'text']::text[]),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crew_members_org on crew_members (org_id, active, name);

create table if not exists crew_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  job_ref text not null check (length(job_ref) between 1 and 60),
  crew_member_id uuid references crew_members(id) on delete set null,
  job_date date not null default current_date,
  address text check (length(address) <= 500),
  details text check (length(details) <= 4000),
  photos text[] not null default '{}'::text[] check (cardinality(photos) <= 20),
  status text not null default 'scheduled' check (status in ('scheduled', 'sent', 'in_progress', 'done', 'cancelled')),
  -- which agent (and case) gave the job
  source_agent text check (length(source_agent) <= 80),
  source_case_ref text check (length(source_case_ref) <= 40),
  done_at timestamptz,
  done_via text check (done_via in ('link', 'reply', 'owner')),
  -- what the crew member was last told (to say what changed since)
  last_sent jsonb,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, job_ref)
);
create index if not exists crew_jobs_day on crew_jobs (org_id, job_date, crew_member_id);

create table if not exists crew_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  crew_member_id uuid references crew_members(id) on delete set null,
  direction text not null default 'out' check (direction in ('out', 'in')),
  channel text not null check (channel in ('email', 'text')),
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  job_refs text[] not null default '{}'::text[],
  subject text check (length(subject) <= 300),
  body text not null check (length(body) <= 8000),
  status text not null check (status in ('sent', 'held', 'failed', 'simulated', 'received', 'skipped')),
  status_reason text check (length(status_reason) <= 500),
  system_email_id uuid,
  outbox_id uuid,
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key, channel, direction)
);
create index if not exists crew_messages_member on crew_messages (org_id, crew_member_id, created_at desc);

create table if not exists crew_job_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  job_id uuid not null references crew_jobs(id) on delete cascade,
  crew_member_id uuid references crew_members(id) on delete set null,
  message_key text check (length(message_key) <= 200),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists crew_job_links_job on crew_job_links (job_id);

-- ---------------------------------------------------------------- 8. morning reports
create table if not exists morning_reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  report_date date not null,
  period_start timestamptz not null,
  status text not null default 'prepared' check (status in ('prepared', 'sent', 'held', 'failed', 'skipped')),
  status_reason text check (length(status_reason) <= 500),
  facts jsonb not null default '{}'::jsonb,
  sent_to_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, report_date)
);

-- ---------------------------------------------------------------- RLS
do $$ declare t text; begin
  foreach t in array array['notify_preferences', 'owner_updates', 'notify_outbox', 'crew_members', 'crew_jobs', 'crew_messages', 'crew_job_links', 'morning_reports'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
insert into _migrations (name) values ('20261107000059_owner_crew_updates.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000060_connections_crm_buildium.sql (verbatim)
-- =============================================================================
-- Connections for the launch build (workstream W3): Salesforce, Pipedrive and Zoho CRM (OAuth 2.0), Buildium
-- (API key), Outlook calendar on the connected Microsoft 365 account, and change detection for all of them.
--  * office_connections / office_oauth_states accept the new providers (lists EXTENDED, never redefined).
--  * office_connections.api_base: the provider host a connection is bound to (Salesforce instance URL, Pipedrive
--    company domain, Zoho data-center API domain, Buildium production or sandbox). Checked again in code against
--    the approved hosts before every request; never taken from a request.
--  * connection_health / connection_health_state accept the new integration keys.
--  * email_oauth_states.want_calendar: a Microsoft 365 connection asked for mail AND calendar.
--  * connection_sync_cursors: where each change poll / delta query stopped (one row per connection and stream).
--  * connection_events: one row per provider change turned into an agent event, so the same change is never
--    handed to the agents twice. Ids and times only: no names, addresses or message content.
-- Same RLS model as the rest of the platform: members read their organization's rows, staff read all, every
-- write is server code (service role). Tokens and API keys stay in office_credentials / email_credentials (encrypted).
-- Rollback: supabase/rollback/20261107000060_connections_crm_buildium.down.sql
-- =============================================================================

create or replace function pg_temp.extend_in_check(t text, c text, col text, val text) returns void language plpgsql as $$
declare def text; vals text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = t::regclass and conname = c;
  if def is null then raise exception 'constraint %.% is missing', t, c; end if;
  if position(quote_literal(val) in def) > 0 then return; end if;
  vals := substring(def from 'ARRAY\[(.*)\]');
  if vals is null then raise exception 'constraint %.% is not a value list: %', t, c, def; end if;
  execute format('alter table %I drop constraint %I', t, c);
  execute format('alter table %I add constraint %I check (%I = any (array[%s, %L::text]))', t, c, col, vals, val);
end $$;

do $$ declare p text; begin
  foreach p in array array['salesforce', 'pipedrive', 'zoho_crm', 'buildium'] loop
    perform pg_temp.extend_in_check('office_connections', 'office_connections_provider_check', 'provider', p);
    perform pg_temp.extend_in_check('connection_health', 'connection_health_integration_check', 'integration', p);
    perform pg_temp.extend_in_check('connection_health_state', 'connection_health_state_integration_check', 'integration', p);
  end loop;
  -- Buildium connects with an API key, never through OAuth
  foreach p in array array['salesforce', 'pipedrive', 'zoho_crm'] loop
    perform pg_temp.extend_in_check('office_oauth_states', 'office_oauth_states_provider_check', 'provider', p);
  end loop;
end $$;

alter table office_connections add column if not exists api_base text
  check (api_base is null or api_base ~ '^https://[a-z0-9]([a-z0-9.-]{0,200}[a-z0-9])?$');

alter table email_oauth_states add column if not exists want_calendar boolean not null default false;

create table if not exists connection_sync_cursors (
  org_id uuid not null references agencies(id) on delete cascade,
  -- an office connection or an email account (two tables), so no foreign key; rows go with their organization
  connection_id uuid not null,
  -- e.g. 'crm.contacts', 'buildium.workorders', 'outlook.calendar', 'quickbooks.cdc'
  stream text not null check (stream ~ '^[a-z][a-z0-9_.]{1,60}$'),
  -- the provider's own position: a timestamp, a delta link or a page token (never a credential)
  sync_position text check (length(sync_position) <= 4000),
  last_polled_at timestamptz,
  last_changes int not null default 0 check (last_changes >= 0),
  last_error_code text check (last_error_code is null or last_error_code ~ '^[a-z][a-z0-9_]{0,40}$'),
  updated_at timestamptz not null default now(),
  primary key (connection_id, stream)
);
create index if not exists connection_sync_cursors_org on connection_sync_cursors (org_id);

create table if not exists connection_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  source text not null check (source in ('outlook', 'calendar', 'crm', 'quickbooks', 'buildium', 'mailbox')),
  type text not null check (type ~ '^[a-z][a-z0-9_.]{1,60}$'),
  -- the provider's id of the change (record id + version, message id): the dedupe key
  external_id text not null check (length(external_id) between 1 and 400),
  connection_id uuid,
  occurred_at timestamptz not null,
  handlers int not null default 0 check (handlers >= 0),
  created_at timestamptz not null default now(),
  unique (org_id, source, external_id)
);
create index if not exists connection_events_org on connection_events (org_id, created_at desc);

do $$ declare t text; begin
  foreach t in array array['connection_sync_cursors', 'connection_events'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
insert into _migrations (name) values ('20261107000060_connections_crm_buildium.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000061_agent_packs.sql (verbatim)
-- =============================================================================
-- Agent packs (lib/packs): one autonomous workforce per business type, on rules and templates only.
--   pack_settings            the business type chosen at setup, the packs it turns on, and per-pack settings
--   pack_activity            what each pack agent did (one row per agent and problem: detect -> act -> verify -> proof)
--   pack_leads               new leads from email (Zillow, Apartments.com, Zumper, website forms, CRM), any pack
--   pack_messages            every outgoing message a pack agent sent or refused (with its content policy check)
--   pack_appointments        quote visits, tours and showings booked on the calendar
--   pack_crew_members        the business's own field crew (home services, office crew updates)
--   pack_work_orders         home-services jobs: quote, schedule, dispatch, done, invoiced, paid, review asked
--   leasing_companies        managing companies a leasing agent bills
--   leasing_properties       properties and their commission rule (percent of rent or flat)
--   leasing_listings         units on offer (shown by stated criteria only: fair housing)
--   leasing_placements       move-ins: tenant, unit, move-in date, rent, commission
--   leasing_invoices         one commission invoice per property and batch of move-ins
--   leasing_payments         payments received against a commission invoice (partial or full)
--   pm_vendors               property-management vendors and their trades
--   pm_maintenance_requests  maintenance requests from tenant email or the property system
--   pack_synthetic_state     the synthetic providers used in tests and demos; server only
-- Same RLS model as the rest: members read their own organization's rows, staff read all, every write goes
-- through server code (service role). The synthetic provider state is server only (deny-all).
-- Rollback: supabase/rollback/20261107000061_agent_packs.down.sql
-- =============================================================================

create table if not exists pack_settings (
  org_id uuid primary key references agencies(id) on delete cascade,
  business_type text not null check (business_type in ('store', 'home_services', 'leasing_agent', 'real_estate_agent', 'property_manager', 'office')),
  packs text[] not null default '{}',
  -- home services: the trade the reply templates are written for
  trade text check (trade in ('construction', 'hvac', 'roofing', 'landscaping', 'cleaning', 'general')),
  settings jsonb not null default '{}'::jsonb,
  updated_by text check (length(updated_by) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists pack_activity (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  pack text not null check (pack in ('commerce', 'home_services', 'leasing', 'real_estate', 'property_management', 'office')),
  agent_key text not null check (length(agent_key) between 2 and 80),
  problem_key text not null check (length(problem_key) between 1 and 300),
  status text not null check (status in ('done', 'not_verified', 'waiting_for_owner', 'failed', 'blocked')),
  mode text check (mode in ('act_and_tell', 'ask_first')),
  title text not null default '' check (length(title) <= 300),
  what_happened text not null default '' check (length(what_happened) <= 2000),
  what_i_did jsonb not null default '[]'::jsonb,
  proof jsonb not null default '[]'::jsonb,
  error text check (length(error) <= 1000),
  runs int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, agent_key, problem_key)
);
create index if not exists pack_activity_org_recent on pack_activity (org_id, pack, updated_at desc);

create table if not exists pack_leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  pack text not null check (pack in ('home_services', 'leasing', 'real_estate', 'property_management', 'office')),
  source text not null default 'email' check (source in ('email', 'website', 'zillow', 'apartments_com', 'zumper', 'realtor_com', 'crm', 'buildium', 'phone', 'manual')),
  external_id text not null check (length(external_id) between 1 and 300),
  name text check (length(name) <= 160),
  email text check (length(email) <= 254),
  phone text check (length(phone) <= 40),
  -- buyer / seller (real estate), renter (leasing), service request (home services)
  intent text not null default 'inquiry' check (intent in ('inquiry', 'buyer', 'seller', 'renter', 'service')),
  subject text check (length(subject) <= 300),
  -- only the answers to the questions everyone is asked (leasing: budget, move-in date, bedrooms, pets)
  criteria jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'replied', 'qualifying', 'slots_offered', 'booked', 'quoted', 'won', 'lost', 'quiet', 'stopped', 'duplicate')),
  duplicate_of uuid references pack_leads(id) on delete set null,
  replied_at timestamptz,
  last_inbound_at timestamptz,
  follow_ups int not null default 0,
  next_follow_up_at timestamptz,
  proposed_slots jsonb not null default '[]'::jsonb,
  crm_record_id text check (length(crm_record_id) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, source, external_id)
);
create index if not exists pack_leads_org_email on pack_leads (org_id, lower(email));
create index if not exists pack_leads_due on pack_leads (org_id, next_follow_up_at) where next_follow_up_at is not null;

create table if not exists pack_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  agent_key text not null check (length(agent_key) between 2 and 80),
  lead_id uuid references pack_leads(id) on delete set null,
  to_address text not null check (length(to_address) between 3 and 254),
  subject text not null check (length(subject) <= 300),
  body text not null check (length(body) <= 20000),
  status text not null check (status in ('sent', 'blocked', 'failed')),
  -- the content policy check every outgoing message passes (or fails) before it is sent
  policy jsonb not null default '{}'::jsonb,
  provider text not null default 'synthetic' check (length(provider) <= 40),
  provider_message_id text check (length(provider_message_id) <= 300),
  error text check (length(error) <= 1000),
  dedupe_key text not null check (length(dedupe_key) between 3 and 300),
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key)
);
create index if not exists pack_messages_org_recent on pack_messages (org_id, created_at desc);
create index if not exists pack_messages_lead on pack_messages (lead_id) where lead_id is not null;

create table if not exists pack_appointments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  lead_id uuid references pack_leads(id) on delete cascade,
  kind text not null check (kind in ('quote_visit', 'tour', 'showing', 'meeting')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  calendar_event_id text check (length(calendar_event_id) <= 200),
  status text not null default 'booked' check (status in ('booked', 'cancelled', 'done')),
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists pack_appointments_org_start on pack_appointments (org_id, starts_at);

create table if not exists pack_crew_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  email text check (length(email) <= 254),
  phone text check (length(phone) <= 40),
  trade text check (length(trade) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists pack_work_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  pack text not null default 'home_services' check (pack in ('home_services', 'office')),
  ref text not null check (length(ref) between 1 and 40),
  lead_id uuid references pack_leads(id) on delete set null,
  customer_name text check (length(customer_name) <= 160),
  customer_email text check (length(customer_email) <= 254),
  customer_phone text check (length(customer_phone) <= 40),
  address text check (length(address) <= 300),
  description text not null default '' check (length(description) <= 2000),
  amount numeric(12, 2) check (amount is null or amount >= 0),
  currency text not null default 'USD' check (length(currency) = 3),
  crew_member_id uuid references pack_crew_members(id) on delete set null,
  scheduled_start timestamptz,
  status text not null default 'quoted' check (status in ('quoted', 'accepted', 'scheduled', 'dispatched', 'confirmed', 'done', 'invoiced', 'paid', 'quiet', 'cancelled')),
  status_reason text check (length(status_reason) <= 500),
  quote_sent_at timestamptz,
  quote_follow_ups int not null default 0,
  next_quote_follow_up_at timestamptz,
  dispatched_at timestamptz,
  dispatch_reminders int not null default 0,
  crew_confirmed_at timestamptz,
  crew_escalated_at timestamptz,
  done_at timestamptz,
  invoice_external_id text check (length(invoice_external_id) <= 120),
  invoice_number text check (length(invoice_number) <= 40),
  invoiced_at timestamptz,
  invoice_due_date date,
  invoice_balance numeric(12, 2),
  payment_reminders int not null default 0,
  last_payment_reminder_at timestamptz,
  payment_escalated_at timestamptz,
  paid_at timestamptz,
  review_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, ref)
);
create index if not exists pack_work_orders_org_status on pack_work_orders (org_id, status);

create table if not exists leasing_companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  name text not null check (length(name) between 1 and 160),
  billing_email text check (length(billing_email) <= 254),
  contact_name text check (length(contact_name) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leasing_properties (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  company_id uuid references leasing_companies(id) on delete set null,
  name text not null check (length(name) between 1 and 160),
  address text check (length(address) <= 300),
  -- where the commission invoice goes (falls back to the managing company's billing address)
  billing_email text check (length(billing_email) <= 254),
  commission_type text not null default 'percent' check (commission_type in ('percent', 'flat')),
  -- percent of one month's rent (e.g. 50.00), or a flat amount
  commission_value numeric(12, 2) not null default 0 check (commission_value >= 0),
  payment_terms_days int not null default 30 check (payment_terms_days between 0 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leasing_listings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  property_id uuid references leasing_properties(id) on delete cascade,
  unit text not null check (length(unit) between 1 and 40),
  bedrooms int not null default 0 check (bedrooms between 0 and 10),
  monthly_rent numeric(12, 2) not null check (monthly_rent >= 0),
  available_from date,
  pets_allowed boolean not null default false,
  application_url text check (length(application_url) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leasing_invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  property_id uuid references leasing_properties(id) on delete set null,
  number text not null check (length(number) between 1 and 40),
  issued_on date not null default current_date,
  due_date date not null default current_date,
  currency text not null default 'USD' check (length(currency) = 3),
  total numeric(12, 2) not null default 0 check (total >= 0),
  paid_amount numeric(12, 2) not null default 0 check (paid_amount >= 0),
  status text not null default 'draft' check (status in ('draft', 'sent', 'partial', 'paid', 'void')),
  bill_to text check (length(bill_to) <= 254),
  sent_at timestamptz,
  reminders int not null default 0,
  last_reminder_at timestamptz,
  escalated_at timestamptz,
  paid_at timestamptz,
  -- what was billed, as built (tenant, unit, move-in date, rent, commission per placement)
  lines jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, number)
);
create index if not exists leasing_invoices_org_status on leasing_invoices (org_id, status);

create table if not exists leasing_placements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  property_id uuid references leasing_properties(id) on delete set null,
  lead_id uuid references pack_leads(id) on delete set null,
  tenant_name text not null default '' check (length(tenant_name) <= 160),
  tenant_email text check (length(tenant_email) <= 254),
  unit text not null default '' check (length(unit) <= 40),
  move_in_date date not null default current_date,
  monthly_rent numeric(12, 2) not null default 0 check (monthly_rent >= 0),
  -- the rule copied from the property when the placement was recorded (a later change to the property never rewrites it)
  commission_type text not null default 'percent' check (commission_type in ('percent', 'flat')),
  commission_value numeric(12, 2) not null default 0 check (commission_value >= 0),
  commission_amount numeric(12, 2) not null default 0 check (commission_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'moved_in', 'invoiced', 'paid', 'cancelled')),
  invoice_id uuid references leasing_invoices(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leasing_placements_org_status on leasing_placements (org_id, status, move_in_date);

create table if not exists leasing_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  invoice_id uuid references leasing_invoices(id) on delete cascade,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  received_on date not null default current_date,
  note text check (length(note) <= 300),
  external_id text check (length(external_id) <= 120),
  created_at timestamptz not null default now()
);
create unique index if not exists leasing_payments_external on leasing_payments (org_id, external_id) where external_id is not null;

create table if not exists pm_vendors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  name text not null check (length(name) between 1 and 160),
  email text check (length(email) <= 254),
  phone text check (length(phone) <= 40),
  trades text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists pm_maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  source text not null default 'email' check (source in ('email', 'buildium', 'manual')),
  external_id text not null check (length(external_id) between 1 and 300),
  property text check (length(property) <= 160),
  unit text check (length(unit) <= 40),
  tenant_name text check (length(tenant_name) <= 160),
  tenant_email text check (length(tenant_email) <= 254),
  tenant_phone text check (length(tenant_phone) <= 40),
  category text not null default 'general' check (category in ('plumbing', 'electrical', 'hvac', 'appliance', 'pest', 'locks', 'general')),
  description text not null default '' check (length(description) <= 2000),
  urgency text not null default 'normal' check (urgency in ('emergency', 'normal')),
  vendor_id uuid references pm_vendors(id) on delete set null,
  declined_vendor_ids uuid[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'dispatched', 'scheduled', 'fixed', 'confirmed', 'escalated', 'closed')),
  status_reason text check (length(status_reason) <= 500),
  dispatched_at timestamptz,
  vendor_accepted_at timestamptz,
  fixed_at timestamptz,
  confirmed_at timestamptz,
  tenant_updates int not null default 0,
  escalated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, source, external_id)
);
create index if not exists pm_maintenance_org_status on pm_maintenance_requests (org_id, status);

create table if not exists pack_synthetic_state (
  org_id uuid not null references agencies(id) on delete cascade,
  port text not null check (port in ('mail', 'calendar', 'crm', 'invoicing', 'property_system')),
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (org_id, port)
);

-- ---------------------------------------------------------------- RLS
do $$ declare t text; begin
  foreach t in array array['pack_settings', 'pack_activity', 'pack_leads', 'pack_messages', 'pack_appointments', 'pack_crew_members', 'pack_work_orders',
      'leasing_companies', 'leasing_properties', 'leasing_listings', 'leasing_invoices', 'leasing_placements', 'leasing_payments', 'pm_vendors', 'pm_maintenance_requests'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('drop trigger if exists %I on %I', 'audit_' || t, t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function audit_row()', 'audit_' || t, t);
    if t <> 'pack_messages' and t <> 'leasing_payments' then
      execute format('drop trigger if exists %I on %I', 'touch_updated_' || t, t);
      execute format('create trigger %I before update on %I for each row execute function set_updated_at()', 'touch_updated_' || t, t);
    end if;
  end loop;
end $$;
-- the synthetic providers' state: server only
alter table pack_synthetic_state enable row level security;
revoke all on pack_synthetic_state from anon, authenticated;
grant all on pack_synthetic_state to service_role;
insert into _migrations (name) values ('20261107000061_agent_packs.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000062_pack_crew_roster.sql (verbatim)
-- One crew roster: crew_members (Settings -> Crew; what notifyCrew, crew_jobs and the /crew/done links use).
-- A home-services or office job now names a crew_members row. pack_crew_members stays in place but is DEPRECATED:
-- nothing reads or writes it any more (it keeps its privacy and export entries until it is dropped in a later release).
-- Existing pack crew are copied into crew_members (role 'field'), and each job is pointed at the copy.
-- Idempotent.

-- copy each pack crew member once (matched by organization + name + email), so jobs keep their crew
insert into crew_members (org_id, name, role, email, phone, channels, active)
select p.org_id, p.name, 'field',
  case when p.email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then lower(p.email) else null end,
  case when regexp_replace(coalesce(p.phone, ''), '[^0-9+]', '', 'g') ~ '^\+[1-9][0-9]{6,14}$' then regexp_replace(p.phone, '[^0-9+]', '', 'g') else null end,
  array['email']::text[], p.active
from pack_crew_members p
where not exists (select 1 from crew_members c where c.org_id = p.org_id and c.name = p.name and coalesce(c.email, '') = coalesce(lower(p.email), ''));

alter table pack_work_orders drop constraint if exists pack_work_orders_crew_member_id_fkey;
update pack_work_orders w set crew_member_id = (
    select c.id from pack_crew_members p join crew_members c on c.org_id = p.org_id and c.name = p.name and coalesce(c.email, '') = coalesce(lower(p.email), '')
    where p.id = w.crew_member_id order by c.created_at limit 1)
  where w.crew_member_id is not null and not exists (select 1 from crew_members c where c.id = w.crew_member_id);
alter table pack_work_orders add constraint pack_work_orders_crew_member_id_fkey foreign key (crew_member_id) references crew_members(id) on delete set null;

comment on table pack_crew_members is 'DEPRECATED (20261107000062): the crew roster is crew_members. Not read or written; kept for export/erase until dropped.';
insert into _migrations (name) values ('20261107000062_pack_crew_roster.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000063_autonomy_on_connect.sql (verbatim)
-- =============================================================================
-- Autonomy on connect (lib/autonomy/on-connect.ts): the moment a system is connected, Deploi turns the business's
-- packs on, sets up the recommended Office team at the owner's autonomy settings, runs the first check at once and
-- tells the owner what it found. Customer-facing messages in the first 24 hours are paced.
--   pack_settings.source      'owner' (the owner chose the business type) or 'inferred' (set from what was
--                             connected, never over an owner's choice); inferred_from names the connection kind
--   autonomy_connects         one row per organization and connection: when it connected and what the first run did
--                             (the dedupe of the on-connect work: a second connect event for the same connection does
--                             nothing new)
--   autonomy_outbound         the first-run pacing ledger: one row per customer-facing message allowed out in the
--                             first 24 hours after a connect (at most the organization's hourly cap per rolling hour)
--   autonomy_backlog          customer-facing messages held by the pacing for a later hour, and when each is released
-- Same RLS model as the rest: members read their own organization's rows, staff read all, every write goes through
-- server code (service role). No customer names, emails or addresses are stored here (only problem keys).
-- Rollback: supabase/rollback/20261107000063_autonomy_on_connect.down.sql
-- =============================================================================

alter table pack_settings add column if not exists source text not null default 'owner';
alter table pack_settings drop constraint if exists pack_settings_source_check;
alter table pack_settings add constraint pack_settings_source_check check (source in ('owner', 'inferred'));
alter table pack_settings add column if not exists inferred_from text check (length(inferred_from) <= 80);

create table if not exists autonomy_connects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  kind text not null check (kind in ('shopify', 'woocommerce', 'office', 'email', 'buildium')),
  provider text check (length(provider) <= 40),
  connection_id uuid not null,
  connected_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  -- the first-check sweep routed for this connection (agent_events.id)
  event_id uuid,
  -- what the first run did: packs, discovery run, team, counts (no customer data)
  result jsonb not null default '{}'::jsonb,
  summary_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, connection_id)
);
create index if not exists autonomy_connects_org_recent on autonomy_connects (org_id, connected_at desc);

create table if not exists autonomy_outbound (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  ref text not null check (length(ref) between 1 and 320),
  agent_key text check (length(agent_key) <= 120),
  action_type text check (length(action_type) <= 64),
  created_at timestamptz not null default now(),
  unique (org_id, ref)
);
create index if not exists autonomy_outbound_org_time on autonomy_outbound (org_id, created_at);

create table if not exists autonomy_backlog (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  ref text not null check (length(ref) between 1 and 320),
  agent_key text check (length(agent_key) <= 120),
  action_type text check (length(action_type) <= 64),
  -- the routed event and handler that will run again when the hold ends (null: the next sweep picks it up)
  event_id uuid,
  queued_at timestamptz not null default now(),
  release_at timestamptz not null,
  released_at timestamptz,
  unique (org_id, ref)
);
create index if not exists autonomy_backlog_open on autonomy_backlog (org_id) where released_at is null;

do $$
declare t text;
begin
  foreach t in array array['autonomy_connects', 'autonomy_outbound', 'autonomy_backlog'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
insert into _migrations (name) values ('20261107000063_autonomy_on_connect.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261107000064_app_redesign.sql (verbatim)
-- =============================================================================
-- The redesigned logged-in app (lib/app/contract.ts): one team across agent kinds, a store/office workspace
-- switch, a per-agent autonomy level, standing instructions per agent, and the agent chat history.
--   agent_profiles        one row per organization and agent ("store:<library key>", "store:<engine agent uuid>",
--                         "office:<office agent uuid>", "pack:<pack agent key>"): its colour (from a fixed palette,
--                         assigned round-robin in the order agents are first seen, then kept), the owner's autonomy
--                         level for it (ask_first | act_then_tell | autonomous; only an explicit choice, autonomy_set_at,
--                         overrides the organization's action modes) and whether the owner paused it
--   agent_instructions    the owner's standing instructions for one agent (at most 500 characters each, ordered); the
--                         agent loop, Office runs and library runs read them (instructionsFor)
--   app_workspace_prefs   which side of the app (store | office) each person last chose, per organization
--   agent_chat_messages   the rules-only chat with one agent (agent_ref) or the whole team (agent_ref null); kept 180
--                         days by the retention pass, covered by the customer privacy export and erasure
--   office_runs.instructions  the standing instructions an Office run was given (shown with the run's proof)
-- Same RLS model as the rest: members read their own organization's rows, staff read all, every write goes through
-- server code (service role) after the caller's organization and role were checked.
-- Rollback: supabase/rollback/20261107000064_app_redesign.down.sql
-- =============================================================================

create table if not exists agent_profiles (
  org_id uuid not null references agencies(id) on delete cascade,
  agent_ref text not null check (agent_ref ~ '^(store|office|pack):[A-Za-z0-9_-]{1,100}$'),
  -- first-sight order within the organization (the colour is palette[seq % 6])
  seq int not null check (seq >= 0),
  color text not null check (color in ('#4F6BFF', '#FF5FA2', '#FF8A3D', '#8B5CF6', '#14B8A6', '#E0A800')),
  autonomy text not null default 'act_then_tell' check (autonomy in ('ask_first', 'act_then_tell', 'autonomous')),
  autonomy_set_by text check (length(autonomy_set_by) <= 160),
  autonomy_set_at timestamptz,
  paused_at timestamptz,
  paused_by text check (length(paused_by) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, agent_ref),
  unique (org_id, seq)
);

create table if not exists agent_instructions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  agent_ref text not null check (agent_ref ~ '^(store|office|pack):[A-Za-z0-9_-]{1,100}$'),
  text text not null check (length(btrim(text)) between 1 and 500),
  position int not null default 0 check (position >= 0),
  created_by text not null check (length(created_by) <= 160),
  updated_by text check (length(updated_by) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_instructions_agent on agent_instructions (org_id, agent_ref, position, created_at);

create table if not exists app_workspace_prefs (
  org_id uuid not null references agencies(id) on delete cascade,
  -- the person: their profile id, or "shopify:<shop>:<user id>" in the embedded Shopify admin
  actor_key text not null check (length(actor_key) between 1 and 200),
  workspace text not null check (workspace in ('store', 'office')),
  updated_at timestamptz not null default now(),
  primary key (org_id, actor_key)
);

create table if not exists agent_chat_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  -- null: the team chat
  agent_ref text check (agent_ref ~ '^(store|office|pack):[A-Za-z0-9_-]{1,100}$'),
  actor_key text check (length(actor_key) <= 200),
  role text not null check (role in ('owner', 'agent')),
  text text not null check (length(text) between 1 and 4000),
  intent text check (length(intent) <= 40),
  -- buttons offered with an agent message: [{ label, needsYouId, decision }]
  actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_chat_messages_thread on agent_chat_messages (org_id, agent_ref, created_at desc);
create index if not exists agent_chat_messages_age on agent_chat_messages (created_at);

alter table office_runs add column if not exists instructions jsonb not null default '[]'::jsonb;

do $$
declare t text;
begin
  foreach t in array array['agent_profiles', 'agent_instructions', 'app_workspace_prefs', 'agent_chat_messages'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
insert into _migrations (name) values ('20261107000064_app_redesign.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261122000065_phone_agents.sql (verbatim)
-- 065: Missed Call and Booking agents (Office, Track B). Behind OFFICE_PHONE_AGENTS (off by default).
--   office_phone_lines   the business's own phone number(s): maps an inbound call or text to its organization
--   phone_calls          every missed call, once per provider call id, and what the Missed Call agent did about it
--   phone_texts          every inbound text, once per provider message id (the agents' input)
--   notify_outbox        may now also hold texts to a customer (the caller), not only to the owner or crew
--   agent_events         new event source 'phone' (call.missed, sms.received)
-- Additive only: no column is dropped and no existing row changes. Rollback: supabase/rollback/20261122000065_phone_agents.down.sql.

create table if not exists office_phone_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  phone_number text not null unique check (phone_number ~ '^\+[1-9][0-9]{6,14}$'),
  provider text not null default 'twilio' check (provider ~ '^[a-z][a-z0-9_]{1,30}$'),
  label text check (length(label) <= 80),
  -- the phone that rings first (the owner's mobile); a call it does not answer is a missed call
  forward_to text check (forward_to is null or forward_to ~ '^\+[1-9][0-9]{6,14}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists office_phone_lines_org on office_phone_lines (org_id);

create table if not exists phone_calls (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  provider_call_id text not null check (length(provider_call_id) between 1 and 120),
  from_phone text not null check (from_phone ~ '^\+[1-9][0-9]{6,14}$'),
  to_phone text not null check (to_phone ~ '^\+[1-9][0-9]{6,14}$'),
  call_status text not null check (call_status in ('no-answer', 'busy', 'failed', 'canceled', 'missed')),
  occurred_at timestamptz not null,
  state text not null default 'new' check (state in ('new', 'texted', 'captured', 'booked', 'closed', 'opted_out', 'held')),
  texted_at timestamptz,
  lead_id uuid references pack_leads(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider_call_id)
);
create index if not exists phone_calls_org_from on phone_calls (org_id, from_phone, occurred_at desc);

create table if not exists phone_texts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  provider_message_id text not null check (length(provider_message_id) between 1 and 120),
  from_phone text not null check (from_phone ~ '^\+[1-9][0-9]{6,14}$'),
  to_phone text not null check (to_phone ~ '^\+[1-9][0-9]{6,14}$'),
  body text not null check (length(body) <= 1600),
  received_at timestamptz not null default now(),
  unique (org_id, provider_message_id)
);
create index if not exists phone_texts_org_from on phone_texts (org_id, from_phone, received_at desc);

alter table notify_outbox drop constraint if exists notify_outbox_audience_check;
alter table notify_outbox add constraint notify_outbox_audience_check check (audience in ('owner', 'crew', 'customer'));

alter table agent_events drop constraint if exists agent_events_source_check;
alter table agent_events add constraint agent_events_source_check
  check (source in ('shopify', 'outlook', 'calendar', 'crm', 'quickbooks', 'buildium', 'mailbox', 'sweep', 'crew', 'manual', 'phone'));

do $$ declare t text; begin
  foreach t in array array['office_phone_lines', 'phone_calls', 'phone_texts'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('drop trigger if exists %I on %I', 'audit_' || t, t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function audit_row()', 'audit_' || t, t);
    if t <> 'phone_texts' then
      execute format('drop trigger if exists %I on %I', 'touch_updated_' || t, t);
      execute format('create trigger %I before update on %I for each row execute function set_updated_at()', 'touch_updated_' || t, t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- Office sign-up from getdeploi.com (service businesses)
-- Same pipeline as early access (prospects + touches, staff see it under Early access), as the anon role through this
-- SECURITY DEFINER function only. Behind the site's VITE_OFFICE_SIGNUP and the app's OFFICE_SIGNUP flags (off by default).
create or replace function public_create_office_signup(
  p_name text, p_email text, p_company text, p_phone text, p_business_type text, p_trade text, p_tools text[], p_website text, p_message text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_company text; v_type text; v_trade text; v_tools text[]; v_phone text; v_site text; v_tags text[];
begin
  if p_email is null or p_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'invalid email'; end if;
  v_type := case when p_business_type in ('home_services','property_manager','real_estate_agent','leasing_agent','office') then p_business_type else null end;
  if v_type is null then raise exception 'invalid business type'; end if;
  v_trade := case when p_trade in ('construction','hvac','roofing','landscaping','cleaning','general') then p_trade else null end;
  select coalesce(array_agg(distinct t order by t), '{}') into v_tools from unnest(coalesce(p_tools, '{}')) t
    where t in ('outlook','google','quickbooks','hubspot','salesforce','pipedrive','zoho','buildium','other');
  v_phone := case when regexp_replace(coalesce(p_phone, ''), '[\s\-().]', '', 'g') ~ '^\+[1-9][0-9]{6,14}$' then regexp_replace(p_phone, '[\s\-().]', '', 'g') else null end;
  v_site := case when p_website ~* '^https?://[^\s/]+\.[^\s]+' then left(p_website, 500) else null end;
  v_company := coalesce(nullif(left(trim(p_company), 200), ''), 'Unknown business');
  v_tags := array['Office sign-up', initcap(replace(v_type, '_', ' '))] || case when v_trade is not null then array[initcap(v_trade)] else '{}'::text[] end;
  select id into v_id from prospects where lower(email) = lower(p_email) and lower(agency_name) = lower(v_company) limit 1;
  if v_id is null then
    insert into prospects (agency_name, owner_name, email, state, source, stage, service_interest, tags, website_url, website_details)
    values (v_company, left(p_name, 120), p_email, '', 'site', 'new', 'office_signup', v_tags, v_site,
            jsonb_strip_nulls(jsonb_build_object('business_type', v_type, 'trade', v_trade, 'tools', to_jsonb(v_tools), 'phone', v_phone)))
    returning id into v_id;
  else
    update prospects set service_interest = 'office_signup', tags = (select array(select distinct t from unnest(tags || v_tags) t)),
      website_url = coalesce(website_url, v_site),
      website_details = website_details || jsonb_strip_nulls(jsonb_build_object('business_type', v_type, 'trade', v_trade, 'tools', to_jsonb(v_tools), 'phone', v_phone))
    where id = v_id;
  end if;
  insert into touches (prospect_id, channel, direction, subject, body, meta)
  values (v_id, 'site', 'inbound', 'Office sign-up', left(p_message, 4000), jsonb_build_object('source', 'site', 'business_type', v_type, 'tools', to_jsonb(v_tools)));
  return v_id;
end $$;
revoke all on function public_create_office_signup(text,text,text,text,text,text,text[],text,text) from public;
grant execute on function public_create_office_signup(text,text,text,text,text,text,text[],text,text) to anon, authenticated, service_role;
insert into _migrations (name) values ('20261122000065_phone_agents.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261122000066_pricing_metering.sql (verbatim)
-- 066: pricing v2 and action metering (2026-11-22).
--   plans               Store Starter/Growth/Pro at $79/$199/$499 (Shopify billing); Office Solo/Team/Business at
--                       $149/$349/$799 (Stripe). The earlier hypothesis bundles are retired (kept for history).
--   actions             the metering ledger: one row per completed step that changed something outside Deploi
--                       (billable) or a free step recorded for the proof trail (billable = false)
--   org_usage_caps      the customer-set overage cap per month (cents) for actions and texts
--   usage_cap_events    one row per organization and month when the cap was reached (owner told once)
-- Additive except the plan rows' prices and limits (the old values are in plan_changes).
-- Rollback: supabase/rollback/20261122000066_pricing_metering.down.sql.

insert into plan_changes (plan_key, version, actor, change)
select key, version, 'migration 066 (pricing v2)', jsonb_build_object('before', to_jsonb(p.*) - 'updated_at')
from plans p where key in ('starter','growth','pro','office_starter','commerce_operations','business_workforce');

update plans set display_name = 'Starter', monthly_price_cents = 7900, trial_days = 14, status = 'approved', approved_by = 'founder brief 2026-11-22', approved_at = now(),
  limits = '{"maxAgents":12,"monthlyActions":1500,"monthlyEmails":1500,"customAgents":1,"stores":1,"officeSeats":2,"officeConnections":2,"maxCompetitorStores":5,"aiBudgetUsd":10}'::jsonb,
  version = version + 1, updated_by = 'migration 066', updated_at = now() where key = 'starter';
update plans set display_name = 'Growth', monthly_price_cents = 19900, trial_days = 14, status = 'approved', approved_by = 'founder brief 2026-11-22', approved_at = now(),
  limits = '{"maxAgents":20,"monthlyActions":5000,"monthlyEmails":5000,"customAgents":5,"stores":1,"officeSeats":5,"officeConnections":5,"maxCompetitorStores":15,"aiBudgetUsd":25}'::jsonb,
  version = version + 1, updated_by = 'migration 066', updated_at = now() where key = 'growth';
update plans set display_name = 'Pro', monthly_price_cents = 49900, trial_days = 14, status = 'approved', approved_by = 'founder brief 2026-11-22', approved_at = now(),
  limits = '{"maxAgents":100,"monthlyActions":15000,"monthlyEmails":15000,"customAgents":1000,"stores":100,"officeSeats":15,"officeConnections":15,"maxCompetitorStores":50,"aiBudgetUsd":60}'::jsonb,
  version = version + 1, updated_by = 'migration 066', updated_at = now() where key = 'pro';
update plans set active = false, status = 'retired', version = version + 1, updated_by = 'migration 066', updated_at = now()
  where key in ('office_starter', 'commerce_operations', 'business_workforce');

insert into plans (key, suite, display_name, monthly_price_cents, tier_key, limits, trial_days, status, approved_by, approved_at, updated_by) values
  ('solo', 'office', 'Solo', 14900, 'starter', '{"maxAgents":6,"monthlyActions":2000,"monthlyTexts":300,"monthlyEmails":2000,"crew":0,"customAgents":1,"officeSeats":2,"officeConnections":4,"aiBudgetUsd":15}', 14, 'approved', 'founder brief 2026-11-22', now(), 'migration 066'),
  ('team', 'office', 'Team', 34900, 'growth', '{"maxAgents":12,"monthlyActions":6000,"monthlyTexts":1000,"monthlyEmails":6000,"crew":15,"customAgents":5,"officeSeats":8,"officeConnections":8,"aiBudgetUsd":35}', 14, 'approved', 'founder brief 2026-11-22', now(), 'migration 066'),
  ('business', 'office', 'Business', 79900, 'pro', '{"maxAgents":100,"monthlyActions":20000,"monthlyTexts":4000,"monthlyEmails":20000,"crew":10000,"customAgents":1000,"officeSeats":50,"officeConnections":30,"aiBudgetUsd":80}', 14, 'approved', 'founder brief 2026-11-22', now(), 'migration 066')
on conflict (key) do nothing;

create table if not exists actions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  agent_key text not null check (length(agent_key) between 1 and 120),
  type text not null check (type ~ '^[a-z][a-z0-9_]{1,63}$'),
  -- what the action used up: an agent action, or a text message (Office plans have a separate text allowance)
  kind text not null default 'action' check (kind in ('action', 'text')),
  billable boolean not null,
  -- where the proof lives: a case ref (DC-000123), a loop id, a notify_outbox id, a library action id ...
  proof_ref text check (length(proof_ref) <= 200),
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key)
);
create index if not exists actions_org_month on actions (org_id, created_at) where billable;

create table if not exists org_usage_caps (
  org_id uuid primary key references agencies(id) on delete cascade,
  -- the most overage the customer allows per month, in cents (0 = stop at the plan's allowance)
  action_overage_cap_cents int not null default 0 check (action_overage_cap_cents between 0 and 10000000),
  text_overage_cap_cents int not null default 0 check (text_overage_cap_cents between 0 and 10000000),
  updated_by text check (length(updated_by) <= 160),
  updated_at timestamptz not null default now()
);

create table if not exists usage_cap_events (
  org_id uuid not null references agencies(id) on delete cascade,
  month date not null,
  kind text not null check (kind in ('action', 'text')),
  reached_at timestamptz not null default now(),
  primary key (org_id, month, kind)
);

do $$ declare t text; begin
  foreach t in array array['actions', 'org_usage_caps', 'usage_cap_events'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_org_read', t);
    execute format('create policy %I on %I for select to authenticated using (is_staff() or org_id = current_org_id())', t || '_org_read', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

-- agent chat: whether the owner typed or spoke the message (the agent dashboard shows "· voice")
alter table agent_chat_messages add column if not exists via text not null default 'text' check (via in ('text', 'voice'));

-- billing v2: the Shopify subscription's usage line item (overage is charged against it, up to the merchant's capped
-- amount) and its interval; one row per overage charge sent to Shopify or Stripe (blocks are cumulative per month)
alter table app_subscriptions add column if not exists usage_line_item_id text check (usage_line_item_id is null or length(usage_line_item_id) <= 200);
alter table app_subscriptions add column if not exists billing_interval text check (billing_interval is null or billing_interval in ('month', 'year'));
create table if not exists usage_charges (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references agencies(id) on delete cascade,
  month date not null,
  kind text not null check (kind in ('action', 'text')),
  provider text not null check (provider in ('shopify', 'stripe')),
  -- blocks charged so far this month, after this charge (each block = 100 actions or 100 texts)
  blocks_total int not null check (blocks_total > 0),
  amount_cents int not null check (amount_cents > 0),
  external_id text check (length(external_id) <= 200),
  created_at timestamptz not null default now(),
  unique (org_id, month, kind, blocks_total)
);
alter table usage_charges enable row level security;
drop policy if exists usage_charges_org_read on usage_charges;
create policy usage_charges_org_read on usage_charges for select to authenticated using (is_staff() or org_id = current_org_id());
revoke all on usage_charges from anon, authenticated;
grant select on usage_charges to authenticated;
grant all on usage_charges to service_role;
insert into _migrations (name) values ('20261122000066_pricing_metering.sql') on conflict do nothing;

-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> 20261129000067_regulated_industries.sql (verbatim)
-- 067: regulated industries (2026-11-29).
--   agencies.industry_class   general (default) | healthcare | legal | financial. A regulated class forces
--                             Approval Mode for every agent action (lib/compliance/regulated.ts) and keeps
--                             patient-, client- and account-data features (Office inbox, CRM, lead follow-up)
--                             off for healthcare. Set at sign-up from the owner's answer; staff can correct it.
-- Additive. Rollback: supabase/rollback/20261129000067_regulated_industries.down.sql.
alter table agencies add column if not exists industry_class text not null default 'general'
  check (industry_class in ('general', 'healthcare', 'legal', 'financial'));
alter table agencies add column if not exists industry_label text check (industry_label is null or length(industry_label) <= 120);
alter table agencies add column if not exists industry_set_by text check (industry_set_by is null or length(industry_set_by) <= 160);
alter table agencies add column if not exists industry_set_at timestamptz;
insert into _migrations (name) values ('20261129000067_regulated_industries.sql') on conflict do nothing;

commit;

-- ------------------------------------------------------------------------------------------------ PART 2 (read only verify)
select count(*) as migrations_recorded from _migrations where name in (
  '20261107000058_autonomy_events.sql',  '20261107000059_owner_crew_updates.sql',  '20261107000060_connections_crm_buildium.sql',  '20261107000061_agent_packs.sql',  '20261107000062_pack_crew_roster.sql',  '20261107000063_autonomy_on_connect.sql',  '20261107000064_app_redesign.sql',  '20261122000065_phone_agents.sql',  '20261122000066_pricing_metering.sql',  '20261129000067_regulated_industries.sql'
);

select
  to_regclass('public.agent_events')            is not null as t058_agent_events,
  to_regclass('public.agent_loops')             is not null as t058_agent_loops,
  to_regclass('public.undo_tokens')             is not null as t058_undo_tokens,
  to_regclass('public.owner_updates')           is not null as t059_owner_updates,
  to_regclass('public.crew_members')            is not null as t059_crew_members,
  to_regclass('public.connection_events')       is not null as t060_connection_events,
  to_regclass('public.pack_settings')           is not null as t061_pack_settings,
  to_regclass('public.pack_leads')              is not null as t061_pack_leads,
  to_regclass('public.pm_maintenance_requests') is not null as t061_pm_maintenance_requests,
  to_regclass('public.autonomy_connects')       is not null as t063_autonomy_connects,
  to_regclass('public.agent_profiles')          is not null as t064_agent_profiles,
  to_regclass('public.agent_chat_messages')     is not null as t064_agent_chat_messages,
  to_regclass('public.phone_calls')             is not null as t065_phone_calls,
  to_regclass('public.actions')                 is not null as t066_actions,
  to_regclass('public.usage_charges')           is not null as t066_usage_charges,
  exists (select 1 from pg_proc where proname = 'public_create_office_signup') as f065_office_signup,
  exists (select 1 from plans where key = 'solo') and exists (select 1 from plans where key = 'business') as d066_office_plans,
  (select monthly_price_cents from plans where key = 'starter') = 7900 as d066_starter_7900,
  (select confrelid::regclass::text from pg_constraint where conname = 'pack_work_orders_crew_member_id_fkey') = 'crew_members' as c062_fk_to_crew_members;

select table_name, column_name from information_schema.columns
where table_schema = 'public' and (table_name, column_name) in (
  ('office_connections', 'api_base'), ('email_oauth_states', 'want_calendar'),            -- 060
  ('pack_settings', 'source'), ('pack_settings', 'inferred_from'),                       -- 063
  ('office_runs', 'instructions'),                                                       -- 064
  ('agent_chat_messages', 'via'), ('app_subscriptions', 'usage_line_item_id'),
  ('app_subscriptions', 'billing_interval'),                                             -- 066
  ('agencies', 'industry_class'), ('agencies', 'industry_label'),
  ('agencies', 'industry_set_by'), ('agencies', 'industry_set_at'))                      -- 067
order by 1, 2;   -- expect 12 rows
