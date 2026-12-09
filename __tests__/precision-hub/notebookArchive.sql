-- Ambiente di prova con migrazioni applicate. Tutti gli inserimenti vengono annullati.
begin;
do $$
declare
  u uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); t uuid; link uuid; original timestamptz;
  a timestamptz; n int; plan uuid; kind text;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    values(u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Archivio"}','{}');
  insert into public.gardens(id,name,user_id) values(g,'Archivio di prova',u);
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  execute 'set local role authenticated';
  begin
    perform public.archive_garden(g);
    raise exception 'archive by another user';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',u::text,true);
  foreach kind in array array['superfici','ambiente_chiuso','sementi'] loop
    insert into public.nutrition_treatments(garden_id,operator_id,treatment_type,product_name,product_type,
      dosage,dosage_unit,application_method,scheduled_date,use_type,area_identification_method,surface_type,
      structure_ref,structure_volume_m3,seed_quantity,seed_quantity_unit,seed_lot_code)
    values(g,u,'pest_control','Test','treatment',1,'kg','spray',current_date,kind,'catastale',
      case when kind='superfici' then 'agricola' end,case when kind='ambiente_chiuso' then 'S1' end,
      case when kind='ambiente_chiuso' then 50 end,case when kind='sementi' then 100 end,
      case when kind='sementi' then 'kg' end,case when kind='sementi' then 'L1' end)
    returning id into plan;
    update public.nutrition_treatments set status='in_progress' where id=plan;
    insert into public.treatment_register(user_id,garden_id,crop_name,treatment_date,product_name,dosage_unit,dosage,
      area_treated,planner_execution_id,created_at)
      values(u,g,'Test',current_date,'Test','kg',1,4,plan::text,'2001-01-01') returning id,created_at into t,original;
    if original is null or original < transaction_timestamp() then raise exception 'forged time'; end if;
    if not exists(select from public.treatment_register where id=t and use_type=kind and area_identification_method='catastale'
      and case kind when 'superfici' then surface_type='agricola'
        when 'ambiente_chiuso' then structure_ref='S1' and structure_volume_m3=50
        else seed_quantity=100 and seed_quantity_unit='kg' and seed_lot_code='L1' end)
      then raise exception 'missing planner data %',kind; end if;
    if not exists(select from public.nutrition_treatments where id=plan and status='completed' and use_type=kind)
      then raise exception 'planner not completed'; end if;
  end loop;
  begin
    update public.treatment_register set created_at='2099-01-01' where id=t;
    raise exception 'timestamp modified';
  exception when raise_exception then if sqlerrm<>'immutable_registration_timestamp' then raise; end if; end;
  perform public.revise_notebook_treatment(t,'{"seed_quantity":120}', 'Correzione quantità',false,0);
  perform public.revise_notebook_treatment(t,'{}','Duplicato',true,1);
  execute 'reset role';
  insert into public.notebook_shares(user_id,garden_id,token_hash,expires_at,period_from,period_to,treatment_ids)
    values(u,g,encode(sha256(g::text::bytea),'hex'),now()+interval '1 day',current_date,current_date,array[t]) returning id into link;
  for n in 1..20 loop
    if not public.allow_notebook_share_read(link) then raise exception 'early limit'; end if;
  end loop;
  if public.allow_notebook_share_read(link) then raise exception 'limit bypassed'; end if;
  begin
    delete from public.gardens where id=g;
    raise exception 'history deleted';
  exception when raise_exception then if sqlerrm<>'garden_history_requires_archive' then raise; end if; end;
  execute 'set local role authenticated';
  perform public.archive_garden(g);
  select archived_at into a from public.gardens where id=g;
  perform public.archive_garden(g);
  if a is null or a is distinct from (select archived_at from public.gardens where id=g) then raise exception 'not idempotent'; end if;
  if (select count(*) from public.treatment_register where garden_id=g)<>3
    or not exists(select from public.treatment_register where id=t and created_at=original and voided_at is not null)
    or (select count(*) from public.treatment_register_revisions where treatment_id=t)<>2
    or not exists(select from public.treatment_register_revisions where treatment_id=t and revision=1 and after->>'seed_quantity'='120')
    then raise exception 'missing history'; end if;
  if not exists(select from public.notebook_shares where id=link and revoked_at is not null) then raise exception 'link active'; end if;
  begin
    update public.nutrition_treatments set product_name='Cambio' where id=plan;
    raise exception 'archive edited';
  exception when raise_exception then if sqlerrm<>'archived_garden_read_only' then raise; end if; end;
end $$;
rollback;
