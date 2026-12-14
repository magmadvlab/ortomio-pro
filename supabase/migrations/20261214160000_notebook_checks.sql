-- No edits to previous declarations. Require explicit evidence on new ones.
create function public.check_lot_evidence() returns trigger language plpgsql set search_path='' as $$
declare product_name text; issued date;
begin
 if new.source_table <> 'notebook_production_dispatch_lines' then return new; end if;
 select l.product,h.dispatched_on into product_name,issued from public.notebook_production_dispatch_lines l
 join public.notebook_production_dispatches h on h.id=l.dispatch_id and h.garden_id=l.garden_id
 where l.garden_id=new.garden_id and l.dispatch_id=new.source_id and l.source_key=new.item;
 if nullif(new.details->>'photo','') is not null and
   (new.details->>'photoRights' is distinct from 'confirmed' or
    nullif(trim(new.details->>'photoReference'),'') is null) then raise exception 'missing_photo_permission'; end if;
 if nullif(new.details->>'mark','') is not null and not exists(
   select from public.notebook_documents d where d.garden_id=new.garden_id and d.id=(new.details->>'proof')::uuid
   and d.category='Altra prova' and d.valid_from<=issued and d.valid_until>=issued
   and nullif(trim(d.reference),'') is not null and new.details->>'proofReference'=d.reference
   and new.details->>'certifiedProduct'=product_name and new.details->>'sourceKey'=new.item
 ) then raise exception 'missing_lot_certificate'; end if;
 return new;
end $$;
create trigger require_lot_evidence before insert on public.notebook_supplements
 for each row execute function public.check_lot_evidence();

create function public.notebook_stock_detail(p_garden uuid,p_date date)
returns table(lot uuid,day date,origin text,event uuid,reason text,unit text,delta numeric)
language sql stable security definer set search_path='' as $$
 with owned as (select g.id from public.gardens g where g.id=p_garden and g.user_id=auth.uid()
   and p_date<=(now() at time zone 'Europe/Rome')::date)
 select m.inventory_id,m.operation_date,'manual',m.id,m.reason::text,m.unit::text,
    case when m.reason='carico' then m.quantity else -m.quantity end
 from public.notebook_stock_movements m join owned g on g.id=m.garden_id
 where m.user_id=auth.uid() and m.operation_date<=p_date
 union all
 select t.inventory_id,t.treatment_date::date,'treatment',t.id,'Trattamento',t.inventory_unit::text,-t.inventory_used
 from public.treatment_register t join owned g on g.id=t.garden_id
 where t.user_id=auth.uid() and t.inventory_id is not null and t.inventory_used>0 and t.treatment_date::date<=p_date
$$;
revoke all on function public.notebook_stock_detail(uuid,date) from public,anon;
grant execute on function public.notebook_stock_detail(uuid,date) to authenticated;

