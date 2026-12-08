alter table public.phyto_inventory alter column quantity type numeric;
alter table public.profiles
  add column if not exists pesticide_license_number text,
  add column if not exists pesticide_license_expiry date;
alter table public.treatment_products add column if not exists requires_license boolean not null default false;
create table if not exists public.farm_operators(
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (btrim(name)<>''), license_number text, license_expiry date
);
create table if not exists public.farm_equipment(
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (btrim(name)<>''), type text not null, plate_or_serial text, last_calibration_date date,
  calibration_months int not null default 12 check(calibration_months between 1 and 120)
);
alter table public.farm_operators enable row level security;
alter table public.farm_equipment enable row level security;
revoke all on public.farm_operators,public.farm_equipment from public,anon,authenticated;
grant select,insert,update on public.farm_operators,public.farm_equipment to authenticated;
drop policy if exists operator_owner on public.farm_operators;
create policy operator_owner on public.farm_operators to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists equipment_owner on public.farm_equipment;
create policy equipment_owner on public.farm_equipment to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

alter table public.nutrition_treatments
  add column if not exists eppo_code text check(eppo_code ~ '^[A-Z0-9]{5}$'),
  add column if not exists bbch_stage smallint check(bbch_stage between 0 and 99),
  add column if not exists target_pest text,
  add column if not exists farm_operator_id uuid,
  add column if not exists equipment_id uuid,
  add column if not exists inventory_id uuid,
  add column if not exists mixture_liters numeric check(mixture_liters>0);
alter table public.treatment_register
  add column if not exists eppo_code text check(eppo_code ~ '^[A-Z0-9]{5}$'),
  add column if not exists bbch_stage smallint check(bbch_stage between 0 and 99),
  add column if not exists equipment_id uuid,
  add column if not exists equipment_name text,
  add column if not exists equipment_serial text,
  add column if not exists license_number text,
  add column if not exists license_expiry date,
  add column if not exists inventory_id uuid,
  add column if not exists mixture_liters numeric,
  add column if not exists inventory_used numeric,
  add column if not exists inventory_unit text,
  add column if not exists register_warnings text[] not null default '{}';

-- Lo scarico riguarda soltanto le esecuzioni del planner. Il servizio diretto gestisce il proprio lotto.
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
      then trim(i.registration_number)=trim(new.registration_number) else lower(trim(i.product_name))=lower(trim(new.product_name)) end);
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

-- Dopo l'inserimento effettivo, nella stessa transazione. Una collisione non produce movimenti.
create or replace function public.notebook_finish_execution() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.planner_execution_id is null then return new; end if;
  if new.inventory_used is not null then
    update public.phyto_inventory set quantity=quantity-new.inventory_used,updated_at=now()
      where id=new.inventory_id and garden_id=new.garden_id and user_id=new.user_id and quantity>=new.inventory_used;
    if not found then raise exception 'Scorta cambiata, riprovare'; end if;
  end if;
  update public.nutrition_treatments t set status='completed',actual_application_date=new.treatment_date
    where t.id::text=new.planner_execution_id and t.garden_id=new.garden_id and t.product_type='treatment'
    and exists(select from public.gardens g where g.id=t.garden_id and g.user_id=new.user_id);
  return new;
end $$;
drop trigger if exists notebook_prepare_execution on public.treatment_register;
create trigger notebook_prepare_execution before insert on public.treatment_register for each row execute function public.notebook_prepare_execution();
drop trigger if exists notebook_finish_execution on public.treatment_register;
create trigger notebook_finish_execution after insert on public.treatment_register for each row execute function public.notebook_finish_execution();
