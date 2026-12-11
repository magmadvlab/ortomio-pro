-- A single MVCC snapshot for display, controls and authorized full-notebook exports.
create function public.notebook_register_report(p_garden uuid,p_from date,p_to date) returns jsonb
language sql stable security invoker set search_path='' as $$
  with cycles as (
    select c.id,c.fields,c.campaign,c.parcel_id from public.notebook_production_cycles c where c.garden_id=p_garden
    and (p_from is null or (c.fields->>'end')::date>=p_from) and (p_to is null or (c.fields->>'start')::date<=p_to)
  ), records as (
    select 'Catasto attuale' as section,p.id,'' as day,p.municipality as plot,
      concat_ws(' / ',p.section,p.sheet,p.number,nullif(p.subparcel,'')) as label,p.area::text||' ha' as detail
    from public.notebook_cadastral_parcels p where p.garden_id=p_garden
    union all
    select 'Assegnazioni catastali',c.id,c.fields->>'start',concat_ws(' / ',p.municipality,p.sheet,p.number),
      c.fields->>'name',concat_ws(' · ',c.fields->>'crop',a.area::text||' ha',c.fields->>'end')
    from public.notebook_cadastral_assignments a join cycles c on c.id=a.cycle_id
    join public.notebook_cadastral_parcels p on p.id=a.parcel_id where a.garden_id=p_garden
    union all
    select 'Rotazioni catastali',r.id,l.snapshot->>'start',concat_ws(' / ',l.snapshot->>'municipality',l.snapshot->>'sheet',l.snapshot->>'number'),
      l.snapshot->>'crop',concat_ws(' · ',r.campaign,l.snapshot->>'name',l.snapshot->>'end')
    from public.notebook_cadastral_rotations r join public.notebook_cadastral_rotation_cycles l on l.rotation_id=r.id
    where r.garden_id=p_garden and (p_from is null or r.campaign>=extract(year from p_from)) and (p_to is null or r.campaign<=extract(year from p_to))
    union all
    select 'Rotazioni storiche del browser',r.id,ph->>'start',entry->>'label',ph->>'crop',concat_ws(' · ',r.campaign,ph->>'name',ph->>'end')
    from public.notebook_legacy_rotations r cross join lateral jsonb_array_elements(r.payload->'rotations') entry
    cross join lateral jsonb_array_elements(entry->'phases') ph where r.garden_id=p_garden
    and (p_from is null or r.campaign>=extract(year from p_from)) and (p_to is null or r.campaign<=extract(year from p_to))
    union all
    select 'Aree omogenee di fertilizzazione',a.id,a.campaign::text,a.name,coalesce(s.name,a.plan_id::text),
      concat_ws(' · ',a.soil,a.irrigation,string_agg(c.fields->>'name',', ' order by c.id))
    from public.notebook_fertilization_areas a join public.notebook_fertilization_area_cycles l on l.area_id=a.id
    join public.notebook_production_cycles c on c.id=l.cycle_id left join public.nutrition_schedules s on s.id=a.plan_id and s.garden_id=a.garden_id
    where a.garden_id=p_garden and (p_from is null or a.campaign>=extract(year from p_from)) and (p_to is null or a.campaign<=extract(year from p_to))
    group by a.id,s.name
  ), sections as (
    select section,jsonb_agg(jsonb_build_array(coalesce(day,''),coalesce(plot,''),coalesce(label,''),coalesce(detail,'')) order by day,plot,label,id,detail) as rows
    from records group by section
  ) select coalesce(jsonb_agg(jsonb_build_object('title',section,'rows',rows) order by section),'[]') from sections;
$$;
revoke all on function public.notebook_register_report(uuid,date,date) from public,anon;
grant execute on function public.notebook_register_report(uuid,date,date) to authenticated, service_role;
