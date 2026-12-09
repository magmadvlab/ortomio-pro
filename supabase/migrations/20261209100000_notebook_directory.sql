create table public.farm_estates (
  id uuid primary key default gen_random_uuid(),
  garden_id uuid not null references public.gardens on delete cascade,
  name text not null check(length(btrim(name)) between 1 and 200),
  unique (garden_id,id)
);
create unique index farm_estate_name on public.farm_estates(garden_id,lower(btrim(name)));
alter table public.farm_estates enable row level security;
revoke all on public.farm_estates from public, anon, authenticated;
grant select,insert(garden_id,name),update(name) on public.farm_estates to authenticated;
create policy estate_owner on public.farm_estates to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()))
  with check(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and g.archived_at is null));
alter table public.farm_parcels add column estate_id uuid,
  add foreign key(garden_id,estate_id) references public.farm_estates(garden_id,id);
grant update(estate_id) on public.farm_parcels to authenticated;

-- Un fornitore può svolgere anche lavorazioni per conto dell’azienda.
alter table public.certified_suppliers add column is_contractor boolean not null default false;
grant select,insert(garden_id,name,type,status,is_contractor),update(name,type,status,is_contractor)
  on public.certified_suppliers to authenticated;
create trigger supplier_archive_guard before insert or update or delete on public.certified_suppliers
  for each row execute function public.guard_notebook_archive();
create trigger estate_archive_guard before insert or update or delete on public.farm_estates
  for each row execute function public.guard_notebook_archive();

alter table public.notebook_documents add unique(garden_id,id);
create table public.notebook_document_links (
  garden_id uuid not null,
  document_id uuid not null,
  target_table text not null,
  target_id uuid not null,
  event_kind text not null default '',
  label text not null check(length(btrim(label)) between 1 and 500),
  primary key(document_id,target_table,target_id,event_kind),
  foreign key(garden_id,document_id) references public.notebook_documents(garden_id,id) on delete cascade
);
create index notebook_document_target on public.notebook_document_links(garden_id,target_table,target_id,event_kind);
alter table public.notebook_document_links enable row level security;
revoke all on public.notebook_document_links from public,anon,authenticated;
grant select,insert,delete on public.notebook_document_links to authenticated;
create policy document_link_owner on public.notebook_document_links to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()))
  with check(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid() and g.archived_at is null));
create trigger link_archive_guard before insert or delete on public.notebook_document_links
  for each row execute function public.guard_notebook_archive();

create function public.check_notebook_document_target() returns trigger
language plpgsql security invoker set search_path='' as $$
declare scope_column text; scope_id uuid; present boolean; allowed_kinds text[];
begin
  if new.target_table in ('farm_profiles','farm_operators','farm_equipment') then
    scope_column := 'user_id'; scope_id := auth.uid();
  elsif new.target_table in ('farm_parcels','farm_estates','certified_suppliers','treatment_register',
    'fertilizer_application_logs','watering_logs','mechanical_work_register','harvest_logs','garden_tasks','planting_batches') then
    scope_column := 'garden_id'; scope_id := new.garden_id;
  else
    raise exception 'unknown_document_target';
  end if;
  allowed_kinds := case new.target_table
    when 'treatment_register' then array['Trattamento']
    when 'fertilizer_application_logs' then array['Concimazione']
    when 'watering_logs' then array['Irrigazione']
    when 'mechanical_work_register' then array['Lavorazione']
    when 'harvest_logs' then array['Raccolta']
    when 'garden_tasks' then array['Semina','Trapianto']
    when 'planting_batches' then array['Semina','Trapianto']
    else array[''] end;
  if not new.event_kind=any(allowed_kinds) then raise exception 'invalid_document_event'; end if;
  execute format('select exists(select from public.%I where id=$1 and %I=$2)',new.target_table,scope_column)
    into present using new.target_id,scope_id;
  if not present then raise exception 'unavailable_document_target'; end if;
  return new;
end $$;
create trigger check_document_target before insert on public.notebook_document_links
  for each row execute function public.check_notebook_document_target();


create or replace function public.notebook_private_copy(p_garden uuid,p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'data',public.notebook_snapshot(p_garden,p_owner,false),
    'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.seq) from public.notebook_history h where h.garden_id=g.id),'[]'),
    'revisions',coalesce((select jsonb_agg(to_jsonb(r) order by r.treatment_id,r.revision)
      from public.treatment_register_revisions r join public.treatment_register t on t.id=r.treatment_id
      where t.garden_id=g.id and t.user_id=p_owner),'[]'),
    'imports',coalesce((select jsonb_agg(to_jsonb(i) order by i.external_id) from public.notebook_imports i where i.garden_id=g.id),'[]'),
    'cases',coalesce((select jsonb_agg(to_jsonb(c) order by c.case_id,c.version) from public.notebook_cases c where c.garden_id=g.id),'[]'),
    'documents',coalesce((select jsonb_agg((to_jsonb(d)-'path') || jsonb_build_object('links',coalesce((select jsonb_agg(to_jsonb(l)-'garden_id'-'document_id' order by l.target_table,l.target_id,l.event_kind) from public.notebook_document_links l where l.document_id=d.id),'[]')) order by d.id) from public.notebook_documents d where d.garden_id=g.id),'[]'))
  from public.gardens g where g.id=p_garden and g.user_id=p_owner
$$;
