create table public.notebook_production_cycles (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  parcel_id uuid not null references public.farm_parcels(id) deferrable initially deferred,
  campaign smallint not null check (campaign between 1900 and 2200),
  cultivated_ha numeric not null check (cultivated_ha > 0),
  fields jsonb not null check (jsonb_typeof(fields) = 'object'),
  protocol_changes jsonb not null default '[]' check (jsonb_typeof(protocol_changes) = 'array'),
  flags text[] not null default '{}'
);

create index notebook_production_cycles_campaign on public.notebook_production_cycles(garden_id,campaign);
alter table public.notebook_production_cycles enable row level security;
revoke all on public.notebook_production_cycles from public, anon, authenticated;
grant select,insert,update on public.notebook_production_cycles to authenticated;
create policy production_cycles_read on public.notebook_production_cycles for select to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy production_cycles_insert on public.notebook_production_cycles for insert to authenticated
  with check(exists(select 1 from public.gardens g join public.farm_parcels p on p.garden_id=g.id
    where g.id=notebook_production_cycles.garden_id and p.id=parcel_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null));
create policy production_cycles_update on public.notebook_production_cycles for update to authenticated
  using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null))
  with check(exists(select 1 from public.gardens g join public.farm_parcels p on p.garden_id=g.id
    where g.id=notebook_production_cycles.garden_id and p.id=parcel_id and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null));
