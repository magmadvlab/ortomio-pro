-- Append-only supplements. Never update a treatment, dispatch, delivery note or stock balance.
create table public.notebook_supplements (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  source_table text not null,
  source_id uuid not null,
  item text not null check(length(item) between 1 and 100),
  revision integer not null check(revision>0),
  details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<16000),
  author uuid not null,
  created_at timestamptz not null default now(),
  primary key(garden_id,source_table,source_id,item,revision)
);
alter table public.notebook_supplements enable row level security;
revoke all on public.notebook_supplements from public,anon,authenticated;
grant select on public.notebook_supplements to authenticated;
create policy read_owned_supplement on public.notebook_supplements for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));

create function public.save_notebook_supplement(p_garden uuid,p_table text,p_id uuid,p_item text,p_previous integer,p_details jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare prev public.notebook_supplements; valid boolean; field text; doc public.notebook_documents;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'invalid_garden';end if;
  if p_table='notebook_production_dispatch_lines' then
    perform 1 from public.notebook_production_dispatch_lines
      where garden_id=p_garden and dispatch_id=p_id and source_key=p_item;
    if not found then raise exception 'invalid_line';end if;
    if p_details-'photo'-'mark'-'proof'-'name'<>'{}'::jsonb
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
revoke all on function public.save_notebook_supplement(uuid,text,uuid,text,integer,jsonb) from public,anon;
grant execute on function public.save_notebook_supplement(uuid,text,uuid,text,integer,jsonb) to authenticated;
