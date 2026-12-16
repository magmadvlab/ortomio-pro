-- Preserve existing records. In particular an old 'preventive' cannot safely
-- be reclassified just from the product name or from a subsequently edited plan.
alter table public.treatment_register drop constraint treatment_register_reason_check,
  add constraint treatment_register_reason_check check (reason in
    ('preventive','curative','pest_control','disease_control','nutrient','weed_control','growth_regulation'));

-- Extend the current preparation trigger, retaining the catalog, equipment,
-- enabled-stock and lot validation branches installed by preceding migrations.
do $$
declare
  body text:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
  anchor text:='new.operator_name:=coalesce(new.operator_name,declared_operator);';
begin
  if strpos(body,anchor)=0 then raise exception 'unexpected_operator_definition'; end if;
  body:=replace(body,anchor,$logic$
    declared_operator:=coalesce(nullif(btrim(plan.operator_name),''),nullif(btrim(declared_operator),''));
    if declared_operator is not null and declared_operator is distinct from nullif(btrim(new.operator_name),'') then
      new.operator_id:=null;
      new.license_number:=null;
      new.license_expiry:=null;
      new.register_warnings:=array_append(new.register_warnings,'Esecutore dichiarato. Verifica identità e abilitazione.');
    end if;
    new.operator_name:=coalesce(declared_operator,new.operator_name);$logic$);
  -- A missing profile must never transfer the account's credentials to a typed name.
  body:=replace(body,'coalesce(nullif(btrim(concat_ws('' '',first_name,last_name)),''''),new.operator_name)',
    'nullif(btrim(concat_ws('' '',first_name,last_name)),'''')');
  execute body;
end $$;

-- Snapshot at insertion, only for the selected garden. Never infer a unique
-- crop from overlapping cycles or replace a missing historical name on update.
alter table public.notebook_operation_records add column recorded_context jsonb;
create function public.notebook_operation_context() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.garden_id is distinct from old.garden_id or new.parcel_ids is distinct from old.parcel_ids
      or new.occurred_on is distinct from old.occurred_on then
      raise exception 'Contesto storico modificato. Registrare una rettifica.';
    end if;
    new.recorded_context:=old.recorded_context;
    return new;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'farmId',p.farm_id,
      'farmName',f.legal_name,'cuaa',f.cuaa,'cycleId',c.cycle_id,'crop',c.crop) order by u.ord),'[]')
    into new.recorded_context
    from unnest(new.parcel_ids) with ordinality u(id,ord)
    join public.farm_parcels p on p.id=u.id and p.garden_id=new.garden_id
    left join public.farm_profiles f on f.id=p.farm_id
    left join lateral (
      select min(cy.id::text) as cycle_id,min(cy.fields->>'crop') as crop
      from public.notebook_production_cycles cy where cy.garden_id=new.garden_id and cy.parcel_id=p.id
        and cy.fields->>'start'<=new.occurred_on::text and cy.fields->>'end'>=new.occurred_on::text
      having count(*)=1
    ) c on true;
  return new;
end $$;
create trigger notebook_operation_context before insert or update on public.notebook_operation_records
  for each row execute function public.notebook_operation_context();

-- Extend the validated, revisioned detail RPC. Only owner-scoped references
-- to an actual same-day operation can mark a special-use entry as linked.
do $$
declare
 body text:=pg_get_functiondef('public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb)'::regprocedure);
 anchor text:='if k not in (''firstNote'',';
 guard text:='if p_detail?''fertilizerId''';
begin
 if strpos(body,anchor)=0 or strpos(body,guard)=0 then raise exception 'unexpected_detail_definition'; end if;
 body:=replace(body,anchor,'if k not in (''workCode'',''operationRef'',''recordRole'',''stockReview'',''firstNote'',');
 body:=replace(body,guard,$logic$
   if p_detail ?| array['workCode','operationRef','recordRole','stockReview'] and p_table<>'treatment_register'
     or p_detail->>'workCode' !~ '^[A-Za-z0-9._/-]{1,60}$'
     or p_detail->>'recordRole' not in ('Titolare','Utilizzatore','Delegato','Terzista con modulo','Terzista con controfirma','CAA','Cooperativa')
     or p_detail->>'stockReview' not in ('Da verificare','Consumo confermato','Movimento compensativo documentato')
     then raise exception 'invalid_treatment_detail'; end if;
   if p_detail?'operationRef' and not exists(
      select from public.notebook_operation_records o where o.garden_id=p_garden
        and o.id=(p_detail->>'operationRef')::uuid and o.occurred_on=(entry->>'treatment_date')::date
        and o.operation in ('Concia sementi','Disinfestazione magazzini derrate','Trattamenti su Derrata')
        and (o.operation<>'Concia sementi' or entry->>'use_type'='sementi'))
     then raise exception 'invalid_operation_reference'; end if;
   $logic$ || guard);
 execute body;
end $$;
notify pgrst,'reload schema';
