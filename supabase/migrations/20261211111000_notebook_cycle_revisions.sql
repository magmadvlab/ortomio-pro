alter table public.notebook_production_cycles add column revision bigint not null default 1;
revoke insert,update on public.notebook_production_cycles from authenticated;
create function public.notebook_cycle_payload(c public.notebook_production_cycles) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id,'parcel',c.parcel_id,'year',c.campaign,'area',c.cultivated_ha,'fields',c.fields,
    'protocolChanges',c.protocol_changes,'flags',to_jsonb(c.flags));
$$;
create function public.save_notebook_cycles(p_garden uuid,p_rows jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare item jsonb; body jsonb; unit public.notebook_production_cycles; expected bigint;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_cycles'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    expected:=(item->>'revision')::bigint;
    perform public.lock_notebook_register(p_garden,expected,'gardens');
    body:=(item-'revision') || jsonb_build_object('protocolChanges',coalesce(item->'protocolChanges','[]'));
    if nullif(btrim(body#>>'{fields,name}'),'') is null or nullif(btrim(body#>>'{fields,crop}'),'') is null
      or (body#>>'{fields,start}')::date is null or (body#>>'{fields,end}')::date is null
      or (body#>>'{fields,start}')::date>(body#>>'{fields,end}')::date
      or jsonb_typeof(body->'flags') is distinct from 'array'
      or not exists(select from public.farm_parcels where id=(body->>'parcel')::uuid and garden_id=p_garden) then raise exception 'invalid_cycle'; end if;
    select * into unit from public.notebook_production_cycles where id=(body->>'id')::uuid and garden_id=p_garden for update;
    if found and public.notebook_cycle_payload(unit)=body then continue; end if;
    if expected<>coalesce(unit.revision,0) then raise exception 'revision_conflict'; end if;
    insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields,protocol_changes,flags)
    values((body->>'id')::uuid,p_garden,(body->>'parcel')::uuid,(body->>'year')::smallint,(body->>'area')::numeric,
      body->'fields',body->'protocolChanges',array(select jsonb_array_elements_text(body->'flags')))
    on conflict(id) do update set parcel_id=excluded.parcel_id,campaign=excluded.campaign,cultivated_ha=excluded.cultivated_ha,
      fields=excluded.fields,protocol_changes=excluded.protocol_changes,flags=excluded.flags,revision=notebook_production_cycles.revision+1
      where notebook_production_cycles.garden_id=p_garden;
    if not found then raise exception 'cycle_conflict'; end if;
  end loop;
end $$;
revoke all on function public.save_notebook_cycles(uuid,jsonb) from public,anon;
grant execute on function public.save_notebook_cycles(uuid,jsonb) to authenticated;
