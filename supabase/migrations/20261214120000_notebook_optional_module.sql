-- No change to existing access. An operator explicitly binds a garden to a paid company.
create table public.notebook_module_changes (
  id bigint generated always as identity primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid references public.organization_invoices(id),
  actor_id uuid not null,
  created_at timestamptz not null default now()
);
create index notebook_module_latest on public.notebook_module_changes(garden_id,id desc);
alter table public.notebook_module_changes enable row level security;
revoke all on public.notebook_module_changes from public,anon,authenticated;

create function public.notebook_period_paid(p_org uuid,p_invoice uuid,p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select from public.organization_commercial_accounts a
    join public.organizations o on o.id=a.organization_id
    join public.organization_invoices i on i.commercial_account_id=a.id
    where o.id=p_org and o.owner_id=p_owner and i.id=p_invoice
      and a.status in ('Active','AwaitingPayment') and a.cancelled_at is null
      and (a.suspended_at is null or a.reactivated_at>=a.suspended_at)
      and i.status='Paid' and i.paid_at<=now()
      and (now() at time zone 'Europe/Rome')::date >= i.period_start
      and (now() at time zone 'Europe/Rome')::date < i.period_end
  );
$$;
revoke all on function public.notebook_period_paid(uuid,uuid,uuid) from public,authenticated,anon;

create function public.set_notebook_module(p_garden uuid,p_org uuid,p_actor uuid,p_reference text)
returns boolean language plpgsql security definer set search_path='' as $$
declare owner uuid; invoice uuid; prev public.notebook_module_changes;
begin
  if not exists(select from public.profiles where id=p_actor and (role='admin' or is_superadmin))
    then raise exception 'admin_required'; end if;
  select g.user_id into owner from public.gardens g join public.organizations o on o.owner_id=g.user_id
    where g.id=p_garden and o.id=p_org and g.archived_at is null for update of g;
  if not found then raise exception 'invalid_scope';end if;
  select * into prev from public.notebook_module_changes where garden_id=p_garden order by id desc limit 1;
  if prev.invoice_id is not null and prev.organization_id<>p_org then raise exception 'already_assigned'; end if;
  if p_reference is not null then
    select id into invoice from public.organization_invoices where external_reference=p_reference;
    if not public.notebook_period_paid(p_org,invoice,owner) then raise exception 'payment_required';end if;
  end if;
  if invoice is distinct from prev.invoice_id then
    insert into public.notebook_module_changes(garden_id,organization_id,invoice_id,actor_id)
      values(p_garden,p_org,invoice,p_actor);
  end if;
  return invoice is not null;
end $$;
revoke all on function public.set_notebook_module(uuid,uuid,uuid,text) from public,authenticated,anon;
grant execute on function public.set_notebook_module(uuid,uuid,uuid,text) to service_role;

-- Read-only dossier. Never expose a billing record, document content or a different garden.
create function public.notebook_advanced_dossier(p_garden uuid,p_campaign int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare link public.notebook_module_changes;
begin
  select * into link from public.notebook_module_changes where garden_id=p_garden order by id desc limit 1;
  if not found or link.invoice_id is null or not exists(
    select from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null
  ) or not public.notebook_period_paid(link.organization_id,link.invoice_id,auth.uid())
  then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,
    'category',d.category,'from',d.valid_from,'until',d.valid_until,'reference',d.reference,'targets',(select jsonb_agg(l.target_table||'/'||l.target_id) from public.notebook_document_links l
      where l.document_id=d.id and l.garden_id=p_garden),'links',(select count(*) from public.notebook_document_links l
      where l.document_id=d.id and l.garden_id=p_garden)) order by d.created_at,d.id),'[]'::jsonb)
    from public.notebook_documents d where d.garden_id=p_garden and d.campaign=p_campaign
      and not exists(select from public.notebook_documents v where v.garden_id=p_garden and v.supersedes=d.id));
end $$;
revoke all on function public.notebook_advanced_dossier(uuid,int) from public,anon;
grant execute on function public.notebook_advanced_dossier(uuid,int) to authenticated;

alter table public.farm_equipment add column hourly_eur numeric(10,2) check(hourly_eur>=0 and hourly_eur<'Infinity'::numeric),
  add column functional_check_due date;
alter table public.farm_operators add column hourly_eur numeric(10,2) check(hourly_eur>=0 and hourly_eur<'Infinity'::numeric);

-- Keep the source geometry with the import, not in the live cadastral record.
alter table public.notebook_crop_plan_imports add column graphic_rows jsonb;
create function public.import_notebook_graphic_plan(p_garden uuid,p_id uuid,p_file text,p_rows jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>4000000
    or exists(select from jsonb_array_elements(p_rows) r where r#>>'{geometry,type}' is distinct from 'Polygon'
      or jsonb_typeof(r#>'{geometry,coordinates}') is distinct from 'array')
  then raise exception 'invalid_graphic_plan';end if;
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'invalid_scope';end if;
  if exists(select from public.notebook_crop_plan_imports where garden_id=p_garden and id=p_id and graphic_rows is null)
    then raise exception 'graphic_plan_conflict';end if;
  perform public.import_notebook_crop_plan(p_garden,p_id,p_file,p_rows);
  select graphic_rows into previous from public.notebook_crop_plan_imports
    where garden_id=p_garden and id=p_id for update;
  if not found or (previous is not null and previous<>p_rows) then raise exception 'graphic_plan_conflict';end if;
  update public.notebook_crop_plan_imports set graphic_rows=p_rows
    where garden_id=p_garden and id=p_id and graphic_rows is null;
  return p_id;
end $$;
revoke all on function public.import_notebook_graphic_plan(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.import_notebook_graphic_plan(uuid,uuid,text,jsonb) to authenticated;
