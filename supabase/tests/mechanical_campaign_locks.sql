-- psql -v work=UUID on an isolated database with an active, unlocked fixture
\set ON_ERROR_STOP on
begin;
select w.garden_id as garden,g.user_id as owner,w.id as work_id,w.work_date as original_date
from public.mechanical_work_register w join public.gardens g on g.id=w.garden_id
where w.id=:'work' and g.archived_at is null \gset
select set_config('test.work',:'work_id',true),set_config('test.garden',:'garden',true);
select (extract(year from :'original_date'::date)::int -
  ((to_char(:'original_date'::date,'MM-DD') < cal)::int))::text||'-'||cal as start_date
from (select coalesce((select campaign_start from public.notebook_settings where garden_id=:'garden'),'01-01') cal) t \gset
set local role authenticated;
set local request.jwt.claim.sub=:'owner';
select public.set_mechanical_campaign_lock(:'garden',:'start_date',true);
do $$
declare
  w public.mechanical_work_register;
  boundary date;
  locked public.mechanical_campaign_locks;
begin
  select * into strict w from public.mechanical_work_register where id=current_setting('test.work')::uuid;
  select * into strict locked from public.mechanical_campaign_locks where garden_id=w.garden_id
    and w.work_date between starts_on and ends_on;
  foreach boundary in array array[locked.starts_on,locked.ends_on] loop
    begin
      insert into public.mechanical_work_register(garden_id,user_id,work_type,work_date,area_m2)
        values(w.garden_id,auth.uid(),w.work_type,boundary,1);
      raise exception 'insert_allowed';
    exception when raise_exception then if sqlerrm<>'mechanical_campaign_closed' then raise; end if;
    end;
  end loop;
  begin
    update public.mechanical_work_register set work_date=locked.starts_on-1 where id=w.id;
    raise exception 'date_change_allowed';
  exception when raise_exception then if sqlerrm<>'mechanical_campaign_closed' then raise; end if;
  end;
  begin
    delete from public.mechanical_work_register where id=w.id;
    raise exception 'delete_allowed';
  exception when raise_exception then if sqlerrm<>'mechanical_campaign_closed' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  assert not exists (select from public.mechanical_campaign_locks where garden_id=w.garden_id);
  assert not exists (select from public.mechanical_work_register where id=w.id);
  begin
    perform public.set_mechanical_campaign_lock(w.garden_id,locked.starts_on,false);
    raise exception 'foreign_unlock_allowed';
  exception when raise_exception then if sqlerrm<>'garden_unavailable' then raise; end if;
  end;
end $$;
set local request.jwt.claim.sub=:'owner';
select public.set_mechanical_campaign_lock(:'garden',:'start_date',false);
rollback;
