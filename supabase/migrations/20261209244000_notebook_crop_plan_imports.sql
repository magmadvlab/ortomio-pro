create table public.notebook_crop_plan_imports (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  cycle_ids uuid[] not null check (cardinality(cycle_ids) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (garden_id, id)
);

create index notebook_crop_plan_imports_garden on public.notebook_crop_plan_imports (garden_id, created_at desc, id);
alter table public.notebook_crop_plan_imports enable row level security;
revoke all on public.notebook_crop_plan_imports from public, anon, authenticated;
grant select on public.notebook_crop_plan_imports to authenticated;

create policy crop_plan_import_read on public.notebook_crop_plan_imports for select to authenticated
  using(exists(select from public.gardens g where g.id = garden_id and g.user_id = auth.uid()));

create function public.import_notebook_crop_plan(p_garden uuid, p_id uuid, p_file text, p_rows jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  ids uuid[] := '{}';
  incoming uuid[];
  prior public.notebook_crop_plan_imports%rowtype;
  start_on date;
  end_on date;
  hectares numeric;
  plot_id uuid;
begin
  perform 1 from public.gardens g where g.id = p_garden and g.user_id = auth.uid() and g.archived_at is null for update;
  if not found then raise exception 'Orto non disponibile per l’importazione'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500
    then raise exception 'Indica da 1 a 500 righe'; end if;
  select array_agg((value->>'id')::uuid order by ordinality) into incoming
    from jsonb_array_elements(p_rows) with ordinality;
  select * into prior from public.notebook_crop_plan_imports where garden_id = p_garden and id = p_id;
  if found then
    if prior.cycle_ids is distinct from incoming or prior.file_name is distinct from p_file
      then raise exception 'Identificativo importazione già utilizzato'; end if;
    return p_id;
  end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    plot_id := (item->>'parcel')::uuid;
    start_on := (item->>'start')::date;
    end_on := (item->>'end')::date;
    hectares := (item->>'area')::numeric;
    if start_on is null or end_on is null or start_on > end_on
      or extract(year from start_on) not between 1900 and 2200
      or hectares is null or hectares <= 0 or hectares >= 'Infinity'::numeric
      or coalesce(length(btrim(item->>'name')),0) not between 1 and 200
      or coalesce(length(btrim(item->>'crop')),0) not between 1 and 200
      or coalesce(length(item->>'variety'),0) > 200 or coalesce(length(item->>'code'),0) > 200
      or not exists(select from public.farm_parcels where id = plot_id and garden_id = p_garden)
      then raise exception 'Verifica appezzamento, unità produttiva, coltura, superficie e date'; end if;
    if exists(select from public.notebook_production_cycles c where c.garden_id = p_garden and c.parcel_id = plot_id
      and c.fields->>'start' = start_on::text and c.fields->>'end' = end_on::text
      and lower(c.fields->>'name') = lower(btrim(item->>'name')) and lower(c.fields->>'crop') = lower(btrim(item->>'crop')))
      then raise exception 'Il piano contiene un ciclo già registrato'; end if;
    insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
      values((item->>'id')::uuid,p_garden,plot_id,extract(year from start_on)::int,hectares,
        jsonb_build_object('name',btrim(item->>'name'),'code',coalesce(btrim(item->>'code'),''),
          'crop',btrim(item->>'crop'),'variety',coalesce(btrim(item->>'variety'),''),
          'start',start_on::text,'end',end_on::text,'confirmed','yes'));
    ids := array_append(ids, (item->>'id')::uuid);
  end loop;
  insert into public.notebook_crop_plan_imports(id,garden_id,file_name,cycle_ids) values(p_id,p_garden,p_file,ids);
  return p_id;
end;
$$;
revoke all on function public.import_notebook_crop_plan(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.import_notebook_crop_plan(uuid, uuid, text, jsonb) to authenticated;
