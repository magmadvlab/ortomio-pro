alter table public.notebook_settings add column print_partial_areas boolean not null default false;

create or replace function public.notebook_capture_operation_area() returns trigger
language plpgsql set search_path='' as $$
begin
  new.details := new.details - 'wholeParcel';
  if new.details ? 'fraction' and (jsonb_typeof(new.details->'fraction') <> 'string'
    or length(btrim(new.details->>'fraction')) not between 1 and 500) then
    raise exception 'Descrizione della porzione non valida.';
  end if;
  if new.details ? 'effectiveAreaSqm' then
    new.details := new.details || jsonb_build_object('wholeParcel',
      public.notebook_validate_area(new.garden_id,new.parcel_ids,new.details->'effectiveAreaSqm'));
  end if;
  if new.details ? 'bufferAreaSqm' then
    if jsonb_typeof(new.details->'bufferAreaSqm') <> 'number' or (new.details->>'bufferAreaSqm')::numeric<=0 then
      raise exception 'Indica una superficie positiva per la fascia esclusa.';
    end if;
    perform public.notebook_validate_area(new.garden_id,new.parcel_ids,
      to_jsonb(coalesce((new.details->>'effectiveAreaSqm')::numeric,0)+(new.details->>'bufferAreaSqm')::numeric));
  end if;
  return new;
end $$;

-- Existing evidence edits use the same revision and replay checks.
do $$
declare definition text:=pg_get_functiondef('public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb)'::regprocedure);
begin
  if strpos(definition,'''cropHa'',''fraction''')=0 or strpos(definition,'''cropHa'',''waterArea''')=0 then
    raise exception 'unexpected_detail_definition';
  end if;
  execute replace(replace(definition,'''cropHa'',''fraction''','''bufferAreaSqm'',''cropHa'',''fraction'''),
    '''cropHa'',''waterArea''','''bufferAreaSqm'',''cropHa'',''waterArea''');
end $$;
