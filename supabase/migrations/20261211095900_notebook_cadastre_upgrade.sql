-- A previous local/pilot schema stored each complete parcel in parcel_data.
-- Retain the original table, policies and bytes so reconciliation can verify every row.
do $$
declare old_constraint text;
begin
  if exists(select from information_schema.columns where table_schema='public' and table_name='notebook_cadastral_parcels'
      and column_name='parcel_data' and data_type='jsonb') then
    alter table public.notebook_cadastral_parcels rename to notebook_cadastre_legacy_archive;
    for old_constraint in select conname from pg_constraint where conrelid='public.notebook_cadastre_legacy_archive'::regclass
      and conname like 'notebook_cadastral_parcels_%' loop
      execute format('alter table public.notebook_cadastre_legacy_archive rename constraint %I to %I',
        old_constraint,replace(old_constraint,'notebook_cadastral_parcels_','notebook_cadastre_legacy_'));
    end loop;
    revoke insert,update,delete,truncate on public.notebook_cadastre_legacy_archive from public,anon,authenticated;
    if to_regprocedure('public.save_notebook_cadastral_parcels(uuid,jsonb,jsonb)') is not null then
      revoke execute on function public.save_notebook_cadastral_parcels(uuid,jsonb,jsonb) from public,anon,authenticated;
    end if;
  end if;
end $$;
