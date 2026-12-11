alter table public.notebook_stock_activation alter constraint notebook_stock_activation_confirmed_by_fkey deferrable initially deferred;
alter table public.notebook_legacy_snapshots alter constraint notebook_legacy_snapshots_source_user_fkey deferrable initially deferred;

create function public.keep_shared_notebook_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from auth.users where id=old.user_id) then return old; end if;
  if exists(select from public.notebook_production_cycles where garden_id=old.id)
    or exists(select from public.notebook_delivery_sites where garden_id=old.id)
    or exists(select from public.notebook_cadastral_parcels where garden_id=old.id)
    or exists(select from public.notebook_cadastral_rotations where garden_id=old.id)
    or exists(select from public.notebook_fertilization_areas where garden_id=old.id)
    or exists(select from public.notebook_irrigation_areas where garden_id=old.id)
    or exists(select from public.notebook_legacy_snapshots where garden_id=old.id)
    or exists(select from public.notebook_material_lots where garden_id=old.id)
    or exists(select from public.notebook_monitoring_register where garden_id=old.id)
    or exists(select from public.notebook_fertilizer_movements where garden_id=old.id)
    or exists(select from public.notebook_seed_movements where garden_id=old.id)
    or exists(select from public.notebook_seedling_movements where garden_id=old.id)
    then raise exception 'garden_history_requires_archive'; end if;
  if to_regclass('public.notebook_cadastre_legacy_archive') is not null then
    if exists(select from public.notebook_cadastre_legacy_archive where garden_id=old.id) then raise exception 'garden_history_requires_archive'; end if;
  end if;
  return old;
end $$;
revoke all on function public.keep_shared_notebook_history() from public,anon,authenticated;
create trigger keep_shared_notebook_history before delete on public.gardens for each row execute function public.keep_shared_notebook_history();

-- Extend the all-campaign server export in the same statement snapshot.
alter function public.notebook_private_copy(uuid,uuid) rename to notebook_private_copy_base;
revoke all on function public.notebook_private_copy_base(uuid,uuid) from public,anon,authenticated;
create function public.notebook_private_copy(p_garden uuid,p_owner uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare base jsonb; shared jsonb:='{}'; name text; rows jsonb;
begin
  if not exists(select from public.gardens where id=p_garden and user_id=p_owner) then return null; end if;
  base:=public.notebook_private_copy_base(p_garden,p_owner);
  foreach name in array array['notebook_production_cycles','notebook_delivery_sites','notebook_cadastral_parcels',
    'notebook_cadastral_assignments','notebook_cadastral_rotations','notebook_cadastral_rotation_cycles','notebook_legacy_rotations',
    'notebook_fertilization_areas','notebook_fertilization_area_cycles','notebook_irrigation_areas','notebook_monitoring_register',
    'notebook_material_lots','notebook_seed_movements','notebook_seedling_movements','notebook_fertilizer_movements',
    'fertilizer_inventory','seed_inventory','seedling_batches','notebook_stock_activation','notebook_legacy_snapshots',
    'notebook_document_links'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(row) order by to_jsonb(row)),''[]'') from public.%I row where garden_id=$1',name)
      into rows using p_garden;
    shared:=shared||jsonb_build_object(name,rows);
  end loop;
  if to_regclass('public.notebook_cadastre_legacy_archive') is not null then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.id),'[]') into rows from public.notebook_cadastre_legacy_archive a where garden_id=p_garden;
    shared:=shared||jsonb_build_object('notebook_cadastre_legacy_archive',rows);
  end if;
  select coalesce(jsonb_agg(to_jsonb(i) order by i.snapshot_id,i.position),'[]') into rows from public.notebook_legacy_items i
    join public.notebook_legacy_snapshots s on s.id=i.snapshot_id where s.garden_id=p_garden;
  shared:=shared||jsonb_build_object('notebook_legacy_items',rows);
  select coalesce(jsonb_agg(to_jsonb(e) order by e.id),'[]') into rows from public.notebook_material_exits e
    join public.notebook_material_lots l on e.lot_id=l.id where l.garden_id=p_garden;
  return base||jsonb_build_object('shared',shared||jsonb_build_object('notebook_material_exits',rows),
    'registers',public.notebook_register_report(p_garden,null,null));
end $$;
revoke all on function public.notebook_private_copy(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notebook_private_copy(uuid,uuid) to service_role;