create or replace function public.save_notebook_supplement(p_garden uuid,p_table text,p_id uuid,p_item text,p_previous integer,p_details jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare prev public.notebook_supplements; valid boolean; field text; doc public.notebook_documents;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'invalid_garden';end if;
  if p_table='notebook_production_dispatch_lines' then
    perform 1 from public.notebook_production_dispatch_lines
      where garden_id=p_garden and dispatch_id=p_id and source_key=p_item;
    if not found then raise exception 'invalid_line';end if;
    if p_details-array['photoRights','photoReference','proofReference','certifiedProduct','sourceKey']-'photo'-'mark'-'proof'-'name'<>'{}'::jsonb
      or coalesce(p_details->>'mark','') not in ('','DOP','IGP','STG')
      or coalesce(length(p_details->>'name'),0)>200
      or (coalesce(p_details->>'mark','')='' and (nullif(btrim(p_details->>'name'),'') is not null or nullif(p_details->>'proof','') is not null))
      or (coalesce(p_details->>'mark','')<>'' and (nullif(btrim(p_details->>'name'),'') is null or nullif(p_details->>'proof','') is null))
      then raise exception 'invalid_mark';end if;
    foreach field in array array['photo','proof'] loop
      if nullif(p_details->>field,'') is null then continue;end if;
      select * into doc from public.notebook_documents d where d.garden_id=p_garden and d.id=(p_details->>field)::uuid
        and not exists(select from public.notebook_documents v where v.garden_id=p_garden and v.supersedes=d.id);
      if not found or (field='photo' and doc.category<>'Fotografia di campo')
        or (field='proof' and (doc.category='Fotografia di campo' or not exists(
          select from public.notebook_production_dispatches h where h.garden_id=p_garden and h.id=p_id
          and (doc.valid_from is null or doc.valid_from<=h.dispatched_on)
          and (doc.valid_until is null or doc.valid_until>=h.dispatched_on)))) then raise exception 'invalid_evidence';end if;
    end loop;
  else
    if p_table not in ('watering_logs','mechanical_work_register','planting_batches','garden_tasks','harvest_logs',
       'treatment_register','fertilizer_application_logs','notebook_operation_records') or p_table is null
      then raise exception 'invalid_source';end if;
    execute format('select exists(select from public.%I where garden_id=$1 and id=$2)',p_table) into valid using p_garden,p_id;
    if not valid then raise exception 'invalid_record';end if;
    if p_details-array['crop','operator','machine','hours','rate','machineHours','machineRate','supplies','external','other','reference']<>'{}'::jsonb
      or jsonb_typeof(p_details->'reference') is distinct from 'string'
      or exists(select from jsonb_each(p_details) f where f.key in ('operator','machine','crop') and jsonb_typeof(f.value)<>'string')
      or coalesce(length(btrim(p_details->>'reference')),0) not between 1 and 200
      then raise exception 'invalid_cost';end if;
    foreach field in array array['hours','rate','machineHours','machineRate','supplies','external','other'] loop
      if jsonb_typeof(p_details->field) is distinct from 'number' or (p_details->>field)::numeric not between 0 and 9999999
        then raise exception 'invalid_amount';end if;
    end loop;
  end if;
  select * into prev from public.notebook_supplements where garden_id=p_garden and source_table=p_table
    and source_id=p_id and item=p_item order by revision desc limit 1;
  if prev.details=p_details then return prev.revision;end if;
  if p_previous is distinct from coalesce(prev.revision,0) then raise exception 'stale_supplement';end if;
  insert into public.notebook_supplements(garden_id,source_table,source_id,item,revision,details,author)
    values(p_garden,p_table,p_id,p_item,p_previous+1,p_details,auth.uid());
  return p_previous+1;
end $$;


create table public.notebook_plot_rain(
 garden_id uuid not null references public.gardens(id) on delete cascade,
 parcel_id uuid not null references public.farm_parcels(id) on delete cascade,
 day date not null,issued date not null, kind text not null check(kind in ('archive','forecast')),
 mm numeric not null check(mm between 0 and 3000),latitude numeric not null check(latitude between -90 and 90),
 longitude numeric not null check(longitude between -180 and 180),
 primary key(garden_id,parcel_id,day,kind,issued)
);
alter table public.notebook_plot_rain enable row level security;
revoke all on public.notebook_plot_rain from public,anon,authenticated;
grant select on public.notebook_plot_rain to authenticated;
create policy read_plot_rain on public.notebook_plot_rain for select to authenticated using (
 exists(select from public.gardens g join public.farm_parcels p on p.garden_id=g.id
 where g.id=notebook_plot_rain.garden_id and p.id=notebook_plot_rain.parcel_id and g.user_id=auth.uid()));
create function public.save_plot_rain(p_garden uuid,p_plot uuid,p_day date,p_lat numeric,p_lon numeric,p_rows jsonb)
returns int language plpgsql security definer set search_path='' as $$
declare n int;
begin
 perform 1 from public.gardens g join public.farm_parcels p on p.garden_id=g.id
 where g.id=p_garden and g.user_id=auth.uid() and p.id=p_plot and g.archived_at is null for update of p;
 if not found or p_day is distinct from (now() at time zone 'Europe/Rome')::date
 or jsonb_array_length(p_rows) not between 1 and 37 then raise exception 'invalid_scope';end if;
 if exists(select from jsonb_to_recordset(p_rows) r(day date,kind text,mm numeric) where
   (case when kind='archive' then day between p_day-30 and p_day-1 else day between p_day and p_day+6 end) is not true)
 then raise exception 'invalid_period';end if;
 insert into public.notebook_plot_rain
 select p_garden,p_plot,r.day,case when r.kind='archive' then r.day else p_day end,r.kind,r.mm,p_lat,p_lon
 from jsonb_to_recordset(p_rows) r(day date,kind text,mm numeric)
 on conflict do nothing;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.save_plot_rain(uuid,uuid,date,numeric,numeric,jsonb) from public,anon;
grant execute on function public.save_plot_rain(uuid,uuid,date,numeric,numeric,jsonb) to authenticated;
