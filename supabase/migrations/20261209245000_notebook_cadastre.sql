-- The normalized register already exists on installations upgraded from the persistence branch.
do $cadastre_migration$
begin
  if to_regclass('public.notebook_cadastre_register') is not null then return; end if;
create table public.notebook_cadastral_parcels (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  parcel_data jsonb not null
);
create index notebook_cadastral_parcels_garden on public.notebook_cadastral_parcels(garden_id,id);
alter table public.notebook_cadastral_parcels enable row level security;
revoke all on public.notebook_cadastral_parcels from public, anon, authenticated;
grant select on public.notebook_cadastral_parcels to authenticated;
create policy notebook_cadastre_read on public.notebook_cadastral_parcels for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.save_notebook_cadastral_parcels(p_garden uuid,p_rows jsonb,p_expected jsonb default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  item jsonb;
  allocation jsonb;
  saved jsonb;
  row_id uuid;
  area numeric;
  plot_area numeric;
  cycle_id uuid;
  reference_parts text[];
  linked record;
begin
  perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and g.archived_at is null for update;
  if not found then raise exception 'Orto non disponibile per la registrazione'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200
    or (p_expected is not null and jsonb_array_length(p_rows)<>1)
  then raise exception 'Verifica le particelle da salvare'; end if;

  for item in select value from jsonb_array_elements(p_rows) loop
    row_id := (item->>'id')::uuid;
    plot_area := (item->>'area')::numeric;
    if row_id is null or plot_area is null or plot_area<=0 or plot_area>99999999
      or coalesce(length(btrim(item->>'municipality')),0) not between 1 and 100
      or coalesce(item->>'belfiore','!') !~ '^(|[A-Z][0-9]{3})$'
      or coalesce(length(item->>'section'),99)>12
      or coalesce(length(btrim(item->>'sheet')),0) not between 1 and 20
      or coalesce(length(btrim(item->>'number')),0) not between 1 and 20
      or coalesce(length(item->>'subparcel'),99)>20
      or jsonb_typeof(item->'allocations') is distinct from 'array'
    then raise exception 'Verifica riferimenti catastali e superficie'; end if;

    select parcel_data into saved from public.notebook_cadastral_parcels where id=row_id and garden_id=p_garden;
    if saved is not distinct from item then continue; end if;
    if saved is distinct from p_expected then raise exception 'Particella modificata in un’altra sessione. Rileggi il Catasto.'; end if;

    select array_agg(regexp_replace(upper(btrim(item->>key)), '^0+([0-9])', '\1') order by ordinality)
      into reference_parts from unnest(array['section','sheet','number','subparcel']) with ordinality as fields(key,ordinality);
    if exists (
      select from public.notebook_cadastral_parcels p where p.garden_id=p_garden and p.id<>row_id
        and (upper(btrim(p.parcel_data->>'municipality'))=upper(btrim(item->>'municipality'))
          or (item->>'belfiore'<>'' and p.parcel_data->>'belfiore'=item->>'belfiore'))
        and reference_parts=(select array_agg(regexp_replace(upper(btrim(p.parcel_data->>key)), '^0+([0-9])', '\1') order by ordinality)
          from unnest(array['section','sheet','number','subparcel']) with ordinality as fields(key,ordinality))
    ) then raise exception 'Questa particella catastale è già presente'; end if;

    if (select count(distinct value->>'cycleId') from jsonb_array_elements(item->'allocations'))
      <> jsonb_array_length(item->'allocations') then raise exception 'Unità produttiva duplicata o mancante'; end if;
    for allocation in select value from jsonb_array_elements(item->'allocations') loop
      cycle_id := (allocation->>'cycleId')::uuid;
      area := (allocation->>'area')::numeric;
      select c.cultivated_ha,(c.fields->>'start')::date as start_on,(c.fields->>'end')::date as end_on
        into linked from public.notebook_production_cycles c where c.id=cycle_id and c.garden_id=p_garden for share;
      if not found or linked.start_on is null or linked.end_on is null or linked.start_on>linked.end_on
        or area is null or area<=0 or area>plot_area
      then raise exception 'Verifica l’unità produttiva e la superficie assegnata'; end if;
      if area+coalesce((select sum((a.value->>'area')::numeric) from public.notebook_cadastral_parcels p
        cross join lateral jsonb_array_elements(p.parcel_data->'allocations') a
        where p.garden_id=p_garden and p.id<>row_id and (a.value->>'cycleId')::uuid=cycle_id),0)>linked.cultivated_ha+0.00000001
      then raise exception 'La superficie assegnata supera la superficie coltivata'; end if;
      if (select sum((a.value->>'area')::numeric) from jsonb_array_elements(item->'allocations') a
        join public.notebook_production_cycles c on c.id=(a.value->>'cycleId')::uuid and c.garden_id=p_garden
        where (c.fields->>'start')::date<=linked.start_on and (c.fields->>'end')::date>=linked.start_on)>plot_area+0.00000001
      then raise exception 'Le assegnazioni contemporanee superano la superficie catastale'; end if;
    end loop;

    insert into public.notebook_cadastral_parcels(id,garden_id,parcel_data)
      values(row_id,p_garden,item)
      on conflict (id) do update set parcel_data=excluded.parcel_data
      where notebook_cadastral_parcels.garden_id=p_garden;
    if not found then raise exception 'Identificativo particella già utilizzato'; end if;
  end loop;
end;
$$;
revoke all on function public.save_notebook_cadastral_parcels(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_notebook_cadastral_parcels(uuid,jsonb,jsonb) to authenticated;
end;
$cadastre_migration$;
