-- $149 Deploi Growth Audit requests from getdeploi.com/growth-audit (founder decision 2, 2026-11-29).
-- Same shape as the office sign-up (migration 065): the anon role has no table access and inserts only through this
-- SECURITY DEFINER function, which validates every field. A request lands as a prospect (service_interest
-- 'growth_audit') with one inbound touch, for the founder to deliver by hand. Healthcare, legal and financial
-- businesses are refused here as well as in the form and the API: audits are not offered to them yet.
create or replace function public_create_audit_request(
  p_business text, p_website text, p_industry text, p_email text, p_name text, p_message text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_business text; v_site text; v_industry text; v_tags text[];
begin
  if p_email is null or p_email !~* '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'invalid email'; end if;
  v_industry := case when p_industry in ('retail', 'home_services', 'professional_services', 'hospitality', 'real_estate', 'other') then p_industry
                     when p_industry in ('healthcare', 'legal', 'financial') then 'excluded' else null end;
  if v_industry is null then raise exception 'invalid industry'; end if;
  if v_industry = 'excluded' then raise exception 'industry not available'; end if;
  v_site := case when p_website ~* '^https?://[^\s/]+\.[^\s]+' then left(p_website, 500) else null end;
  if v_site is null then raise exception 'invalid website'; end if;
  v_business := coalesce(nullif(left(trim(p_business), 200), ''), null);
  if v_business is null then raise exception 'invalid business'; end if;
  v_tags := array['Growth audit', initcap(replace(v_industry, '_', ' '))];
  select id into v_id from prospects where lower(email) = lower(p_email) and lower(agency_name) = lower(v_business) limit 1;
  if v_id is null then
    insert into prospects (agency_name, owner_name, email, state, source, stage, service_interest, tags, website_url, website_details)
    values (v_business, nullif(left(trim(coalesce(p_name, '')), 120), ''), p_email, '', 'site', 'new', 'growth_audit', v_tags, v_site,
            jsonb_build_object('industry', v_industry, 'audit_requested_at', now()))
    returning id into v_id;
  else
    update prospects set service_interest = 'growth_audit', tags = (select array(select distinct t from unnest(tags || v_tags) t)),
      website_url = coalesce(website_url, v_site), website_details = website_details || jsonb_build_object('industry', v_industry, 'audit_requested_at', now())
    where id = v_id;
  end if;
  insert into touches (prospect_id, channel, direction, subject, body, meta)
  values (v_id, 'site', 'inbound', 'Growth audit request', left(p_message, 2000), jsonb_build_object('source', 'site', 'industry', v_industry, 'website', v_site));
  return v_id;
end $$;
revoke all on function public_create_audit_request(text,text,text,text,text,text) from public;
grant execute on function public_create_audit_request(text,text,text,text,text,text) to anon, authenticated, service_role;
