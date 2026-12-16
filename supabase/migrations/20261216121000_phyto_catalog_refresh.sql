-- The API role uses safe updates. Replace only editions up to the validated
-- source date, under the same advisory lock as the initial import.
create or replace function public.publish_phyto_catalog(p_source_date date,p_rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare previous_date date; previous_count int; n int;
begin
  perform pg_advisory_xact_lock(1627081910);
  select max(source_date),count(*) into previous_date,previous_count from public.phyto_catalog;
  if p_source_date is null or p_source_date>current_date or p_source_date<previous_date
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)<greatest(15000,previous_count*0.9)
    then raise exception 'Invalid catalog release'; end if;

  -- An unchanged edition must not rewrite the table. Compare the contents
  -- as well, so corrections published under the same date are still applied.
  if previous_date=p_source_date and previous_count=jsonb_array_length(p_rows)
    and not exists (
      select registration_number,name,active_ingredient,status,authorization_expires,revoked_from,source_date
      from public.phyto_catalog
      except
      select registration_number,name,active_ingredient,status,authorization_expires,revoked_from,p_source_date
      from jsonb_to_recordset(p_rows) as r(registration_number text,name text,active_ingredient text,status text,authorization_expires date,revoked_from date)
    ) then return previous_count; end if;

  delete from public.phyto_catalog where source_date<=p_source_date;
  insert into public.phyto_catalog(registration_number,name,active_ingredient,status,authorization_expires,revoked_from,source_date)
  select r.registration_number,r.name,r.active_ingredient,r.status,r.authorization_expires,r.revoked_from,p_source_date
  from jsonb_to_recordset(p_rows) as r(registration_number text,name text,active_ingredient text,status text,authorization_expires date,revoked_from date);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.publish_phyto_catalog(date,jsonb) from public,anon,authenticated;
grant execute on function public.publish_phyto_catalog(date,jsonb) to service_role;
