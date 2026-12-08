-- Annullamento esplicito, storico senza scadenza automatica.
alter table public.treatment_register
  add column if not exists revision_no integer not null default 0,
  add column if not exists voided_at timestamptz,
  add column if not exists void_reason text,
  drop constraint if exists notebook_void,
  add constraint notebook_void check ((voided_at is null and void_reason is null)
    or (voided_at is not null and nullif(btrim(void_reason),'') is not null));

create table if not exists public.treatment_register_revisions (
  id uuid primary key default gen_random_uuid(),
  treatment_id uuid not null references public.treatment_register(id) on delete restrict,
  revision integer not null check (revision > 0),
  changed_by uuid not null,
  changed_at timestamptz not null default clock_timestamp(),
  reason text not null check (length(btrim(reason)) between 1 and 1000),
  before jsonb not null, after jsonb not null,
  unique(treatment_id,revision)
);
alter table public.treatment_register_revisions enable row level security;
revoke all on public.treatment_register_revisions from public, anon, authenticated, service_role;
grant select on public.treatment_register_revisions to authenticated, service_role;
drop policy if exists revision_owner on public.treatment_register_revisions;
create policy revision_owner on public.treatment_register_revisions for select to authenticated
  using (changed_by=(select auth.uid()) and exists (
    select 1 from public.treatment_register t where t.id=treatment_id and t.user_id=(select auth.uid())));
revoke delete, truncate on public.treatment_register from public, anon, authenticated, service_role;

create or replace function public.protect_treatment_regulatory_fields()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  why text := nullif(btrim(current_setting('ortomio.revision_reason',true)),'');
  outcomes text[] := array['effectiveness_score','outcome_recorded_at','outcome_notes'];
begin
  if tg_op='DELETE' then raise exception 'Annullare il trattamento con una motivazione'; end if;
  if tg_op='INSERT' then
    new.revision_no:=0;
    new.voided_at:=null;
    new.void_reason:=null;
    return new;
  end if;
  if old.user_id is distinct from auth.uid() or auth.uid() is null or old.voided_at is not null
    or old.id<>new.id or old.garden_id is distinct from new.garden_id or old.user_id is distinct from new.user_id
    or new.revision_no is distinct from old.revision_no
  then raise exception 'Trattamento protetto'; end if;
  if to_jsonb(new)=to_jsonb(old) then return new; end if;
  if why is null and (to_jsonb(new)-outcomes)=(to_jsonb(old)-outcomes) then
    why:='Registrazione esito del trattamento';
  end if;
  if why is null then raise exception 'Motivazione obbligatoria'; end if;
  new.revision_no:=old.revision_no+1;
  insert into public.treatment_register_revisions(treatment_id,revision,changed_by,reason,before,after)
    values(old.id,new.revision_no,auth.uid(),why,to_jsonb(old),to_jsonb(new));
  return new;
end $$;
drop trigger if exists guard_treatment_history on public.treatment_register;
create trigger guard_treatment_history before insert or delete on public.treatment_register
  for each row execute function public.protect_treatment_regulatory_fields();

create or replace function public.revise_notebook_treatment(
  p_id uuid, p_patch jsonb, p_reason text, p_void boolean, p_expected_revision integer
) returns integer language plpgsql security invoker set search_path='' as $$
declare
  original public.treatment_register;
  v public.treatment_register;
  next_revision integer;
  allowed text[]:=array['treatment_date','application_time','crop_name','product_name','active_ingredient',
    'dosage','dosage_unit','area_treated','target_pest','registration_number','product_lot_code',
    'pre_harvest_interval_days','bbch_stage','eppo_code','notes','method'];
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
    voided_at=case when p_void then clock_timestamp() end,
    void_reason=case when p_void then btrim(p_reason) end
    where id=p_id and user_id=auth.uid() returning revision_no into strict next_revision;
  perform set_config('ortomio.revision_reason','',true);
  return next_revision;
end $$;
revoke all on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) from public, anon;
grant execute on function public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer) to authenticated;

alter table public.export_audit_log
  drop constraint if exists export_audit_log_dataset_check,
  drop constraint if exists export_audit_log_format_check,
  add constraint export_audit_log_dataset_check check (dataset in ('garden','tasks','diary','treatments',
    'certification_dossier','campaign_notebook','phyto_register_eu')),
  add constraint export_audit_log_format_check check (format in ('csv','pdf','json'));
