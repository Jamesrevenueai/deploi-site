-- Regulated-industry lock (founder decision 5, 2026-11-29; docs/DEPLOI_ASSESSMENT.md C7).
-- An organization's industry class is self-declared at sign-up and correctable by Deploi staff. Healthcare, legal and
-- financial organizations run in forced Approval Mode: no agent acts, publishes, sends or changes anything without a
-- person's approval (enforced in code: lib/compliance/industry.ts and its callers). Null means "not declared": the
-- code then infers a class from the organization's name and treats a regulated match as regulated until staff confirm.
alter table agencies add column if not exists industry_class text;
alter table agencies drop constraint if exists agencies_industry_class_chk;
alter table agencies add constraint agencies_industry_class_chk check (industry_class is null or industry_class in ('general', 'healthcare', 'legal', 'financial'));
alter table agencies add column if not exists industry_source text;
alter table agencies drop constraint if exists agencies_industry_source_chk;
alter table agencies add constraint agencies_industry_source_chk check (industry_source is null or industry_source in ('self_declared', 'staff'));
alter table agencies add column if not exists industry_set_by text;
alter table agencies add column if not exists industry_set_at timestamptz;
comment on column agencies.industry_class is 'general | healthcare | legal | financial; null = not declared (inferred from the name; a regulated match is treated as regulated)';
