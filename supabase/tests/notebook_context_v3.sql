-- Disposable stack with notebook_browser.sql
begin;
do $$
declare
  who uuid:='00000000-0000-4000-8000-000000000001';
  g uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); op uuid:=gen_random_uuid();
  ctx jsonb; d jsonb;
begin
  assert exists(select from auth.users where id=who and email='qdc1@example.invalid');
  perform set_config('request.jwt.claim.sub',who::text,true);
  insert into public.gardens(id,name,user_id) values(g,'Prova storico',who);
  insert into public.farm_parcels(id,name,garden_id,farm_id,area_ha,source) values(p,'Est',g,who,1,'manual');
  insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
    values(a,g,p,2026,1,'{"name":"Mais 26","crop":"Mais","variety":"A","start":"2026-01-01","end":"2026-12-31"}');
  insert into public.notebook_settings(garden_id,stock_management_enabled) values(g,true);
  perform public.activate_notebook_stock(g,'fertilizzanti');
  insert into public.fertilizer_inventory(id,user_id,garden_id,fertilizer_name,quantity,quantity_unit,fertilizer_type,purchase_date)
    values(f,who,g,'Test',10,'kg','organic','2026-01-02');
  d:=jsonb_build_object('operationId',op,'gardenId',g,'date','2026-04-04','productionUnitIds',jsonb_build_array(p),
    'operatorIds','[]'::jsonb,'equipmentIds','[]'::jsonb,'effectiveAreaSqm',10000,'applicationMethod','manual',
    'products',jsonb_build_array(jsonb_build_object('inventoryId',f,'movementId',op,'quantity',1,'unit','kg')));
  set local role authenticated;
  perform public.register_notebook_fertilization(d);
  perform public.register_notebook_fertilization(d);
  reset role;
  update public.farm_profiles set legal_name='Rinominata' where id=who;
  select notebook_details->'recordedContext'->0 into ctx from public.fertilizer_application_logs where id=op;
  assert ctx->>'farmName'='Azienda Nord' and ctx->>'cuaa'='00743110157' and ctx->>'cycleId'=a::text, 'missing historical farm';
  assert (select quantity from public.fertilizer_inventory where id=f)=9;
  insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields)
    values(b,g,p,2026,1,'{"name":"Orzo 26","crop":"Orzo","variety":"B","start":"2026-01-01","end":"2026-12-31"}');
  set local role authenticated;
  insert into public.notebook_operation_records(garden_id,operation,occurred_on,parcel_ids,details)
    values(g,'Lavorazioni','2026-05-04',array[p],jsonb_build_object('method','Prova','cycleChoices',jsonb_build_object(p::text,b)))
    returning recorded_context->0 into ctx;
  assert ctx->>'cycleId'=b::text and ctx->>'variety'='B','wrong cycle';
  begin
    insert into public.notebook_operation_records(garden_id,operation,occurred_on,parcel_ids,details)
      values(g,'Lavorazioni','2026-05-04',array[p],jsonb_build_object('method','Prova','cycleChoices',jsonb_build_object(p::text,op)));
    raise exception 'unrelated_cycle_accepted';
  exception when raise_exception then if sqlerrm<>'invalid_cycle_choice' then raise; end if;
  end;
end $$;
rollback;
