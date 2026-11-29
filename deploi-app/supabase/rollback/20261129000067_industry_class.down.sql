-- Rollback of 20261129000067_industry_class.sql (run after _guard.sql, inside one transaction).
-- Dropping the columns removes self-declared and staff-set industry classes; the code then infers from the name only.
alter table agencies drop constraint if exists agencies_industry_class_chk;
alter table agencies drop constraint if exists agencies_industry_source_chk;
alter table agencies drop column if exists industry_class, drop column if exists industry_source, drop column if exists industry_set_by, drop column if exists industry_set_at;
