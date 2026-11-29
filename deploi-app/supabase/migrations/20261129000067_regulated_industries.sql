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
