-- Disposable notebook_browser fixture only. One independent account per scenario,
-- so an unexpired register cannot hide a missing guard on another garden.
begin;
do $$
declare
  scenario text; who uuid; g uuid; doc uuid; event_id uuid; day_on date;
  today date:=(now() at time zone 'Europe/Rome')::date;
  expected text;
begin
  assert exists(select from auth.users where id='00000000-0000-4000-8000-000000000001' and email='qdc1@example.invalid');
  assert public.notebook_retention_through('2026-06-02')='2029-12-31'::date;
  assert public.notebook_retention_through('2026-06-02')<'2030-01-01'::date;
  foreach scenario in array array['active','expired','document_only'] loop
    who:=gen_random_uuid(); g:=gen_random_uuid(); doc:=gen_random_uuid(); event_id:=null;
    day_on:=make_date(extract(year from today)::int-case when scenario='active' then 3 else 4 end,1,1);
    expected:=case when scenario='active' then 'notebook_retention_active' else 'notebook_retention_review_required' end;
    insert into auth.users(id,email,raw_user_meta_data)
      values(who,who::text||'@example.invalid','{"first_name":"Verifica","last_name":"Conservazione"}');
    perform set_config('request.jwt.claim.sub',who::text,true);
    insert into public.gardens(id,name,user_id) values(g,'Conservazione',who);
    insert into public.notebook_documents(garden_id,id,category,campaign,title,path,sha256)
      values(g,doc,'Fattura',extract(year from day_on)::int,'Allegato di prova',g::text||'/'||doc,repeat('a',64));
    set local role authenticated;
    if scenario<>'document_only' then
      insert into public.treatment_register(garden_id,user_id,treatment_date,product_name,crop_name,area_treated,dosage,dosage_unit)
        values(g,who,day_on,'Prova','Mais',100,1,'L') returning id into event_id;
      insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,event_kind,label)
        values(g,doc,'treatment_register',event_id,'Trattamento','Evidenza');
    end if;
    begin
      delete from public.notebook_documents where id=doc;
      if found then raise exception 'document_deleted'; end if;
    exception when insufficient_privilege then null;
    end;
    perform public.archive_garden(g);
    reset role;
    begin
      delete from auth.users where id=who;
      raise exception 'account_closure_allowed';
    exception when raise_exception then
      if sqlerrm<>expected then raise; end if;
    end;
    assert exists(select from auth.users where id=who);
    assert exists(select from public.gardens where id=g and archived_at is not null);
    assert exists(select from public.notebook_documents where garden_id=g and id=doc);
    if event_id is not null then
      assert exists(select from public.treatment_register where id=event_id);
      assert exists(select from public.notebook_document_links where document_id=doc and target_id=event_id);
    end if;
    raise notice '% -> %',scenario,expected;
  end loop;
end $$;
rollback;
