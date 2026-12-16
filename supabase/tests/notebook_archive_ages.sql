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
  who:=gen_random_uuid();
  insert into auth.users(id,email,raw_user_meta_data) values(who,who::text||'@example.invalid','{"first_name":"Prova","last_name":"Archivio"}');
  perform set_config('request.jwt.claim.sub',who::text,true);
  assert public.notebook_retention_through('2026-01-01')='2029-12-31'::date;
  assert public.notebook_retention_through('2026-12-31')<'2030-01-01'::date;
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
    -- Simulate the cascading deletion of an account on an isolated user.
    begin
      delete from auth.users where id=who;
      raise exception 'account_closure_deleted_register';
    exception when raise_exception then
      if sqlerrm not in ('notebook_retention_active','notebook_retention_review_required') then raise; end if;
    end;
    assert exists(select from public.treatment_register where id=event_id);
  end loop;
end $$;
rollback;
