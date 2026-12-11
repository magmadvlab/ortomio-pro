-- Additive migration; owner-scoped until company membership is verified.
create table public.notebook_cadastral_parcels (
 id uuid primary key, garden_id uuid not null references public.gardens(id),
 municipality text not null check(length(btrim(municipality)) between 1 and 100),
 belfiore text not null default '' check(belfiore ~ '^([A-Z][0-9]{3})?$'),
 section text not null default '', sheet text not null check(btrim(sheet) <> ''),
 number text not null check(btrim(number) <> ''), subparcel text not null default '',
 area numeric not null check(area > 0 and area <= 99999999),
 revision bigint not null default 1, unique(garden_id,id)
);
create unique index notebook_cadastral_identity on public.notebook_cadastral_parcels
(garden_id,upper(btrim(municipality)),upper(btrim(section)),regexp_replace(upper(btrim(sheet)),'^0+([0-9]+)$','\\1'),regexp_replace(upper(btrim(number)),'^0+([0-9]+)$','\\1'),regexp_replace(upper(btrim(subparcel)),'^0+([0-9]+)$','\\1'));
create table public.notebook_cadastral_assignments (
 garden_id uuid not null, parcel_id uuid not null, cycle_id uuid not null references public.notebook_production_cycles(id),
 area numeric not null check(area > 0 and area <= 99999999),
 primary key(parcel_id,cycle_id),
 foreign key(garden_id,parcel_id) references public.notebook_cadastral_parcels(garden_id,id)
);
alter table public.notebook_cadastral_parcels enable row level security;
alter table public.notebook_cadastral_assignments enable row level security;
revoke all on public.notebook_cadastral_parcels,public.notebook_cadastral_assignments from public,anon,authenticated;
grant select on public.notebook_cadastral_parcels,public.notebook_cadastral_assignments to authenticated;
create policy cadastral_read on public.notebook_cadastral_parcels for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy cadastral_assignment_read on public.notebook_cadastral_assignments for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create function public.save_notebook_cadastre(p_garden uuid,p_row jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_id uuid := (p_row->>'id')::uuid; v_revision bigint; v_area numeric := (p_row->>'area')::numeric; a jsonb; c public.notebook_production_cycles;
begin
 perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null for update;
 if not found then raise exception 'garden_unavailable'; end if;
 if jsonb_typeof(p_row->'allocations') is distinct from 'array' then raise exception 'invalid_allocations'; end if;
 select revision into v_revision from public.notebook_cadastral_parcels where id=v_id and garden_id=p_garden;
 if coalesce(v_revision,0) <> p_revision then raise exception 'revision_conflict'; end if;
 if exists(select 1 from public.notebook_cadastral_parcels p where p.garden_id=p_garden and p.id<>v_id and p.belfiore<>'' and p.belfiore=p_row->>'belfiore' and upper(btrim(p.section))=upper(btrim(p_row->>'section')) and regexp_replace(upper(btrim(p.sheet)),'^0+([0-9]+)$','\\1')=regexp_replace(upper(btrim(p_row->>'sheet')),'^0+([0-9]+)$','\\1') and regexp_replace(upper(btrim(p.number)),'^0+([0-9]+)$','\\1')=regexp_replace(upper(btrim(p_row->>'number')),'^0+([0-9]+)$','\\1') and regexp_replace(upper(btrim(p.subparcel)),'^0+([0-9]+)$','\\1')=regexp_replace(upper(btrim(p_row->>'subparcel')),'^0+([0-9]+)$','\\1')) then raise exception 'duplicate_cadastral_identity'; end if;
 insert into public.notebook_cadastral_parcels(id,garden_id,municipality,belfiore,section,sheet,number,subparcel,area)
 values(v_id,p_garden,p_row->>'municipality',p_row->>'belfiore',p_row->>'section',p_row->>'sheet',p_row->>'number',p_row->>'subparcel',v_area)
 on conflict(id) do update set municipality=excluded.municipality,belfiore=excluded.belfiore,section=excluded.section,sheet=excluded.sheet,number=excluded.number,subparcel=excluded.subparcel,area=excluded.area,revision=notebook_cadastral_parcels.revision+1
 where notebook_cadastral_parcels.garden_id=p_garden returning revision into v_revision;
 if not found then raise exception 'parcel_conflict'; end if;
 delete from public.notebook_cadastral_assignments where garden_id=p_garden and parcel_id=v_id;
 for a in select value from jsonb_array_elements(p_row->'allocations') loop
 select * into c from public.notebook_production_cycles where id=(a->>'cycleId')::uuid and garden_id=p_garden for update;
 if not found or (c.fields->>'start')::date is null or (c.fields->>'end')::date is null or (c.fields->>'start')::date>(c.fields->>'end')::date then raise exception 'invalid_cycle'; end if;
 if coalesce((select sum(area) from public.notebook_cadastral_assignments where cycle_id=c.id),0)+(a->>'area')::numeric>c.cultivated_ha then raise exception 'cycle_area_exceeded'; end if;
 insert into public.notebook_cadastral_assignments values(p_garden,v_id,c.id,(a->>'area')::numeric);
 end loop;
 if exists(select 1 from public.notebook_cadastral_assignments a join public.notebook_production_cycles c on c.id=a.cycle_id where a.parcel_id=v_id and (select sum(b.area) from public.notebook_cadastral_assignments b join public.notebook_production_cycles d on d.id=b.cycle_id where b.parcel_id=v_id and (d.fields->>'start')::date <= (c.fields->>'start')::date and (d.fields->>'end')::date >= (c.fields->>'start')::date)>v_area) then raise exception 'parcel_area_exceeded'; end if;
 return v_revision;
end $$;
revoke all on function public.save_notebook_cadastre(uuid,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.save_notebook_cadastre(uuid,jsonb,bigint) to authenticated;
