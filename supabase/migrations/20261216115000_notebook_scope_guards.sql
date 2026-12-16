-- Field shares belong to the same revision as the common work code.
do $$
declare
  body text:=pg_get_functiondef('public.save_notebook_detail(uuid,text,uuid,bigint,uuid,text,jsonb)'::regprocedure);
  anchor text:='then raise exception ''unknown_detail''; end if;';
begin
  if position('work_area_key' in body)>0 then return; end if;
  if position(anchor in body)=0 then raise exception 'missing_detail_validation'; end if;
  execute replace(body,anchor,$rule$
    and (p_table='treatment_register' and coalesce(entry->>'use_type','superfici')='superfici'
      and left(k,4)='sqm_' and jsonb_array_length(nullif(entry->'production_unit_ids','null'::jsonb))>1
      and (entry->'production_unit_ids') ? substr(k,5)) is not true
    then raise exception 'unknown_detail'; end if;
    if left(k,4)='sqm_' and (v!~'^[0-9]{1,12}([.][0-9]{1,12})?$' or v::numeric<=0)
      then raise exception 'work_area_key'; end if;
  $rule$);
end $$;

create or replace function public.notebook_guard_work_area() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  item public.treatment_register;
  detail jsonb; code text; field_uuid uuid; ceiling_sqm numeric; assigned numeric;
  fields uuid[]; share numeric; total numeric:=0; unresolved boolean;
begin
  if new.operation='DETAIL' then detail:=new.payload;
  else
    select h.payload into detail from public.notebook_history h
      where h.garden_id=new.garden_id and h.source_table=new.source_table and h.source_id=new.source_id and h.operation='DETAIL'
      order by h.seq desc limit 1;
  end if;
  code:=detail->>'workCode';
  if code is null and not exists(select from jsonb_object_keys(detail) k where left(k,4)='sqm_') then return new; end if;
  select * into item from public.treatment_register
    where garden_id=new.garden_id and id=new.source_id and voided_at is null;
  if not found or coalesce(item.use_type,'superfici')<>'superfici' then return new; end if;
  fields:=case when cardinality(item.production_unit_ids)>0 then item.production_unit_ids
               else array_remove(array[item.parcel_id],null) end;
  if exists(select from jsonb_object_keys(detail) k where left(k,4)='sqm_' and
      (cardinality(fields)<2 or not (substr(k,5)::uuid=any(fields)))) then raise exception 'work_area_field'; end if;
  -- Acquire locks in stable order even if two users selected the plots in reverse.
  for field_uuid in select distinct unnest(fields) order by 1 loop
    share:=case when cardinality(fields)>1 then (detail->>('sqm_'||field_uuid))::numeric else item.area_treated end;
    if share is null or share<=0 then raise exception 'work_area_missing'; end if;
    total:=total+share;
    if code is not null then
      perform pg_advisory_xact_lock(hashtextextended(new.garden_id::text||field_uuid::text||code,0));
    end if;
    select coalesce(item.registered_parcel_sqm,p.area_ha*10000) into ceiling_sqm
      from public.farm_parcels p where p.id=field_uuid and p.garden_id=new.garden_id;
    if cardinality(fields)>1 and ceiling_sqm is null then raise exception 'work_area_unknown'; end if;
    if code is not null then
      select sum(q.sqm),bool_or(q.sqm is null) into assigned,unresolved
      from (
        select case when cardinality(t.production_unit_ids)>1 then (h.payload->>('sqm_'||field_uuid))::numeric
          else t.area_treated end sqm
        from public.treatment_register t
        cross join lateral (select nh.payload from public.notebook_history nh
          where nh.garden_id=t.garden_id and nh.source_table='treatment_register' and nh.source_id=t.id and nh.operation='DETAIL'
          order by nh.seq desc limit 1) h
        where t.garden_id=new.garden_id and t.id<>item.id and t.voided_at is null
          and t.treatment_date=item.treatment_date and coalesce(t.use_type,'superfici')='superfici'
          and (case when cardinality(t.production_unit_ids)>0 then field_uuid=any(t.production_unit_ids) else t.parcel_id=field_uuid end)
          and coalesce(nullif(ltrim(t.registration_number,'0'),''),lower(trim(t.product_name))) =
              coalesce(nullif(ltrim(item.registration_number,'0'),''),lower(trim(item.product_name)))
          and code=h.payload->>'workCode'
      ) q;
      if unresolved then raise exception 'work_area_previous_incomplete'; end if;
    end if;
    if coalesce(assigned,0)+share>ceiling_sqm then
      raise exception 'work_area_exceeded: La somma delle porzioni supera la superficie del campo per questo prodotto e intervento.';
    end if;
  end loop;
  if cardinality(fields)>1 and total is distinct from item.area_treated then raise exception 'work_area_total'; end if;
  return new;
end $$;

revoke all on function public.notebook_guard_work_area() from public,anon,authenticated;
drop trigger if exists notebook_work_area on public.notebook_history;
create trigger notebook_work_area before insert on public.notebook_history
  for each row when (new.source_table='treatment_register' and new.operation in ('DETAIL','UPDATE'))
  execute function public.notebook_guard_work_area();

-- Preserve the register when deletion cascades from account closure.
-- Reaching the minimum term opens review, never a scheduled deletion.
create or replace function public.notebook_retention_through(day_on date)
returns date language sql immutable strict set search_path='' as $$
  select make_date(extract(year from day_on)::int+3,12,31)
$$;
create or replace function public.notebook_account_retention() returns trigger
language plpgsql security definer set search_path='' as $$
declare through_date date;
begin
  if exists(select from auth.users where id=old.user_id) then return old; end if;
  select max(public.notebook_retention_through(treatment_date::date)) into through_date
    from public.treatment_register where garden_id=old.id;
  if through_date >= (now() at time zone 'Europe/Rome')::date then
    raise exception 'notebook_retention_active';
  elsif through_date is not null or exists(select from public.notebook_documents where garden_id=old.id) then
    raise exception 'notebook_retention_review_required';
  end if;
  return old;
end $$;
revoke all on function public.notebook_account_retention() from public,anon,authenticated;
drop trigger if exists notebook_account_retention on public.gardens;
create trigger notebook_account_retention before delete on public.gardens
  for each row execute function public.notebook_account_retention();
