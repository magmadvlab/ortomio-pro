-- Isolated local stack seeded with fixtures/notebook_browser.sql only.
-- Compare records aged zero, three and five years without changing the clock.
-- This tests archival protection, not legal retention or account erasure.
begin;
do $$
declare
  who uuid:='00000000-0000-4000-8000-000000000001';
  g uuid;
  event_id uuid;
  age integer;
  old_day date;
begin
  assert exists(select from auth.users where id=who and email='qdc1@example.invalid');
  perform set_config('request.jwt.claim.sub',who::text,true);
  foreach age in array array[0,3,5] loop
    g:=gen_random_uuid(); old_day:=(current_date-make_interval(years=>age))::date;
    insert into public.gardens(id,name,user_id) values(g,'Prova temporanea archivio',who);
    set local role authenticated;
    insert into public.treatment_register(garden_id,user_id,treatment_date,product_name,crop_name,area_treated,dosage,dosage_unit)
      values(g,who,old_day,'Simulazione','Prova',100,1,'L') returning id into event_id;
    begin
      delete from public.treatment_register where id=event_id;
      if found then raise exception 'unexpected_record_delete'; end if;
    exception when insufficient_privilege then null;
    end;
    begin
      delete from public.gardens where id=g;
      if found then raise exception 'unexpected_garden_delete';end if;
    exception when raise_exception then if sqlerrm<>'garden_history_requires_archive' then raise; end if;
      when insufficient_privilege then null;
    end;
    perform public.archive_garden(g);
    perform public.archive_garden(g);
    assert exists(select from public.treatment_register where id=event_id and treatment_date=old_day);
    assert exists(select from public.gardens where id=g and archived_at is not null);
    begin
      perform public.revise_notebook_treatment(event_id,'{"notes":"test"}','Prova',false,0);
      raise exception 'unexpected_write_after_archive';
    exception when raise_exception then
      if sqlerrm<>'archived_garden_read_only' then raise; end if;
    end;
    assert exists(select from public.treatment_register where id=event_id and revision_no=0);
    reset role;
  end loop;
end $$;
rollback;
