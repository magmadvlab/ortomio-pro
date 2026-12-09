-- The measurements are independent. Legacy records retain unknown values.
alter table public.nutrition_treatments
  add column water_application_mode text check (water_application_mode in ('normal', 'low_ultralow', 'none', 'fertigation')),
  add column water_volume_hl_per_ha numeric check (water_volume_hl_per_ha >= 0 and water_volume_hl_per_ha < 'Infinity'::numeric),
  add column total_water_hl numeric check (total_water_hl >= 0 and total_water_hl < 'Infinity'::numeric);
alter table public.treatment_register
  add column water_application_mode text check (water_application_mode in ('normal', 'low_ultralow', 'none', 'fertigation')),
  add column water_volume_hl_per_ha numeric check (water_volume_hl_per_ha >= 0 and water_volume_hl_per_ha < 'Infinity'::numeric),
  add column total_water_hl numeric check (total_water_hl >= 0 and total_water_hl < 'Infinity'::numeric);

create function public.notebook_treatment_water() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  planned_mode text;
  planned_rate numeric;
  planned_total numeric;
begin
  if tg_op = 'UPDATE' then
    if row(new.water_application_mode, new.water_volume_hl_per_ha, new.total_water_hl)
        is not distinct from row(old.water_application_mode, old.water_volume_hl_per_ha, old.total_water_hl) then
      return new;
    end if;
    if tg_table_name = 'treatment_register' then
      -- Only the revision RPC runs as its owner after checking the caller, reason and version.
      if nullif(btrim(current_setting('ortomio.revision_reason', true)), '') is null
        or current_user <> pg_get_userbyid((select proowner from pg_proc
          where oid = 'public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer)'::regprocedure)) then
        raise exception 'Rettificare i dati acqua con una motivazione nel Quaderno';
      end if;
    elsif old.status = 'completed' and old.treatment_type <> 'fertilization' then
      raise exception 'Dati acqua del trattamento registrato immutabili';
    end if;
    return new;
  end if;

  if new.planner_execution_id is not null then
    select t.water_application_mode, t.water_volume_hl_per_ha, t.total_water_hl
      into planned_mode, planned_rate, planned_total from public.nutrition_treatments t
      where t.id::text = new.planner_execution_id and t.garden_id = new.garden_id
        and t.product_type = 'treatment' for update;
    if found and row(planned_mode, planned_rate, planned_total)
        is distinct from row(new.water_application_mode, new.water_volume_hl_per_ha, new.total_water_hl) then
      raise exception 'I dati acqua del piano sono cambiati. Ricaricare il piano';
    end if;
  end if;
  return new;
end $$;

create trigger notebook_treatment_water before update on public.nutrition_treatments
  for each row execute function public.notebook_treatment_water();
create trigger notebook_treatment_water before insert or update on public.treatment_register
  for each row execute function public.notebook_treatment_water();
revoke all on function public.notebook_treatment_water() from public, anon, authenticated;

-- The owner-scoped RPC still uses the canonical history trigger to version and snapshot one change.
create or replace function public.revise_notebook_treatment(
  p_id uuid, p_patch jsonb, p_reason text, p_void boolean, p_expected_revision integer
) returns integer language plpgsql security definer set search_path='' as $$
declare
  original public.treatment_register;
  v public.treatment_register;
  next_revision integer;
  allowed text[]:=array['treatment_date','application_time','crop_name','product_name','active_ingredient',
    'dosage','dosage_unit','area_treated','target_pest','registration_number','product_lot_code',
    'pre_harvest_interval_days','bbch_stage','eppo_code','notes','method',
    'area_identification_method','surface_type','use_type','structure_ref','structure_volume_m3',
    'structure_surface_m2','seed_quantity','seed_quantity_unit','seed_lot_code',
    'water_application_mode','water_volume_hl_per_ha','total_water_hl'];
begin
  if nullif(btrim(p_reason),'') is null or length(btrim(p_reason))>1000 then raise exception 'Motivazione obbligatoria'; end if;
  if p_void is null or jsonb_typeof(p_patch) is distinct from 'object' or p_patch-allowed<>'{}'::jsonb
    or (p_void and p_patch<>'{}'::jsonb) then raise exception 'Campi non modificabili'; end if;
  select * into original from public.treatment_register where id=p_id and user_id=auth.uid() for update;
  if not found or original.voided_at is not null or original.revision_no is distinct from p_expected_revision
    then raise exception 'Versione non disponibile. Ricarica il quaderno.'; end if;
  -- JSON null explicitly clears a value. Reject strings and non-numeric JSON for the measures.
  if (p_patch ? 'water_application_mode' and jsonb_typeof(p_patch->'water_application_mode') not in ('null','string'))
    or (p_patch ? 'water_volume_hl_per_ha' and jsonb_typeof(p_patch->'water_volume_hl_per_ha') not in ('null','number'))
    or (p_patch ? 'total_water_hl' and jsonb_typeof(p_patch->'total_water_hl') not in ('null','number')) then
    raise exception 'Verifica i valori modificati';
  end if;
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
    water_application_mode=v.water_application_mode, water_volume_hl_per_ha=v.water_volume_hl_per_ha,
    total_water_hl=v.total_water_hl,
    voided_at=case when p_void then clock_timestamp() end,
    void_reason=case when p_void then btrim(p_reason) end
    where id=p_id and user_id=auth.uid() returning revision_no into strict next_revision;
  perform set_config('ortomio.revision_reason','',true);
  return next_revision;
end $$;
revoke all on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) from public, anon;
grant execute on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) to authenticated;
