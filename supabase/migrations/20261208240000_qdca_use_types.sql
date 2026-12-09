-- Reg. (UE) 2023/564, allegato: tipi di utilizzo B (ambienti chiusi) e C (sementi).
-- Additiva: use_type null = trattamento di superfici (righe esistenti). Nessun valore inventato.
alter table public.treatment_register
  add column if not exists use_type text,
  add column if not exists structure_ref text,
  add column if not exists structure_volume_m3 numeric,
  add column if not exists structure_surface_m2 numeric,
  add column if not exists seed_quantity numeric,
  add column if not exists seed_quantity_unit text,
  add column if not exists seed_lot_code text;

alter table public.treatment_register
  drop constraint if exists treatment_register_use_type_check,
  add constraint treatment_register_use_type_check check (use_type is null or use_type in ('superfici','ambiente_chiuso','sementi')),
  drop constraint if exists treatment_register_structure_volume_check,
  add constraint treatment_register_structure_volume_check check (structure_volume_m3 is null or (structure_volume_m3>0 and structure_volume_m3::text not in ('NaN','Infinity'))),
  drop constraint if exists treatment_register_structure_surface_check,
  add constraint treatment_register_structure_surface_check check (structure_surface_m2 is null or (structure_surface_m2>0 and structure_surface_m2::text not in ('NaN','Infinity'))),
  drop constraint if exists treatment_register_seed_quantity_check,
  add constraint treatment_register_seed_quantity_check check (seed_quantity is null or (seed_quantity>0 and seed_quantity::text not in ('NaN','Infinity'))),
  drop constraint if exists treatment_register_seed_quantity_unit_check,
  add constraint treatment_register_seed_quantity_unit_check check (seed_quantity_unit is null or seed_quantity_unit in ('kg','t','n'));

alter table public.nutrition_treatments
  add column if not exists use_type text,
  add column if not exists structure_ref text,
  add column if not exists structure_volume_m3 numeric,
  add column if not exists structure_surface_m2 numeric,
  add column if not exists seed_quantity numeric,
  add column if not exists seed_quantity_unit text,
  add column if not exists seed_lot_code text;

alter table public.nutrition_treatments
  drop constraint if exists nutrition_treatments_use_type_check,
  add constraint nutrition_treatments_use_type_check check (use_type is null or use_type in ('superfici','ambiente_chiuso','sementi')),
  drop constraint if exists nutrition_treatments_structure_volume_check,
  add constraint nutrition_treatments_structure_volume_check check (structure_volume_m3 is null or (structure_volume_m3>0 and structure_volume_m3::text not in ('NaN','Infinity'))),
  drop constraint if exists nutrition_treatments_structure_surface_check,
  add constraint nutrition_treatments_structure_surface_check check (structure_surface_m2 is null or (structure_surface_m2>0 and structure_surface_m2::text not in ('NaN','Infinity'))),
  drop constraint if exists nutrition_treatments_seed_quantity_check,
  add constraint nutrition_treatments_seed_quantity_check check (seed_quantity is null or (seed_quantity>0 and seed_quantity::text not in ('NaN','Infinity'))),
  drop constraint if exists nutrition_treatments_seed_quantity_unit_check,
  add constraint nutrition_treatments_seed_quantity_unit_check check (seed_quantity_unit is null or seed_quantity_unit in ('kg','t','n'));

-- Il trigger del planner copia i nuovi campi dal piano al registro.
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
  new.area_identification_method:=coalesce(plan.area_identification_method,new.area_identification_method);
  new.surface_type:=coalesce(plan.surface_type,new.surface_type);
  new.use_type:=coalesce(plan.use_type,new.use_type);
  new.structure_ref:=coalesce(plan.structure_ref,new.structure_ref);
  new.structure_volume_m3:=coalesce(plan.structure_volume_m3,new.structure_volume_m3);
  new.structure_surface_m2:=coalesce(plan.structure_surface_m2,new.structure_surface_m2);
  new.seed_quantity:=coalesce(plan.seed_quantity,new.seed_quantity);
  new.seed_quantity_unit:=coalesce(plan.seed_quantity_unit,new.seed_quantity_unit);
  new.seed_lot_code:=coalesce(plan.seed_lot_code,new.seed_lot_code);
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

