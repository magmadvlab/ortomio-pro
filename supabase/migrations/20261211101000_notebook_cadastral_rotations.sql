create table public.notebook_cadastral_rotations (
 id uuid primary key, garden_id uuid not null references public.gardens(id),
 campaign smallint not null check(campaign between 1900 and 2200),
 parcel_scope text not null default '', ignore_parts boolean not null,
 filters jsonb not null check(jsonb_typeof(filters)='object'),
 revision bigint not null default 1, unique(garden_id,id), unique(garden_id,campaign,parcel_scope,ignore_parts)
);
create table public.notebook_cadastral_rotation_cycles (
 garden_id uuid not null, rotation_id uuid not null, cadastral_parcel_id uuid not null, cycle_id uuid not null,
 primary key(rotation_id,cadastral_parcel_id,cycle_id),
 foreign key(garden_id,rotation_id) references public.notebook_cadastral_rotations(garden_id,id),
 foreign key(garden_id,cadastral_parcel_id) references public.notebook_cadastral_parcels(garden_id,id),
 foreign key(cadastral_parcel_id,cycle_id) references public.notebook_cadastral_assignments(parcel_id,cycle_id) deferrable initially deferred
);
alter table public.notebook_cadastral_rotations enable row level security;
alter table public.notebook_cadastral_rotation_cycles enable row level security;
revoke all on public.notebook_cadastral_rotations,public.notebook_cadastral_rotation_cycles from public,anon,authenticated;
grant select on public.notebook_cadastral_rotations,public.notebook_cadastral_rotation_cycles to authenticated;
create policy cadastral_rotation_read on public.notebook_cadastral_rotations for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy cadastral_rotation_cycle_read on public.notebook_cadastral_rotation_cycles for select to authenticated using(exists(select 1 from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create function public.save_notebook_cadastral_rotation(p_garden uuid,p_id uuid,p_campaign smallint,p_scope text,p_ignore_parts boolean,p_filters jsonb,p_links jsonb,p_revision bigint default 0) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_revision bigint; item jsonb; v_parcel uuid; v_cycle uuid;
begin
 perform 1 from public.gardens g where g.id=p_garden and g.user_id=auth.uid() and to_jsonb(g)->>'archived_at' is null for update;
 if not found then raise exception 'garden_unavailable'; end if;
 if p_scope<>'' and not exists(select 1 from public.farm_parcels where id=p_scope::uuid and garden_id=p_garden) then raise exception 'invalid_scope'; end if;
 if jsonb_typeof(p_links) is distinct from 'array' or jsonb_array_length(p_links)>10000 then raise exception 'invalid_links'; end if;
 select revision into v_revision from public.notebook_cadastral_rotations where id=p_id and garden_id=p_garden and campaign=p_campaign and parcel_scope=p_scope and ignore_parts=p_ignore_parts;
 if coalesce(v_revision,0)<>p_revision then raise exception 'revision_conflict'; end if;
 insert into public.notebook_cadastral_rotations(id,garden_id,campaign,parcel_scope,ignore_parts,filters) values(p_id,p_garden,p_campaign,p_scope,p_ignore_parts,p_filters)
 on conflict(id) do update set filters=excluded.filters,revision=notebook_cadastral_rotations.revision+1
 where notebook_cadastral_rotations.garden_id=p_garden and notebook_cadastral_rotations.campaign=p_campaign and notebook_cadastral_rotations.parcel_scope=p_scope and notebook_cadastral_rotations.ignore_parts=p_ignore_parts returning revision into v_revision;
 if not found then raise exception 'rotation_conflict'; end if;
 delete from public.notebook_cadastral_rotation_cycles where garden_id=p_garden and rotation_id=p_id;
 for item in select value from jsonb_array_elements(p_links) loop
 v_parcel:=(item->>'parcelId')::uuid; v_cycle:=(item->>'cycleId')::uuid;
 perform 1 from public.notebook_cadastral_assignments a join public.notebook_production_cycles c on c.id=a.cycle_id where a.garden_id=p_garden and a.parcel_id=v_parcel and a.cycle_id=v_cycle and c.garden_id=p_garden and (p_scope='' or c.parcel_id::text=p_scope) and (c.fields->>'start')::date<=make_date(p_campaign,12,31) and (c.fields->>'end')::date>=make_date(p_campaign,1,1);
 if not found then raise exception 'invalid_rotation_link'; end if;
 insert into public.notebook_cadastral_rotation_cycles values(p_garden,p_id,v_parcel,v_cycle);
 end loop;
 return v_revision;
end $$;
revoke all on function public.save_notebook_cadastral_rotation(uuid,uuid,smallint,text,boolean,jsonb,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.save_notebook_cadastral_rotation(uuid,uuid,smallint,text,boolean,jsonb,jsonb,bigint) to authenticated;
