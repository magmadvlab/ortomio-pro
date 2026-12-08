-- Reg. (UE) 2023/564: metodo di identificazione area e tipo di superficie rettificabili con storico.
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
    'area_identification_method','surface_type'];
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
    voided_at=case when p_void then clock_timestamp() end,
    void_reason=case when p_void then btrim(p_reason) end
    where id=p_id and user_id=auth.uid() returning revision_no into strict next_revision;
  perform set_config('ortomio.revision_reason','',true);
  return next_revision;
end $$;
revoke all on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) from public, anon;
grant execute on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) to authenticated;
