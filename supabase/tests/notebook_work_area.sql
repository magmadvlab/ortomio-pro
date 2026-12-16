-- Disposable local Supabase with notebook_browser.sql.
begin;
do $$
declare
  who uuid:='00000000-0000-4000-8000-000000000001';
  g uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  item uuid; version bigint; parts uuid[]; amount numeric; d jsonb;
begin
  assert exists(select from auth.users where id=who and email='qdc1@example.invalid');
  perform set_config('request.jwt.claim.sub',who::text,true);
  insert into public.gardens(id,name,user_id) values(g,'Quote',who);
  insert into public.farm_parcels(id,name,garden_id,farm_id,area_ha,source)
    values(a,'Est',g,who,1,'manual'),(b,'Ovest',g,who,1,'manual');
  set local role authenticated;
  for i in 1..3 loop
    parts:=case when i=2 then array[a] else array[a,b] end;
    amount:=case i when 1 then 9000 when 2 then 6000 else 7000 end;
    insert into public.treatment_register(garden_id,user_id,product_name,crop_name,
      treatment_date,application_time,operator_name,area_treated,dosage,dosage_unit,target_pest,eppo_code,reason,production_unit_ids)
      values(g,who,'Test','Test',current_date,'11:00','Test',amount,2,'ml_per_liter','Test','OLVEU','weed_control',parts)
      returning id into item;
    select coalesce(max(seq),0) into version from public.notebook_history where source_id=item;
    d:='{"workCode":"A"}';
    if i=1 then
      begin
        perform public.save_notebook_detail(g,'treatment_register',item,version,gen_random_uuid(),'Test',d);
        raise exception 'missing shares accepted';
      exception when raise_exception then if sqlerrm<>'work_area_missing' then raise; end if; end;
      d:=d||jsonb_build_object('sqm_'||a,'6000','sqm_'||b,'2000');
      begin
        perform public.save_notebook_detail(g,'treatment_register',item,version,gen_random_uuid(),'Test',d);
        raise exception 'wrong sum accepted';
      exception when raise_exception then if sqlerrm<>'work_area_total' then raise; end if; end;
      d:=d||jsonb_build_object('sqm_'||b,'3000');
    elsif i=2 then
      begin
        perform public.save_notebook_detail(g,'treatment_register',item,version,gen_random_uuid(),'Test',d);
        raise exception 'over-allocation accepted';
      exception when raise_exception then if sqlerrm not like 'work_area_exceeded%' then raise; end if; end;
      d:='{"workCode":"B"}';
    else
      d:=d||jsonb_build_object('sqm_'||a,'4000','sqm_'||b,'3000');
    end if;
    perform public.save_notebook_detail(g,'treatment_register',item,version,gen_random_uuid(),'Test',d);
  end loop;
end $$;
rollback;
