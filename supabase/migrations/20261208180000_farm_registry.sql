-- Fase 1. Convalida anche le scritture dirette via PostgREST.
create or replace function public.farm_valid_cuaa(code text)
returns boolean language plpgsql immutable strict set search_path = '' as $$
declare
  odds int[] := array[1,0,5,7,9,13,15,17,19,21,2,4,18,20,11,3,6,8,12,14,16,10,22,25,24,23];
  n int;
  total int := 0;
  day_num int;
begin
  if code ~ '^[0-9]{11}$' then
    for i in 1..11 loop
      n := substr(code,i,1)::int * (case when i%2=0 then 2 else 1 end);
      total := total + n - (case when n>9 then 9 else 0 end);
    end loop;
    return code <> '00000000000' and total%10=0;
  end if;
  if code !~ '^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$' then return false; end if;
  day_num := translate(substr(code,10,2),'LMNPQRSTUV','0123456789')::int;
  if day_num > 40 then day_num := day_num-40; end if;
  if day_num not between 1 and (array[31,29,31,30,31,30,31,31,30,31,30,31])[strpos('ABCDEHLMPRST',substr(code,9,1))] then return false; end if;
  for i in 1..15 loop
    n := ascii(substr(code,i,1));
    n := n - (case when n>=65 then 65 else 48 end);
    total := total + (case when i%2=1 then odds[n+1] else n end);
  end loop;
  return ascii(right(code,1))=65+total%26;
end $$;

create table if not exists public.farm_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cuaa text not null check (public.farm_valid_cuaa(cuaa)),
  legal_name text not null check (btrim(legal_name) <> ''),
  vat_number text not null default '' check (vat_number='' or (length(vat_number)=11 and public.farm_valid_cuaa(vat_number))),
  address text not null default '',
  municipality text not null default '',
  province text not null default '' check (province='' or province ~ '^[A-Z]{2}$'),
  istat_code text not null default '' check (istat_code='' or istat_code ~ '^[0-9]{6}$'),
  created_at timestamptz not null default now(),
  unique(user_id,cuaa)
);

create table if not exists public.farm_parcels (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farm_profiles(id) on delete cascade,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  pcg_reference text not null default '',
  cadastral_municipality text not null default '',
  sheet text not null default '',
  parcel text not null default '',
  subparcel text not null default '',
  area_ha numeric not null check (area_ha > 0 and area_ha <= 99999999 and round(area_ha,6)=area_ha),
  eppo_crop_code text,
  source text not null check (source in ('manual','import')),
  field_row_id uuid references public.field_rows(id) on delete set null,
  zone_id uuid references public.garden_zones(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(field_row_id,zone_id) <= 1),
  check ((sheet='' and parcel='' and subparcel='') or (btrim(cadastral_municipality)<>'' and btrim(sheet)<>'' and btrim(parcel)<>''))
);
create unique index if not exists farm_parcels_row_unique on public.farm_parcels(field_row_id) where field_row_id is not null;
create unique index if not exists farm_parcels_zone_unique on public.farm_parcels(zone_id) where zone_id is not null;
create unique index if not exists farm_parcels_cadastral_unique on public.farm_parcels
  (garden_id,farm_id,upper(btrim(cadastral_municipality)),upper(btrim(sheet)),upper(btrim(parcel)),upper(btrim(subparcel))) where parcel<>'';
create index if not exists farm_parcels_garden on public.farm_parcels(garden_id,farm_id);

alter table public.farm_profiles enable row level security;
alter table public.farm_parcels enable row level security;
revoke all on public.farm_profiles, public.farm_parcels from public, anon, authenticated;
grant select,insert on public.farm_profiles, public.farm_parcels to authenticated;
grant update(legal_name,vat_number,address,municipality,province,istat_code) on public.farm_profiles to authenticated;
grant update(name,pcg_reference,cadastral_municipality,sheet,parcel,subparcel,area_ha,field_row_id,zone_id) on public.farm_parcels to authenticated;
drop policy if exists farm_profile_owner on public.farm_profiles;
create policy farm_profile_owner on public.farm_profiles for all to authenticated
  using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists farm_parcel_owner on public.farm_parcels;
create policy farm_parcel_owner on public.farm_parcels for all to authenticated
  using (
    exists(select 1 from public.farm_profiles f where f.id=farm_id and f.user_id=(select auth.uid()))
    and exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=(select auth.uid()))
  ) with check (
    exists(select 1 from public.farm_profiles f where f.id=farm_id and f.user_id=(select auth.uid()))
    and exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=(select auth.uid()))
    and (field_row_id is null or exists(select 1 from public.field_rows r where r.id=farm_parcels.field_row_id and r.garden_id=farm_parcels.garden_id))
    and (zone_id is null or exists(select 1 from public.garden_zones z where z.id=farm_parcels.zone_id and z.garden_id=farm_parcels.garden_id))
  );

-- Il riferimento rimane quello dell'esecuzione anche dopo una riassegnazione.
alter table public.treatment_register
  add column if not exists parcel_id uuid references public.farm_parcels(id),
  add column if not exists parcel_label text;

create or replace function public.capture_treatment_parcel()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  actual_zone uuid;
begin
  if tg_op='UPDATE' then
    if old.parcel_id is distinct from new.parcel_id or old.parcel_label is distinct from new.parcel_label
      or (old.parcel_id is not null and (old.garden_id is distinct from new.garden_id or old.user_id is distinct from new.user_id))
    then raise exception 'Il riferimento storico all’appezzamento è protetto'; end if;
    return new;
  end if;
  new.parcel_id := null;
  new.parcel_label := null;
  if new.garden_id is null then return new; end if;
  if new.field_row_id is not null then
    select r.zone_id into actual_zone from public.field_rows r where r.id=new.field_row_id and r.garden_id=new.garden_id;
    if not found then return new; end if;
  elsif new.bed_row_id is not null then
    select z.id into actual_zone from public.garden_rows b join public.garden_zones z on z.id=b.garden_zone_id
      where b.id=new.bed_row_id and z.garden_id=new.garden_id;
  else
    actual_zone := new.zone_id;
  end if;
  select p.id, concat_ws(' · ',p.name,nullif(p.pcg_reference,''),nullif(p.cadastral_municipality,''),
    case when p.sheet<>'' then 'Fg. '||p.sheet||' part. '||p.parcel||case when p.subparcel<>'' then ' sub. '||p.subparcel else '' end end)
    into new.parcel_id,new.parcel_label
    from public.farm_parcels p join public.farm_profiles f on f.id=p.farm_id
    join public.gardens g on g.id=p.garden_id and g.user_id=f.user_id
    where p.garden_id=new.garden_id and f.user_id=new.user_id
      and (p.field_row_id=new.field_row_id or p.zone_id=actual_zone)
    order by (p.field_row_id is not null) desc limit 1;
  return new;
end $$;
drop trigger if exists capture_treatment_parcel on public.treatment_register;
create trigger capture_treatment_parcel before insert or update on public.treatment_register
  for each row execute function public.capture_treatment_parcel();
