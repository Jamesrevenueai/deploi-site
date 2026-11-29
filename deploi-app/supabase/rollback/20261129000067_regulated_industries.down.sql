-- Rollback of 20261129000067_regulated_industries.sql (run after _guard.sql, inside one transaction).
-- Refused while any organization is classified as regulated unless deploi.rollback_discard_data = 'on'
-- (dropping the column would silently lift forced Approval Mode for that organization).
do $$ begin
  if exists (select 1 from agencies where industry_class <> 'general') and coalesce(current_setting('deploi.rollback_discard_data', true), '') <> 'on' then
    raise exception 'refusing: % organization(s) are classified as regulated', (select count(*) from agencies where industry_class <> 'general');
  end if;
end $$;
alter table agencies drop column if exists industry_set_at, drop column if exists industry_set_by, drop column if exists industry_label, drop column if exists industry_class;