-- Rettifica con storico anche dei nuovi campi.
create or replace function public.revise_notebook_treatment(
  p_id uuid, p_patch jsonb, p_reason text, p_void boolean, p_expected_revision integer
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  original public.treatment_register;
  v public.treatment_register;
  next_revision integer;
  allowed text[]:=array['treatment_date','application_time','crop_name','product_name','active_ingredient',
    'dosage','dosage_unit','area_treated','target_pest','registration_number','product_lot_code',
    'pre_harvest_interval_days','bbch_stage','eppo_code','notes','method',
    'area_identification_method','surface_type','use_type','structure_ref','structure_volume_m3',
    'structure_surface_m2','seed_quantity','seed_quantity_unit','seed_lot_code'];
begin
  if nullif(btrim(p_reason),'') is null or length(btrim(p_reason))>1000 then raise exception 'Motivazione obbligatoria'; end if;
  if p_void is null or jsonb_typeof(p_patch) is distinct from 'object' or p_patch-allowed<>'{}'::jsonb
    or (p_void and p_patch<>'{}'::jsonb) then raise exception 'Campi non modificabili'; end if;
  select * into original from public.treatment_register where id=p_id and user_id=auth.uid() for update;
  if not found or original.voided_at is not null or original.revision_no is distinct from p_expected_revision
    then raise exception 'Versione non disponibile. Ricarica il quaderno.'; end if;
  v:=jsonb_populate_record(original,p_patch);
  if not p_void and (to_jsonb(v)=to_jsonb(original)
    or nullif(btrim(v.product_name),'') is null or nullif(btrim(v.crop_name),'') is null or v.treatment_date is null
    or (p_patch?'dosage' and (v.dosage is null or v.dosage<=0 or v.dosage::text in ('NaN','Infinity')))
    or (p_patch?'area_treated' and (v.area_treated<=0 or v.area_treated::text in ('NaN','Infinity')))
    or (p_patch?'eppo_code' and v.eppo_code !~ '^[A-Z0-9]{5}$')
    or v.bbch_stage not between 0 and 99 or v.pre_harvest_interval_days<0)
    then raise exception 'Verifica i valori modificati'; end if;
  perform set_config('ortomio.revision_reason',btrim(p_reason),true);
  update public.treatment_register set
    treatment_date=v.treatment_date, application_time=v.application_time, crop_name=v.crop_name,
    product_name=v.product_name, active_ingredient=v.active_ingredient, dosage=v.dosage,
    dosage_unit=v.dosage_unit, area_treated=v.area_treated, target_pest=v.target_pest,
    registration_number=v.registration_number, product_lot_code=v.product_lot_code,
    pre_harvest_interval_days=v.pre_harvest_interval_days, bbch_stage=v.bbch_stage,
    eppo_code=v.eppo_code, notes=v.notes, method=v.method,
    area_identification_method=v.area_identification_method, surface_type=v.surface_type,
    use_type=v.use_type, structure_ref=v.structure_ref, structure_volume_m3=v.structure_volume_m3,
    structure_surface_m2=v.structure_surface_m2, seed_quantity=v.seed_quantity,
    seed_quantity_unit=v.seed_quantity_unit, seed_lot_code=v.seed_lot_code,
    voided_at=case when p_void then clock_timestamp() end,
    void_reason=case when p_void then btrim(p_reason) end
    where id=p_id and user_id=auth.uid() returning revision_no into strict next_revision;
  perform set_config('ortomio.revision_reason','',true);
  return next_revision;
end $$;
revoke all on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) from public, anon;
grant execute on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) to authenticated;
