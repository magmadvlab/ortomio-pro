-- Catalogo pubblico del Ministero della Salute (IODL 2.0), separato dai prodotti aziendali.
create table if not exists public.phyto_catalog (
  registration_number text primary key check (registration_number ~ '^[0-9]{6}$'),
  name text not null check (btrim(name)<>''),
  active_ingredient text,
  status text not null check (btrim(status)<>''),
  authorization_expires date,
  revoked_from date,
  source_date date not null
);
alter table public.phyto_catalog enable row level security;
revoke all on public.phyto_catalog from public, anon, authenticated;
grant select on public.phyto_catalog to authenticated;
grant select,insert,delete on public.phyto_catalog to service_role;
drop policy if exists read_catalog on public.phyto_catalog;
create policy read_catalog on public.phyto_catalog for select to authenticated using (true);

-- Single transaction. A malformed, truncated or older release leaves the last complete edition intact.
create or replace function public.publish_phyto_catalog(p_source_date date,p_rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare previous_date date; previous_count int; n int;
begin
  perform pg_advisory_xact_lock(1627081910);
  select max(source_date),count(*) into previous_date,previous_count from public.phyto_catalog;
  if p_source_date is null or p_source_date>current_date or p_source_date<previous_date
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)<greatest(15000,previous_count*0.9)
    then raise exception 'Invalid catalog release'; end if;
  delete from public.phyto_catalog;
  insert into public.phyto_catalog(registration_number,name,active_ingredient,status,authorization_expires,revoked_from,source_date)
  select r.registration_number,r.name,r.active_ingredient,r.status,r.authorization_expires,r.revoked_from,p_source_date
  from jsonb_to_recordset(p_rows) as r(registration_number text,name text,active_ingredient text,status text,authorization_expires date,revoked_from date);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.publish_phyto_catalog(date,jsonb) from public,anon,authenticated;
grant execute on function public.publish_phyto_catalog(date,jsonb) to service_role;

create or replace function public.search_phyto_catalog(p_term text)
returns setof public.phyto_catalog language sql stable security invoker set search_path='' as $$
  with input as (select upper(btrim(p_term)) as term)
  select c.* from public.phyto_catalog c cross join input
  where case when term ~ '^[0-9]{1,6}$' then c.registration_number=lpad(term,6,'0')
        else length(term) between 2 and 100 and strpos(upper(c.name),term)>0 end
  order by (upper(c.name)=term) desc,
    (c.authorization_expires>=current_date and c.revoked_from is null
      and c.status not in ('Revocato','Sospeso','Scaduto')) desc nulls last,
    (strpos(upper(c.name),term)=1) desc,c.name,c.registration_number
  limit 20
$$;
revoke all on function public.search_phyto_catalog(text) from public,anon;
grant execute on function public.search_phyto_catalog(text) to authenticated;

alter table public.farm_parcels
  add column if not exists belfiore_code text not null default '' check (belfiore_code='' or belfiore_code ~ '^[A-Z][0-9]{3}$'),
  add column if not exists census_section text not null default '' check (census_section='' or census_section ~ '^[A-Z0-9]+$');
grant update(belfiore_code,census_section) on public.farm_parcels to authenticated;
drop index if exists public.farm_parcels_cadastral_unique;
create unique index farm_parcels_cadastral_unique on public.farm_parcels
  (garden_id,farm_id,upper(btrim(cadastral_municipality)),census_section,upper(btrim(sheet)),upper(btrim(parcel)),upper(btrim(subparcel))) where parcel<>'';
create unique index if not exists farm_parcels_belfiore_unique on public.farm_parcels
  (garden_id,farm_id,belfiore_code,census_section,upper(btrim(sheet)),upper(btrim(parcel)),upper(btrim(subparcel))) where parcel<>'' and belfiore_code<>'';

create or replace function public.capture_treatment_parcel()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  actual_zone uuid;
begin
  if tg_op='UPDATE' then
    if old.parcel_id is distinct from new.parcel_id or old.parcel_label is distinct from new.parcel_label
      or (old.parcel_id is not null and (old.garden_id is distinct from new.garden_id or old.user_id is distinct from new.user_id))
    then raise exception 'Il riferimento storico all’appezzamento è protetto'; end if;
    return new;
  end if;
  new.parcel_id := null;
  new.parcel_label := null;
  if new.garden_id is null then return new; end if;
  if new.field_row_id is not null then
    select r.zone_id into actual_zone from public.field_rows r where r.id=new.field_row_id and r.garden_id=new.garden_id;
    if not found then return new; end if;
  elsif new.bed_row_id is not null then
    select z.id into actual_zone from public.garden_rows b join public.garden_zones z on z.id=b.garden_zone_id
      where b.id=new.bed_row_id and z.garden_id=new.garden_id;
  else
    actual_zone := new.zone_id;
  end if;
  select p.id, concat_ws(' · ',p.name,nullif(p.pcg_reference,''),nullif(p.cadastral_municipality,''),
    nullif(p.belfiore_code,''),case when p.census_section<>'' then 'Sez. '||p.census_section end,
    case when p.sheet<>'' then 'Fg. '||p.sheet||' part. '||p.parcel||case when p.subparcel<>'' then ' sub. '||p.subparcel else '' end end)
    into new.parcel_id,new.parcel_label
    from public.farm_parcels p join public.farm_profiles f on f.id=p.farm_id
    join public.gardens g on g.id=p.garden_id and g.user_id=f.user_id
    where p.garden_id=new.garden_id and f.user_id=new.user_id
      and (p.field_row_id=new.field_row_id or p.zone_id=actual_zone)
    order by (p.field_row_id is not null) desc limit 1;
  return new;
