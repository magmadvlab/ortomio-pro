-- Eseguire sul database di collaudo con le migrazioni del Quaderno applicate.
begin;
do $$
declare
  owner_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
  garden uuid:=gen_random_uuid(); other_garden uuid:=gen_random_uuid();
  document uuid:=gen_random_uuid(); farm uuid; estate uuid; supplier uuid; foreign_op uuid;
begin
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    select u,u::text||'@example.invalid','{"first_name":"Test","last_name":"Registro"}','{}'
    from unnest(array[owner_id,other_id]) as u;
  insert into public.gardens(id,name,user_id) values(garden,'Prova',owner_id),(other_garden,'Altro',other_id);
  insert into public.farm_operators(name,user_id) values('Altro operatore',other_id) returning id into foreign_op;
  insert into public.notebook_documents(id,garden_id,created_by,category,title,campaign,path,sha256)
    values(document,garden,owner_id,'Analisi del terreno','Analisi',2025,garden||'/'||document,repeat('0',64));
  insert into public.certified_suppliers(garden_id,name,type,status,is_contractor)
    values(other_garden,'Servizi','SERVICE','CONDITIONAL',true);
  insert into public.farm_estates(garden_id,name) values(other_garden,'Podere');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Azienda') returning id into farm;
  insert into public.farm_estates(garden_id,name) values(garden,'Podere') returning id into estate;
  insert into public.certified_suppliers(garden_id,name,type,status,is_contractor)
    values(garden,'Servizi','SERVICE','CONDITIONAL',true) returning id into supplier;
  insert into public.farm_estates(garden_id,name) values(garden,'Seconda sede');
  if (select count(*) from public.certified_suppliers where name='Servizi')<>1
    or (select count(*) from public.farm_estates where name in ('Podere','Seconda sede'))<>2
    then raise exception 'Collisione fra sedi e terzisti';end if;
  insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,estate_id)
    values(garden,farm,'Nord',1,'manual',estate),(garden,farm,'Sud',2,'manual',estate);
  insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,label)
    select garden,document,'farm_parcels',id,name from public.farm_parcels where estate_id=estate
    on conflict(document_id,target_table,target_id,event_kind) do nothing;
  if (select count(*) from public.notebook_document_links where document_id=document)<>2 then
    raise exception 'Il documento deve comparire su entrambi gli appezzamenti'; end if;
  begin
    insert into public.notebook_document_links(garden_id,document_id,target_table,target_id,label)
      values(garden,document,'farm_operators',foreign_op,'Operatore');
    raise exception 'Collegamento estraneo accettato';
  exception when raise_exception then if sqlerrm<>'unavailable_document_target' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  if exists(select from public.notebook_document_links where document_id=document)
    or exists(select from public.certified_suppliers where id=supplier)
    or exists(select from public.farm_estates where id=estate) then raise exception 'Anagrafiche visibili ad altro utente'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.archive_garden(garden);
  begin
    delete from public.notebook_document_links where document_id=document;
    raise exception 'Scollegamento da archivio accettato';
  exception when raise_exception then if sqlerrm<>'archived_garden_read_only' then raise; end if;
  end;
end $$;
rollback;
