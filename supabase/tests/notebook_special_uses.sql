-- Three links, one per use. A warehouse activity without a confirmed product
-- stays in the diary until it has been classified. Local fixtures only.
begin;
do $$
declare
  who uuid:='00000000-0000-4000-8000-000000000001';
  g uuid:=gen_random_uuid(); op uuid; t uuid; rev bigint; form text; x jsonb;
begin
  assert exists(select from auth.users where id=who and email='qdc1@example.invalid');
  insert into public.gardens(id,name,user_id) values(g,'Impieghi di prova',who);
  perform set_config('request.jwt.claim.sub',who::text,true);
  set local role authenticated;
  foreach form in array array['Concia sementi','Disinfestazione magazzini derrate','Trattamenti su Derrata'] loop
    op:=gen_random_uuid(); t:=gen_random_uuid();
    insert into public.notebook_operation_records(id,garden_id,operation,occurred_on,details)
      values(op,g,form,current_date,'{"seed":"Mais","product":"Prova","lot":"A","method":"Test"}');
    insert into public.treatment_register(id,garden_id,user_id,treatment_date,product_name,crop_name,
        area_treated,dosage,dosage_unit,use_type,seed_quantity,seed_quantity_unit,structure_ref,structure_volume_m3)
      values(t,g,who,current_date,'Prodotto simulato','Prova',1,1,'L',
        case when form='Concia sementi' then 'sementi' else 'ambiente_chiuso' end,
        case when form='Concia sementi' then 25 end,case when form='Concia sementi' then 'kg' end,
        case when form<>'Concia sementi' then 'Deposito A' end,case when form<>'Concia sementi' then 30 end);
    select max(seq) into rev from public.notebook_history where source_id=t;
    perform public.save_notebook_detail(g,'treatment_register',t,rev,gen_random_uuid(),'Test',jsonb_build_object('operationRef',op));
  end loop;
  insert into public.notebook_operation_records(garden_id,operation,occurred_on,details)
    values(g,'Disinfestazione magazzini derrate',current_date,'{"product":"Biocida da verificare"}');
  x:=public.notebook_snapshot(g,null,false);
  assert jsonb_array_length(x->'notebook_operation_records')=4;
  assert jsonb_array_length(x->'treatment_register')=3;
  assert (select count(distinct r->'book_detail'->>'operationRef') from jsonb_array_elements(x->'treatment_register') r)=3;
end $$;
rollback;
