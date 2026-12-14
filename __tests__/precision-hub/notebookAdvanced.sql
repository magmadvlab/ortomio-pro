-- Local disposable Supabase only.
begin;
do $$
declare
 u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid();
 second_g uuid:=gen_random_uuid(); shared_g uuid:=gen_random_uuid(); other_bill uuid; bill uuid; plot uuid; farm uuid; plan uuid:=gen_random_uuid(); payload jsonb; work uuid:=gen_random_uuid(); cost jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
 select id,id::text||'@example.invalid','{"first_name":"Test","last_name":"Utente"}','{}' from unnest(array[u,b,a]) id;
 update public.profiles set role='admin' where id=a;
 insert into public.organizations(name,type,owner_id) values ('A','Farm',u) returning id into org;
 insert into public.organizations(name,type,owner_id) values ('B','Farm',b) returning id into other_org;
 insert into public.gardens(id,name,user_id) values(g,'Nord',u);
 insert into public.field_rows(id,garden_id,name,row_number,length_meters) values(work,g,'Filare prima della semina',1,12);
 insert into public.watering_logs(id,garden_id,field_row_id,watered_at,date,duration_minutes,liters_applied,method,completed)
 values(work,g,work,now(),current_date,15,12,'Manual',true);
 perform public.submit_pro_billing_profile(org,u,'Prova','test@example.invalid');
 bill:=(public.issue_pro_invoice(org,a,plan::text,24900,'EUR',current_date,current_date+30,current_date-2,current_date+363)).id;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if public.notebook_advanced_dossier(g,2026) is not null then raise exception 'default_access';end if;
 begin
   perform public.set_notebook_module(g,org,a,plan::text);
   raise exception 'unpaid_access';
 exception when others then if sqlerrm<>'payment_required' then raise;end if;end;
 perform public.record_pro_payment_and_renewal(bill,a);
 begin
   perform public.set_notebook_module(g,other_org,a,plan::text);
   raise exception 'alien_company';
 exception when others then if sqlerrm<>'invalid_scope' then raise;end if;end;
 perform public.set_notebook_module(g,org,a,plan::text);
 perform public.set_notebook_module(g,org,a,plan::text);
 if (select count(*) from public.notebook_module_changes where garden_id=g)<>1 then raise exception 'duplicate';end if;
 execute 'set local role authenticated';
 if public.notebook_advanced_dossier(g,2026) is distinct from '[]'::jsonb then raise exception 'missing_access';end if;
 begin
   perform public.set_notebook_module(g,org,a,null);
   raise exception 'user_can_administer';
 exception when insufficient_privilege then null;end;
 payload:='{"profilo":"Produzione integrata","regione":"Puglia","campagna":2026,"coltura":"Vite","versione":"1","fonte":"Test","dal":"2026-01-01","al":"2026-12-31","misure":{"copertura":77},"requisiti":[{"voce":"A","categoria":"Mappa","riferimento":"NON-COPIARE"}]}';
 assert jsonb_array_length(public.company_notebook_models(g,2026,payload))=1;
 assert jsonb_array_length(public.company_notebook_models(g,2026,payload))=1;
 assert public.company_notebook_models(g,2026)::text not like '%NON-COPIARE%';
 assert public.company_notebook_models(g,2026)::text not like '%misure%';
 assert jsonb_array_length(public.company_notebook_models(g,2026,payload||'{"regione":"Toscana"}'))=2;
 assert jsonb_array_length(public.company_notebook_models(g,2026,payload||'{"versione":"2"}'))=3;
 assert jsonb_array_length(public.company_notebook_models(g,2026,payload||jsonb_build_object('regione','Emilia-Romagna','fonte',repeat('x',220))))=4;
 assert public.company_notebook_models(g,2027)='[]'::jsonb;
 begin
   perform public.company_notebook_models(g,2026,payload||'{"fonte":"diversa"}');
   raise exception 'modello sovrascritto';
 exception when others then if sqlerrm<>'version_conflict' then raise;end if;end;
 cost:='{"crop":"Vite","operator":"A","machine":"M","hours":1,"rate":10,"machineHours":2,"machineRate":25,"supplies":5,"external":20,"other":0,"reference":"Test"}';
 if public.save_notebook_supplement(g,'watering_logs',work,'Irrigazione',0,cost)<>1 then raise exception 'cost';end if;
 if public.save_notebook_supplement(g,'watering_logs',work,'Irrigazione',0,cost)<>1 then raise exception 'duplicate';end if;
 if public.save_notebook_supplement(g,'watering_logs',work,'Irrigazione',1,cost||'{"rate":20}')<>2 then raise exception 'revision';end if;
 if (select count(*) from public.notebook_supplements where garden_id=g)<>2 then raise exception 'missing_history';end if;
 begin
   perform public.save_notebook_supplement(g,'watering_logs',work,'Irrigazione',1,cost);
   raise exception 'stale_write';
 exception when others then if sqlerrm<>'stale_supplement' then raise;end if;end;
 insert into public.farm_profiles(cuaa,legal_name) values ('00743110157','Collaudo') returning id into farm;
 insert into public.farm_parcels(garden_id,farm_id,name,area_ha,source,field_row_id)
 values(g,farm,'Nord',2,'manual',work) returning id into plot;
 payload:=jsonb_build_array(jsonb_build_object('day',(now() at time zone 'Europe/Rome')::date-1,'kind','archive','mm',0));
 assert public.save_plot_rain(g,plot,(now() at time zone 'Europe/Rome')::date,42,12,payload)=1;
 assert public.save_plot_rain(g,plot,(now() at time zone 'Europe/Rome')::date,42,12,payload)=0;
 assert (select count(*)=1 and sum(mm)=0 from public.notebook_plot_rain where parcel_id=plot);
 payload:=jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name','Vite','crop','Vite','start','2026-03-01',
   'end','2026-10-31','parcel',plot,'area',1,'geometry','{"type":"Polygon","coordinates":[[[11,44],[11.001,44],[11,44.001],[11,44]]]}'::jsonb));
 perform public.import_notebook_graphic_plan(g,plan,'plan.geojson',payload);
 perform public.import_notebook_graphic_plan(g,plan,'plan.geojson',payload);
 begin
   perform public.import_notebook_graphic_plan(g,gen_random_uuid(),'altro.geojson',jsonb_set(payload,'{0,id}',to_jsonb(gen_random_uuid())));
   raise exception 'duplicate_cycle';
 exception when others then if sqlerrm not like '%già registrato%' then raise;end if;end;
 if (select count(*) from public.notebook_production_cycles where garden_id=g)<>1 then raise exception 'cycle_count';end if;
 if (select count(*) from public.watering_logs where field_row_id=work and id=work and liters_applied=12)<>1 then raise exception 'historic_irrigation';end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
   perform public.company_notebook_models(g,2026);
   raise exception 'altra azienda';
 exception when others then if sqlerrm<>'invalid_scope' then raise;end if;end;
 assert not exists(select from public.notebook_plot_rain where parcel_id=plot);
 if exists(select from public.notebook_supplements where garden_id=g) or public.notebook_advanced_dossier(g,2026) is not null or exists(select from public.notebook_crop_plan_imports where garden_id=g)
   then raise exception 'cross_tenant';end if;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into public.gardens(id,name,user_id) values(second_g,'Altra azienda',b),(shared_g,'Stessa azienda',u);
 perform public.set_notebook_module(shared_g,org,a,plan::text);
 assert jsonb_array_length(public.company_notebook_models(shared_g,2026))=4;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.submit_pro_billing_profile(other_org,b,'Altra prova','altro@example.invalid');
 other_bill:=(public.issue_pro_invoice(other_org,a,'other-'||plan,24900,'EUR',current_date,current_date+30,current_date-2,current_date+363)).id;
 perform public.record_pro_payment_and_renewal(other_bill,a);
 perform public.set_notebook_module(second_g,other_org,a,'other-'||plan);
 execute 'set local role authenticated';
 assert public.company_notebook_models(second_g,2026)='[]'::jsonb;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.suspend_pro_organization(org,a,'Prova sospensione');
 if public.notebook_advanced_dossier(g,2026) is not null then raise exception 'suspended';end if;
 begin
   perform public.company_notebook_models(g,2026);
   raise exception 'azienda sospesa';
 exception when others then if sqlerrm<>'module_required' then raise;end if;end;
 perform public.reactivate_pro_organization(org,a);
 assert jsonb_array_length(public.company_notebook_models(g,2026))=4;
 if public.notebook_advanced_dossier(g,2026) is null then raise exception 'reactivation';end if;
 perform public.set_notebook_module(g,org,a,null);
 if public.notebook_advanced_dossier(g,2026) is not null then raise exception 'off';end if;
 perform public.set_notebook_module(g,org,a,plan::text);
 update public.organization_invoices set period_end=current_date-1 where id=bill;
 if public.notebook_advanced_dossier(g,2026) is not null then raise exception 'expired';end if;
end $$;
rollback;
