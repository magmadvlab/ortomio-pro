create table public.notebook_monitoring_register (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  id uuid not null,
  sequence bigint generated always as identity,
  recorded_on date not null,
  payload jsonb not null,
  primary key (garden_id,id),
  unique (garden_id,sequence),
  check (jsonb_typeof(payload)='object' and (payload->>'id')::uuid=id and (payload->>'date')::date=recorded_on)
);
alter table public.notebook_monitoring_register enable row level security;
revoke all on public.notebook_monitoring_register from public, anon, authenticated;
grant select on public.notebook_monitoring_register to authenticated;
create policy monitoring_register_read on public.notebook_monitoring_register for select to authenticated
  using (exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.append_notebook_monitoring(p_garden uuid,p_expected bigint,p_records jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  r jsonb;
  record_id uuid;
  v_parcel uuid;
  lot uuid;
  day date;
  kind text;
begin
  perform 1 from public.gardens g
    where g.id=p_garden and g.user_id=auth.uid() and g.archived_at is null for update;
  if not found then raise exception 'monitoring_garden_unavailable'; end if;
  if p_expected is distinct from coalesce((select max(sequence) from public.notebook_monitoring_register where garden_id=p_garden),0)
  then raise exception 'monitoring_register_changed'; end if;
  for r in select value from jsonb_array_elements(p_records) loop
    record_id := (r->>'id')::uuid;
    v_parcel := nullif(r->>'parcel','')::uuid;
    lot := nullif(r->>'lotId','')::uuid;
    day := (r->>'date')::date;
    kind := r->>'kind';
    if v_parcel is not null and not exists(select from public.farm_parcels p where p.id=v_parcel and p.garden_id=p_garden)
      or exists(select from jsonb_array_elements_text(coalesce(r->'parcels','[]')) x
        where not exists(select from public.farm_parcels p where p.id=x::uuid and p.garden_id=p_garden))
      or lot is not null and not exists(select from public.notebook_material_lots l where l.id=lot and l.garden_id=p_garden)
    then raise exception 'monitoring_reference_outside_garden'; end if;
    case kind
    when 'area' then
      insert into public.notebook_monitoring_areas(id,garden_id,valid_from,name,crop,pests)
        values(record_id,p_garden,day,r->>'name',r->>'crop',array(select jsonb_array_elements_text(r->'pests')));
      insert into public.notebook_monitoring_area_parcels(garden_id,area_id,parcel_id)
        select p_garden,record_id,x::uuid from jsonb_array_elements_text(r->'parcels') x;
    when 'soglia' then
      insert into public.notebook_monitoring_thresholds(id,garden_id,parcel_id,area_id,valid_from,crop,pest,method,value,source,active)
        values(record_id,p_garden,v_parcel,(r->>'areaId')::uuid,day,r->>'crop',r->>'pest',r->>'method',
          (r->>'value')::numeric,r->>'source',(r->>'active')::boolean);
    when 'posa' then
      insert into public.notebook_trap_installations(id,garden_id,parcel_id,installed_on,code,crop,pest,lot_id,variety,cultivation,cultivation_start,cultivation_end)
        values(record_id,p_garden,v_parcel,day,r->>'code',r->>'crop',r->>'pest',lot,r->>'variety',r->>'cultivation',
          (r->>'start')::date,(r->>'end')::date);
    when 'rilievo' then
      insert into public.notebook_monitoring_readings(id,garden_id,parcel_id,observed_on,crop,pest,method,value,trap_code,lot_id,
        threshold_id,installation_id,variety,cultivation,cultivation_start,cultivation_end,pending_confirmation)
        values(record_id,p_garden,v_parcel,day,r->>'crop',r->>'pest',r->>'method',(r->>'value')::numeric,nullif(r->>'trap',''),lot,
          nullif(r->>'thresholdId','')::uuid,(r->>'installationId')::uuid,r->>'variety',r->>'cultivation',
          (r->>'start')::date,(r->>'end')::date,coalesce((r->>'pending')::boolean,false));
    when 'manutenzione' then
      insert into public.notebook_trap_events(id,garden_id,installation_id,occurred_on,action)
        values(record_id,p_garden,(r->>'installationId')::uuid,day,
          case r->>'action' when 'Rimozione' then 'rimozione' when 'Sostituzione erogatore di feromone' then 'sostituzione_erogatore' end);
    when 'conferma' then
      insert into public.notebook_monitoring_confirmations(id,garden_id,reading_id,observed_on,confirmed_on)
        values(record_id,p_garden,(r->>'readingId')::uuid,
          (select observed_on from public.notebook_monitoring_readings where garden_id=p_garden and id=(r->>'readingId')::uuid),day);
    when 'motivazione' then
      insert into public.notebook_treatment_readings(id,garden_id,treatment_id,treatment_revision,treated_on,reading_id,observed_on)
        values(record_id,p_garden,(r->>'treatmentId')::uuid,(r->>'revision')::int,day,(r->>'readingId')::uuid,
          (select observed_on from public.notebook_monitoring_readings where garden_id=p_garden and id=(r->>'readingId')::uuid));
    when 'ispezione' then
      if v_parcel is null and coalesce(jsonb_array_length(r->'parcels'),0)=0 or nullif(btrim(r->>'notes'),'') is null
      then raise exception 'monitoring_inspection_incomplete'; end if;
    else raise exception 'monitoring_kind_unknown';
    end case;
    insert into public.notebook_monitoring_register(garden_id,id,recorded_on,payload)
      values(p_garden,record_id,day,r);
  end loop;
end;
$$;
revoke all on function public.append_notebook_monitoring(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.append_notebook_monitoring(uuid,bigint,jsonb) to authenticated;
