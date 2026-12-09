create table public.notebook_delivery_sites (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 200),
  primary key (garden_id, name)
);

alter table public.notebook_delivery_sites enable row level security;
revoke all on public.notebook_delivery_sites from public, anon, authenticated;
grant select, insert on public.notebook_delivery_sites to authenticated;

create policy delivery_sites_read on public.notebook_delivery_sites for select to authenticated
  using (exists (select 1 from public.gardens g where g.id = garden_id and g.user_id = auth.uid()));
create policy delivery_sites_insert on public.notebook_delivery_sites for insert to authenticated
  with check (exists (select 1 from public.gardens g where g.id = garden_id and g.user_id = auth.uid() and g.archived_at is null));

insert into public.notebook_delivery_sites (garden_id, name)
select distinct garden_id, btrim(fields->>'destination')
from public.notebook_production_cycles
where length(btrim(fields->>'destination')) between 1 and 200;

create function public.remember_notebook_delivery_site() returns trigger
language plpgsql set search_path = '' as $$
begin
  if nullif(btrim(new.fields->>'destination'), '') is not null then
    insert into public.notebook_delivery_sites (garden_id, name)
    values (new.garden_id, btrim(new.fields->>'destination'))
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.remember_notebook_delivery_site() from public, anon, authenticated;

create trigger remember_notebook_delivery_site
after insert or update of fields on public.notebook_production_cycles
for each row execute function public.remember_notebook_delivery_site();