end $$;

-- Confronta 17 e 000017 senza alterare i valori storici.
create or replace function public.notebook_prepare_execution() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  plan public.nutrition_treatments%rowtype;
  prod public.treatment_products%rowtype;
  op public.farm_operators%rowtype;
  eq public.farm_equipment%rowtype;
  stock public.phyto_inventory%rowtype;
  amount numeric;
  mass boolean;
  matches uuid[];
begin
  new.inventory_used:=null;
  new.inventory_unit:=null;
  new.register_warnings:='{}';
  if new.planner_execution_id is null then return new; end if;
  select * into plan from public.nutrition_treatments t where t.id::text=new.planner_execution_id
    and t.garden_id=new.garden_id and t.product_type='treatment'
    and exists(select from public.gardens g where g.id=t.garden_id and g.user_id=new.user_id) for update;
  if not found then return new; end if;
  if exists(select from public.treatment_register where garden_id=new.garden_id and planner_execution_id=new.planner_execution_id)
    then raise unique_violation using message='planner_execution_already_recorded'; end if;
  if plan.status='completed' then raise exception 'Trattamento già concluso'; end if;
  select * into prod from public.treatment_products where id=plan.product_id and garden_id=new.garden_id;
  new.registration_number:=coalesce(prod.registration_number,new.registration_number);
  new.pre_harvest_interval_days:=prod.preharvest_interval_days;
  new.active_ingredient:=prod.active_ingredient;
  new.target_pest:=coalesce(plan.target_pest,new.target_pest);
  new.eppo_code:=coalesce(plan.eppo_code,new.eppo_code);
  new.bbch_stage:=plan.bbch_stage;
  new.mixture_liters:=plan.mixture_liters;
  if plan.farm_operator_id is not null then
    select * into strict op from public.farm_operators where id=plan.farm_operator_id and user_id=new.user_id;
    new.operator_id:=op.id::text; new.operator_name:=op.name;
    new.license_number:=op.license_number; new.license_expiry:=op.license_expiry;
  else
    new.operator_id:=new.user_id::text;
    select coalesce(nullif(btrim(concat_ws(' ',first_name,last_name)),''),new.operator_name),pesticide_license_number,pesticide_license_expiry
      into new.operator_name,new.license_number,new.license_expiry from public.profiles where id=new.user_id;
  end if;
  if prod.requires_license and (new.license_expiry is null or new.license_expiry<new.treatment_date or nullif(btrim(new.license_number),'') is null) then
    new.register_warnings:=array_append(new.register_warnings,'Patentino mancante o scaduto alla data del trattamento');
  end if;
  if plan.equipment_id is not null then
    select * into strict eq from public.farm_equipment where id=plan.equipment_id and user_id=new.user_id;
    new.equipment_id:=eq.id; new.equipment_name:=eq.name; new.equipment_serial:=eq.plate_or_serial;
    if eq.last_calibration_date is null or eq.last_calibration_date>new.treatment_date or eq.last_calibration_date+make_interval(months=>eq.calibration_months)<new.treatment_date then
      new.register_warnings:=array_append(new.register_warnings,'Verifica taratura secondo la soglia configurata');
    end if;
  end if;
  -- Un lotto esplicito, oppure un solo candidato non ambiguo. Mai usare prodotti di un altro orto.
  select array_agg(id) into matches from public.phyto_inventory i where i.user_id=new.user_id and i.garden_id=new.garden_id
    and (plan.inventory_id is null or i.id=plan.inventory_id)
    and (case when nullif(trim(new.registration_number),'') is not null and nullif(trim(i.registration_number),'') is not null
      then case when trim(i.registration_number) ~ '^[0-9]{1,6}$' and trim(new.registration_number) ~ '^[0-9]{1,6}$'
        then lpad(trim(i.registration_number),6,'0')=lpad(trim(new.registration_number),6,'0')
        else trim(i.registration_number)=trim(new.registration_number) end else lower(trim(i.product_name))=lower(trim(new.product_name)) end);
  if coalesce(cardinality(matches),0)<>1 then
    new.register_warnings:=array_append(new.register_warnings,'Scarico sospeso. Verifica prodotto e lotto in magazzino');
    return new;
  end if;
  select * into strict stock from public.phyto_inventory where id=matches[1] and user_id=new.user_id and garden_id=new.garden_id for update;
  new.inventory_id:=stock.id; new.product_lot_code:=stock.lot_code; new.inventory_unit:=stock.quantity_unit;
  mass:=new.dosage_unit in ('g','kg','kg_per_ha','g_per_sqm','g_per_liter');
  amount:=new.dosage*case new.dosage_unit
    when 'g' then 1 when 'ml' then 1 when 'kg' then 1000 when 'L' then 1000
    when 'kg_per_ha' then new.area_treated/10 when 'l_per_ha' then new.area_treated/10
    when 'g_per_sqm' then new.area_treated
    when 'g_per_liter' then plan.mixture_liters when 'ml_per_liter' then plan.mixture_liters end;
  if stock.quantity_unit in ('L','kg') then amount:=amount/1000; end if;
  if amount is null or amount<=0 or mass<>(stock.quantity_unit in ('g','kg')) then
    new.register_warnings:=array_append(new.register_warnings,'Scarico sospeso. Verifica unità, superficie o volume miscela');
  elsif amount>stock.quantity then
    new.register_warnings:=array_append(new.register_warnings,'Scorta insufficiente. Nessuno scarico eseguito');
  else new.inventory_used:=amount;
  end if;
  return new;
end $$;
