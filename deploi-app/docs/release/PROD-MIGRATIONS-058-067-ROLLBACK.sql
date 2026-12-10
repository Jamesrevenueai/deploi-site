-- =============================================================================================================
-- PROD-MIGRATIONS-058-067-ROLLBACK.sql  --  deploi-prod ONLY. Reverses PROD-MIGRATIONS-058-067.sql (067 -> 058).
--
-- !!! READ FIRST !!!
--   * The PREFERRED rollback is the APP rollback: promote the previous Vercel production deployment and LEAVE
--     this schema in place. 058..067 are additive; the previous app runs on them
--     (scripts/test-app-rollback-compat.sh). Use this file ONLY if a migration itself is broken.
--   * This file DROPS the tables 058..067 created. Anything written to them since the release is LOST
--     (events, agent loops, undo links, owner updates, crew, packs, leads, invoices, phone calls, metering, ...).
--   * Take a backup first: Supabase -> Database -> Backups (or note the time for Point-in-Time Recovery).
--   * Safety: every table holding a customer's data is checked first; if it has rows the transaction aborts
--     and NOTHING changes. To accept the data loss, uncomment the "set local deploi.rollback_discard_data" line.
--   * Same logic as supabase/rollback/*.down.sql (reviewed), assembled into one transaction.
--
-- NOT REVERSIBLE (documented, not guessed):
--   062  jobs whose crew_member_id was repointed to a crew_members copy cannot be pointed back at the original
--        pack_crew_members row: their crew assignment is set to null. (crew_members itself is dropped in 059.)
--   065  texts to customers (notify_outbox.audience = 'customer') and 'phone' agent events are deleted so the
--        old check constraints can be restored.
--   060  office connections of salesforce/pipedrive/zoho_crm/buildium (and their encrypted credentials, oauth
--        states, health rows) are deleted so the old provider lists can be restored.
--   066  plan rows are restored from the "before" snapshot 066 saved in plan_changes; plans.version keeps
--        increasing (not restored). Plans solo/team/business are removed only if no organization uses them.
--        plan_changes history rows are kept.
--   067  refused while any organization has industry_class <> 'general' (dropping it would lift forced
--        Approval Mode) unless the discard flag is on.
--
-- RUN: select everything from "begin;" to "commit;" and Run. VERIFY with the final select (all true, 0 rows).
-- =============================================================================================================

begin;

-- set local deploi.rollback_discard_data = 'on';   -- UNCOMMENT ONLY to accept losing the rows listed above

-- shared guards (session-temporary functions; gone when the session ends)
create or replace function pg_temp.assert_empty(t text) returns void language plpgsql as $$
declare n bigint;
begin
  if to_regclass(t) is null then return; end if;
  execute format('select count(*) from %s', t) into n;
  if n > 0 and coalesce(current_setting('deploi.rollback_discard_data', true), '') <> 'on' then
    raise exception 'rollback refused: % has % row(s); set deploi.rollback_discard_data = ''on'' to discard them', t, n;
  end if;
end $$;
create or replace function pg_temp.assert_none(t text, w text) returns void language plpgsql as $$
declare n bigint;
begin
  if to_regclass(t) is null then return; end if;
  execute format('select count(*) from %s where %s', t, w) into n;
  if n > 0 and coalesce(current_setting('deploi.rollback_discard_data', true), '') <> 'on' then
    raise exception 'rollback refused: % has % row(s) where %; set deploi.rollback_discard_data = ''on'' to discard them', t, n, w;
  end if;
end $$;
create or replace function pg_temp.shrink_in_check(t text, c text, col text, val text) returns void language plpgsql as $$
declare def text; vals text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conrelid = t::regclass and conname = c;
  if def is null or position(quote_literal(val) in def) = 0 then return; end if;
  vals := substring(def from 'ARRAY\[(.*)\]');
  vals := regexp_replace(vals, ',?\s*' || quote_literal(val) || '::text', '');
  vals := regexp_replace(vals, '^\s*,\s*', '');
  execute format('alter table %I drop constraint %I', t, c);
  execute format('alter table %I add constraint %I check (%I = any (array[%s]))', t, c, col, vals);
end $$;

-- ---------------------------------------------------------------------------------- 067 regulated_industries
do $$ begin
  if exists (select 1 from agencies where industry_class <> 'general') and coalesce(current_setting('deploi.rollback_discard_data', true), '') <> 'on' then
    raise exception 'refusing: % organization(s) are classified as regulated', (select count(*) from agencies where industry_class <> 'general');
  end if;
end $$;
alter table agencies drop column if exists industry_set_at, drop column if exists industry_set_by,
  drop column if exists industry_label, drop column if exists industry_class;

-- ---------------------------------------------------------------------------------- 066 pricing_metering
select pg_temp.assert_empty('actions');
select pg_temp.assert_empty('usage_charges');
drop table if exists usage_charges;              -- policy usage_charges_org_read goes with it
alter table app_subscriptions drop column if exists usage_line_item_id, drop column if exists billing_interval;
drop table if exists usage_cap_events;
drop table if exists org_usage_caps;
drop table if exists actions;                    -- index actions_org_month goes with it
alter table agent_chat_messages drop column if exists via;   -- table itself is dropped in 064 below
-- seed rows added by 066 (removed only if no organization is on them; their plan_changes cascade)
delete from plans where key in ('solo', 'team', 'business')
  and not exists (select 1 from agencies a where a.plan_key in ('solo', 'team', 'business'));
-- restore starter/growth/pro and the three retired plans from the FIRST snapshot 066 recorded (the true pre-066 values,
-- even if 066 was applied, rolled back and applied again)
update plans p set display_name = c.change->'before'->>'display_name', monthly_price_cents = (c.change->'before'->>'monthly_price_cents')::int,
  limits = c.change->'before'->'limits', trial_days = (c.change->'before'->>'trial_days')::int, status = c.change->'before'->>'status',
  active = (c.change->'before'->>'active')::boolean, approved_by = c.change->'before'->>'approved_by', approved_at = (c.change->'before'->>'approved_at')::timestamptz,
  version = p.version + 1, updated_by = 'rollback 066', updated_at = now()
from (select distinct on (plan_key) plan_key, change from plan_changes
      where actor = 'migration 066 (pricing v2)' order by plan_key, id) c
where c.plan_key = p.key;

-- ---------------------------------------------------------------------------------- 065 phone_agents
select pg_temp.assert_empty('phone_texts');
select pg_temp.assert_empty('phone_calls');
select pg_temp.assert_empty('office_phone_lines');
-- NOT REVERSIBLE: customer texts and phone events are deleted so the 058/059 check lists can come back
select pg_temp.assert_none('notify_outbox', $w$audience = 'customer'$w$);
select pg_temp.assert_none('agent_events', $w$source = 'phone'$w$);
delete from notify_outbox where audience = 'customer';
alter table notify_outbox drop constraint if exists notify_outbox_audience_check;
alter table notify_outbox add constraint notify_outbox_audience_check check (audience in ('owner', 'crew'));            -- as in 059
delete from agent_events where source = 'phone';
alter table agent_events drop constraint if exists agent_events_source_check;
alter table agent_events add constraint agent_events_source_check
  check (source in ('shopify', 'outlook', 'calendar', 'crm', 'quickbooks', 'buildium', 'mailbox', 'sweep', 'crew', 'manual'));  -- as in 058
drop table if exists phone_texts;                -- policies, audit/touch triggers and indexes go with the tables
drop table if exists phone_calls;
drop table if exists office_phone_lines;
drop function if exists public_create_office_signup(text, text, text, text, text, text, text[], text, text);   -- new in 065

-- ---------------------------------------------------------------------------------- 064 app_redesign
select pg_temp.assert_empty('agent_instructions');
select pg_temp.assert_empty('agent_chat_messages');
drop table if exists agent_chat_messages;
drop table if exists app_workspace_prefs;
drop table if exists agent_instructions;
drop table if exists agent_profiles;
alter table office_runs drop column if exists instructions;

-- ---------------------------------------------------------------------------------- 063 autonomy_on_connect
select pg_temp.assert_empty('autonomy_connects');
drop table if exists autonomy_backlog;
drop table if exists autonomy_outbound;
drop table if exists autonomy_connects;
alter table pack_settings drop constraint if exists pack_settings_source_check;
alter table pack_settings drop column if exists inferred_from;
alter table pack_settings drop column if exists source;

-- ---------------------------------------------------------------------------------- 062 pack_crew_roster
-- NOT REVERSIBLE: jobs repointed to a crew_members copy lose their crew assignment (set null)
alter table pack_work_orders drop constraint if exists pack_work_orders_crew_member_id_fkey;
update pack_work_orders w set crew_member_id = null
  where crew_member_id is not null and not exists (select 1 from pack_crew_members p where p.id = w.crew_member_id);
alter table pack_work_orders add constraint pack_work_orders_crew_member_id_fkey
  foreign key (crew_member_id) references pack_crew_members(id) on delete set null;                                 -- as in 061
comment on table pack_crew_members is null;

-- ---------------------------------------------------------------------------------- 061 agent_packs
select pg_temp.assert_empty('pack_settings');
select pg_temp.assert_empty('pack_activity');
select pg_temp.assert_empty('pack_messages');
select pg_temp.assert_empty('pack_appointments');
select pg_temp.assert_empty('pack_work_orders');
select pg_temp.assert_empty('pack_crew_members');
select pg_temp.assert_empty('leasing_payments');
select pg_temp.assert_empty('leasing_placements');
select pg_temp.assert_empty('leasing_invoices');
select pg_temp.assert_empty('leasing_listings');
select pg_temp.assert_empty('leasing_properties');
select pg_temp.assert_empty('leasing_companies');
select pg_temp.assert_empty('pm_maintenance_requests');
select pg_temp.assert_empty('pm_vendors');
select pg_temp.assert_empty('pack_leads');
drop table if exists pack_synthetic_state;       -- synthetic test/demo state: dropped without a check
drop table if exists pm_maintenance_requests;
drop table if exists pm_vendors;
drop table if exists leasing_payments;
drop table if exists leasing_placements;
drop table if exists leasing_invoices;
drop table if exists leasing_listings;
drop table if exists leasing_properties;
drop table if exists leasing_companies;
drop table if exists pack_work_orders;
drop table if exists pack_crew_members;
drop table if exists pack_appointments;
drop table if exists pack_messages;
drop table if exists pack_leads;
drop table if exists pack_activity;
drop table if exists pack_settings;

-- ---------------------------------------------------------------------------------- 060 connections_crm_buildium
select pg_temp.assert_empty('connection_events');
select pg_temp.assert_empty('connection_sync_cursors');
select pg_temp.assert_none('office_connections', $w$provider in ('salesforce', 'pipedrive', 'zoho_crm', 'buildium')$w$);
drop table if exists connection_events;
drop table if exists connection_sync_cursors;
-- NOT REVERSIBLE: connections of the new providers are deleted so the old provider lists can come back
delete from office_credentials where connection_id in (select id from office_connections where provider in ('salesforce', 'pipedrive', 'zoho_crm', 'buildium'));
delete from office_connections where provider in ('salesforce', 'pipedrive', 'zoho_crm', 'buildium');
delete from office_oauth_states where provider in ('salesforce', 'pipedrive', 'zoho_crm');
delete from connection_health where integration in ('salesforce', 'pipedrive', 'zoho_crm', 'buildium');
delete from connection_health_state where integration in ('salesforce', 'pipedrive', 'zoho_crm', 'buildium');
alter table office_connections drop column if exists api_base;
alter table email_oauth_states drop column if exists want_calendar;
-- the four check lists 060 extended go back to their previous values (only the added values are removed)
do $$ declare p text; begin
  foreach p in array array['salesforce', 'pipedrive', 'zoho_crm', 'buildium'] loop
    perform pg_temp.shrink_in_check('office_connections', 'office_connections_provider_check', 'provider', p);
    perform pg_temp.shrink_in_check('office_oauth_states', 'office_oauth_states_provider_check', 'provider', p);
    perform pg_temp.shrink_in_check('connection_health', 'connection_health_integration_check', 'integration', p);
    perform pg_temp.shrink_in_check('connection_health_state', 'connection_health_state_integration_check', 'integration', p);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------- 059 owner_crew_updates
select pg_temp.assert_empty('morning_reports');
select pg_temp.assert_empty('crew_job_links');
select pg_temp.assert_empty('crew_messages');
select pg_temp.assert_empty('crew_jobs');
select pg_temp.assert_empty('crew_members');
select pg_temp.assert_empty('notify_outbox');
select pg_temp.assert_empty('owner_updates');
select pg_temp.assert_empty('notify_preferences');
drop table if exists morning_reports;
drop table if exists crew_job_links;
drop table if exists crew_messages;
drop table if exists crew_jobs;
drop table if exists crew_members;
drop table if exists notify_outbox;
drop table if exists owner_updates;
drop table if exists notify_preferences;

-- ---------------------------------------------------------------------------------- 058 autonomy_events
select pg_temp.assert_empty('undo_tokens');
select pg_temp.assert_empty('agent_loops');
select pg_temp.assert_empty('agent_events');
select pg_temp.assert_empty('org_action_modes');
drop table if exists undo_tokens;
drop table if exists agent_loops;
drop table if exists agent_events;
drop table if exists org_action_modes;

-- ---------------------------------------------------------------------------------- migration records
delete from _migrations where name in (
  '20261107000058_autonomy_events.sql',
  '20261107000059_owner_crew_updates.sql',
  '20261107000060_connections_crm_buildium.sql',
  '20261107000061_agent_packs.sql',
  '20261107000062_pack_crew_roster.sql',
  '20261107000063_autonomy_on_connect.sql',
  '20261107000064_app_redesign.sql',
  '20261122000065_phone_agents.sql',
  '20261122000066_pricing_metering.sql',
  '20261129000067_regulated_industries.sql');

commit;

-- ---------------------------------------------------------------------------------- VERIFY (read only)
select
  not exists (select 1 from _migrations where name between '20261107000058' and '20261129000067~') as records_removed,
  to_regclass('public.agent_events') is null and to_regclass('public.pack_settings') is null
    and to_regclass('public.phone_calls') is null and to_regclass('public.actions') is null as tables_dropped,
  (select monthly_price_cents from plans where key = 'starter') <> 7900 as plans_restored,
  exists (select 1 from _migrations where name = '20261106000057_operations.sql') as still_has_057;
select table_name, column_name from information_schema.columns
where table_schema = 'public' and (table_name, column_name) in (
  ('office_connections', 'api_base'), ('email_oauth_states', 'want_calendar'), ('office_runs', 'instructions'),
  ('app_subscriptions', 'usage_line_item_id'), ('app_subscriptions', 'billing_interval'), ('agencies', 'industry_class'));
-- expect 0 rows
