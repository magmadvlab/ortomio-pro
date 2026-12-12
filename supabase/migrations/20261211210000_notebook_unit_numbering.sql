alter table public.notebook_settings add column automatic_unit_codes boolean not null default true;

create table public.notebook_unit_codes (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  code_key text not null,
  automatic_number bigint,
  primary key (garden_id,code_key),
  unique (garden_id,automatic_number)
);
alter table public.notebook_unit_codes enable row level security;
revoke all on public.notebook_unit_codes from public, anon, authenticated;

create function public.assign_notebook_unit_code() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  code text := nullif(btrim(new.fields->>'code'),'');
  n bigint;
begin
  if tg_op='UPDATE' then
    if old.garden_id<>new.garden_id then raise exception 'Orto dell’unità produttiva non modificabile'; end if;
    if nullif(btrim(old.fields->>'code'),'') is not null then
      if code is not null and code<>btrim(old.fields->>'code') then
        raise exception 'Il codice identificativo è già assegnato';
      end if;
      new.fields:=jsonb_set(new.fields,'{code}',old.fields->'code');
      return new;
    end if;
  elsif exists(select from public.notebook_production_cycles where id=new.id) then
    -- An upsert runs the UPDATE trigger on the actual stored row.
    return new;
  end if;

  perform 1 from public.gardens where id=new.garden_id for update;
  if code is not null then
    insert into public.notebook_unit_codes(garden_id,code_key) values(new.garden_id,lower(code))
      on conflict do nothing;
    if not found then
      raise exception using errcode='23505',message='Codice identificativo già utilizzato in questo orto';
    end if;
    -- The comparison key is normalized, the original identifier is retained.
    code:=new.fields->>'code';
  else
    if exists(select from public.notebook_settings where garden_id=new.garden_id and not automatic_unit_codes) then
      raise exception 'Inserisci il codice identificativo per la numerazione personalizzata';
    end if;
    select coalesce(max(automatic_number),0) into n from public.notebook_unit_codes where garden_id=new.garden_id;
    loop
      n:=n+1;
      code:='UP-'||case when n<1000 then lpad(n::text,3,'0') else n::text end;
      insert into public.notebook_unit_codes values(new.garden_id,lower(code),n) on conflict do nothing;
      exit when found;
    end loop;
  end if;
  new.fields:=jsonb_set(new.fields,'{code}',to_jsonb(code));
  return new;
end $$;
revoke all on function public.assign_notebook_unit_code() from public,anon,authenticated;
-- Keep the lock through trigger installation even with statement-by-statement runners.
do $reserve$
begin
-- Reserve historical spellings without renaming any unit, including legacy collisions.
lock table public.notebook_production_cycles in share row exclusive mode;
insert into public.notebook_unit_codes(garden_id,code_key)
select distinct garden_id,lower(btrim(fields->>'code')) from public.notebook_production_cycles
where nullif(btrim(fields->>'code'),'') is not null;

create trigger assign_notebook_unit_code before insert or update of fields,garden_id on public.notebook_production_cycles
for each row execute function public.assign_notebook_unit_code();
end $reserve$;

-- Changing settings never renumbers units. Fill only missing historic codes in stable order.
do $$
declare unit uuid;
begin
  for unit in select id from public.notebook_production_cycles where nullif(btrim(fields->>'code'),'') is null
    order by garden_id,campaign,id loop
    update public.notebook_production_cycles set fields=fields where id=unit;
  end loop;
end $$;

-- Compare retries with the identifier assigned by the database.
create or replace function public.save_notebook_cycles(p_garden uuid,p_rows jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare item jsonb; body jsonb; unit public.notebook_production_cycles; expected bigint;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_cycles'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    expected:=(item->>'revision')::bigint;
    perform public.lock_notebook_register(p_garden,expected,'gardens');
    body:=(item-'revision') || jsonb_build_object('protocolChanges',coalesce(item->'protocolChanges','[]'));
    if nullif(btrim(body#>>'{fields,name}'),'') is null or nullif(btrim(body#>>'{fields,crop}'),'') is null
      or (body#>>'{fields,start}')::date is null or (body#>>'{fields,end}')::date is null
      or (body#>>'{fields,start}')::date>(body#>>'{fields,end}')::date
      or jsonb_typeof(body->'flags') is distinct from 'array'
      or not exists(select from public.farm_parcels where id=(body->>'parcel')::uuid and garden_id=p_garden) then raise exception 'invalid_cycle'; end if;
    select * into unit from public.notebook_production_cycles where id=(body->>'id')::uuid and garden_id=p_garden for update;
    if unit.id is not null then
      if nullif(btrim(body#>>'{fields,code}'),'') is null or btrim(body#>>'{fields,code}')=btrim(unit.fields->>'code') then
        body:=jsonb_set(body,'{fields,code}',unit.fields->'code');
      end if;
      if public.notebook_cycle_payload(unit)=body then continue; end if;
    end if;
    if expected<>coalesce(unit.revision,0) then raise exception 'revision_conflict'; end if;
    insert into public.notebook_production_cycles(id,garden_id,parcel_id,campaign,cultivated_ha,fields,protocol_changes,flags)
    values((body->>'id')::uuid,p_garden,(body->>'parcel')::uuid,(body->>'year')::smallint,(body->>'area')::numeric,
      body->'fields',body->'protocolChanges',array(select jsonb_array_elements_text(body->'flags')))
    on conflict(id) do update set parcel_id=excluded.parcel_id,campaign=excluded.campaign,cultivated_ha=excluded.cultivated_ha,
      fields=excluded.fields,protocol_changes=excluded.protocol_changes,flags=excluded.flags,revision=notebook_production_cycles.revision+1
      where notebook_production_cycles.garden_id=p_garden;
    if not found then raise exception 'cycle_conflict'; end if;
  end loop;
end $$;

do $$
declare
  definition text:=pg_get_functiondef('public.restore_notebook_item(uuid,text,smallint,jsonb,uuid)'::regprocedure);
  anchor text:='  when ''sites'' then';
begin
  if strpos(definition,anchor)=0 then raise exception 'unexpected_restore_definition'; end if;
  execute replace(definition,anchor,$change$
    if nullif(btrim(body#>>'{fields,code}'),'') is null and actual#>>'{fields,code}' is not null then
      body:=jsonb_set(body,'{fields,code}',actual#>'{fields,code}');
    end if;
  when 'sites' then$change$);
end $$;

-- Assigned personnel need only the numbering mode to enter an authorized unit.
create function public.notebook_automatic_unit_codes(p_garden uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((select automatic_unit_codes from public.notebook_settings where garden_id=p_garden),true)
  where public.notebook_access(p_garden,'read','gardens');
$$;
revoke all on function public.notebook_automatic_unit_codes(uuid) from public,anon;
grant execute on function public.notebook_automatic_unit_codes(uuid) to authenticated;
