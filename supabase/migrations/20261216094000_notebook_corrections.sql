-- Only a single matching cycle for every selected unit is unambiguous.
create function public.capture_notebook_fertilizer_crop() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if nullif(btrim(new.crop_name),'') is null and jsonb_typeof(new.notebook_details->'productionUnits')='array' then
    select string_agg(distinct crop,', ' order by crop) into new.crop_name
    from jsonb_array_elements(new.notebook_details->'productionUnits') u
    left join lateral (
      select min(nullif(btrim(c.fields->>'crop'),'')) as crop
      from public.notebook_production_cycles c
      where c.garden_id=new.garden_id and c.parcel_id=(u->>'id')::uuid
        and c.fields->>'start'<=new.application_date::text and c.fields->>'end'>=new.application_date::text
      having count(*)=1
    ) candidate on true
    having count(*)=count(crop);
  end if;
  return new;
end $$;
create trigger capture_notebook_fertilizer_crop before insert on public.fertilizer_application_logs
  for each row execute function public.capture_notebook_fertilizer_crop();

-- Only the existing owner/revision checked procedure can correct a completed
-- treatment. Do not retry a stock debit on ordinary edits or cancellation.
do $$
declare
  body text:=pg_get_functiondef('public.revise_notebook_treatment(uuid,jsonb,text,boolean,integer)'::regprocedure);
  anchor text:='v:=jsonb_populate_record(original,p_patch);';
begin
  if strpos(body,anchor)=0 or strpos(body,'allowed text[]:=array[')=0
     or strpos(body,'treatment_date=v.treatment_date,')=0 then raise exception 'unexpected_revision_definition'; end if;
  body:=replace(body,'allowed text[]:=array[','allowed text[]:=array[''mixture_liters'',''reason'',''operator_name'',');
  body:=replace(body,anchor,anchor || $guard$
    if (p_patch?'mixture_liters' and (jsonb_typeof(p_patch->'mixture_liters')<>'number' or v.mixture_liters<=0))
      or (p_patch?'operator_name' and (nullif(btrim(v.operator_name),'') is null or length(v.operator_name)>200))
      or (p_patch?'reason' and v.reason is null) then raise exception 'Verifica i valori modificati'; end if;
    if original.operator_name is distinct from v.operator_name then
      v.operator_id:=null;
      v.license_number:=null;
      v.license_expiry:=null;
      v.register_warnings:=array_append(v.register_warnings,'Esecutore rettificato. Verifica identità e abilitazione.');
    end if;
  $guard$);
  body:=replace(body,'treatment_date=v.treatment_date,',$fields$
    mixture_liters=v.mixture_liters, reason=v.reason, operator_name=v.operator_name, operator_id=v.operator_id,
    license_number=v.license_number, license_expiry=v.license_expiry, register_warnings=v.register_warnings,
    treatment_date=v.treatment_date,$fields$);
  execute body;
end $$;

-- Reconcile a previously suspended per-litre debit only on explicit request.
-- All other corrections keep their historical stock movement.
create function public.confirm_notebook_mixture(p_id uuid,p_revision integer,p_reason text)
returns numeric language plpgsql security definer set search_path='' as $$
declare
  r public.treatment_register;
  lot public.phyto_inventory;
  qty numeric;
begin
  select * into r from public.treatment_register where id=p_id and user_id=auth.uid() for update;
  if not found or r.voided_at is not null or r.inventory_id is null or r.dosage_unit is null
    or r.dosage_unit not in ('ml_per_liter','g_per_liter') or coalesce(r.mixture_liters,0)<=0 or coalesce(r.dosage,0)<=0
    or nullif(btrim(p_reason),'') is null or length(p_reason)>500
    then raise exception 'invalid_mixture'; end if;
  if r.inventory_used is not null then return r.inventory_used; end if;
  if r.revision_no is distinct from p_revision or
    not coalesce('Scarico sospeso. Verifica unità, superficie o volume miscela'=any(r.register_warnings),false)
    then raise exception 'revision_conflict'; end if;
  perform from public.gardens where id=r.garden_id and user_id=auth.uid() and archived_at is null for share;
  if not found or exists(select from public.notebook_settings where garden_id=r.garden_id and not stock_management_enabled)
    then raise exception 'garden_unavailable'; end if;
  select * into lot from public.phyto_inventory where id=r.inventory_id and garden_id=r.garden_id and user_id=auth.uid() for update;
  if not found or lot.lot_code is distinct from r.product_lot_code or lot.quantity_unit is distinct from r.inventory_unit
    or lot.quantity_unit is null or lot.quantity_unit not in ('g','kg','ml','L')
    or (r.dosage_unit='g_per_liter')<>(lot.quantity_unit in ('g','kg'))
    or lot.purchase_date>r.treatment_date
    or coalesce(lot.registration_number,'') !~ '^[0-9]{1,6}$' or coalesce(r.registration_number,'') !~ '^[0-9]{1,6}$'
    or lpad(lot.registration_number,6,'0')<>lpad(r.registration_number,6,'0') then raise exception 'lot_conflict'; end if;
  qty:=r.dosage*r.mixture_liters / case when lot.quantity_unit in ('kg','L') then 1000 else 1 end;
  if qty<=0 or qty>lot.quantity or qty::text in ('NaN','Infinity') then raise exception 'insufficient_stock'; end if;
  update public.phyto_inventory set quantity=quantity-qty,updated_at=now() where id=lot.id;
  perform set_config('ortomio.revision_reason',btrim(p_reason),true);
  update public.treatment_register set inventory_used=qty,
    register_warnings=array_remove(register_warnings,'Scarico sospeso. Verifica unità, superficie o volume miscela')
    where id=p_id;
  perform set_config('ortomio.revision_reason','',true);
  return qty;
end $$;
revoke all on function public.confirm_notebook_mixture(uuid,integer,text) from public,anon;
grant execute on function public.confirm_notebook_mixture(uuid,integer,text) to authenticated;
notify pgrst,'reload schema';
-- Keep the timestamp from the revision itself. Do not assign dates to older rows.
alter table public.treatment_register add column last_revision_at timestamptz;
do $$
declare
  body text:=pg_get_functiondef('public.protect_treatment_regulatory_fields()'::regprocedure);
  init text:='new.revision_no:=0;';
  step text:='new.revision_no:=old.revision_no+1;';
  fields text:='changed_by,reason,before,after)';
  vals text:='auth.uid(),why,to_jsonb(old),to_jsonb(new))';
begin
  if strpos(body,init)=0 or strpos(body,step)=0 or strpos(body,fields)=0 or strpos(body,vals)=0 then
    raise exception 'unexpected_history_definition';
  end if;
  body:=replace(body,init,init||' new.last_revision_at:=null;');
  body:=replace(body,step,step||' new.last_revision_at:=clock_timestamp();');
  body:=replace(body,fields,'changed_by,changed_at,reason,before,after)');
  body:=replace(body,vals,'auth.uid(),new.last_revision_at,why,to_jsonb(old),to_jsonb(new))');
  execute body;
end $$;
notify pgrst,'reload schema';
