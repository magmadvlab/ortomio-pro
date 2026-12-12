-- Run with psql against the isolated database after migrations, before browser QA.
-- This verifies schema prerequisites only. Access checks still require distinct users.
\set ON_ERROR_STOP on
begin read only;
do $$
declare
  item text;
  required_tables text[] := array[
    'mechanical_work_register','diary_events','irrigation_zones','manual_irrigation_plans',
    'watering_logs','fertilizer_application_logs','phyto_inventory','fertilizer_inventory',
    'notebook_fertilizer_movements','treatment_register','notebook_documents','bio_certifications',
    'garden_tasks','ai_suggestions','ndvi_data_cache','prescription_maps','prescription_zones',
    'smart_devices','smart_device_commands','smart_device_automation_logs','notebook_production_cycles',
    'notebook_operation_records','notebook_stock_movements','notebook_settings','farm_parcels'
  ];
begin
  foreach item in array required_tables loop
    if not exists (
      select from pg_class c
      where c.relnamespace='public'::regnamespace and c.relname=item
        and c.relkind in ('r','p') and c.relrowsecurity
        and exists(select from pg_policy p where p.polrelid=c.oid)
    ) then raise exception 'Missing table, RLS or policy: %',item; end if;
  end loop;
  foreach item in array array['accept_planner_suggestion','create_prescription_map_atomic',
    'notebook_register_report','set_mechanical_campaign_lock'] loop
    if not exists (
      select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=item
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
    ) then raise exception 'Missing RPC or authenticated grant: %',item; end if;
  end loop;
  if not exists(select from storage.buckets where id='notebook-private' and public=false)
    then raise exception 'Private notebook bucket missing or public'; end if;
  raise notice 'Verified % tables with RLS and policies, 4 RPCs and private storage bucket',cardinality(required_tables);
end $$;
rollback;
