-- Company templates are immutable. Never reuse parcel measurements or document identifiers.
create table public.notebook_company_models (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid not null,
  campaign int not null check(campaign between 1900 and 2100),
  model jsonb not null,
  created_at timestamptz not null default now()
);
create unique index notebook_company_model_identity on public.notebook_company_models
 (organization_id,owner_id,campaign,(model->>'regione'),(model->>'profilo'),(model->>'coltura'),(model->>'versione'));
alter table public.notebook_company_models enable row level security;
revoke all on public.notebook_company_models from public,anon,authenticated;

create function public.company_notebook_models(p_garden uuid,p_campaign int,p_model jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare company uuid; candidate jsonb; start_on date; end_on date;
begin
 perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
 if not found or p_campaign is null or p_campaign not between 1900 and 2100 then raise exception 'invalid_scope';end if;
 select organization_id into company from public.notebook_module_changes where garden_id=p_garden order by id desc limit 1;
 if company is null or public.notebook_advanced_dossier(p_garden,p_campaign) is null then raise exception 'module_required';end if;
 if p_model is not null then
   if jsonb_typeof(p_model)<>'object' or octet_length(p_model::text)>100000
     or p_model-'misure'-array['regione','profilo','campagna','coltura','versione','dal','al','fonte','requisiti']<>'{}'::jsonb
     or (p_model->'campagna') is distinct from to_jsonb(p_campaign)
     or exists(select from unnest(array['regione','profilo','coltura','versione','dal','al','fonte']) k where
        jsonb_typeof(p_model->k) is distinct from 'string' or length(btrim(p_model->>k)) not between 1 and (case when k='fonte' then 2048 else 200 end))
     or jsonb_typeof(p_model->'requisiti') is distinct from 'array' or jsonb_array_length(p_model->'requisiti') not between 1 and 250
     or exists(select from jsonb_array_elements(p_model->'requisiti') r where
       jsonb_typeof(r->'voce') is distinct from 'string' or length(btrim(r->>'voce')) not between 1 and 200 or
       jsonb_typeof(r->'categoria') is distinct from 'string' or length(btrim(r->>'categoria')) not between 1 and 200)
   then raise exception 'invalid_model';end if;
   start_on:=(p_model->>'dal')::date; end_on:=(p_model->>'al')::date;
   if start_on>end_on or not isfinite(start_on) or not isfinite(end_on) then raise exception 'invalid_dates';end if;
   candidate:=jsonb_set(p_model-'misure','{requisiti}',(
     select jsonb_agg(jsonb_build_object('voce',r->>'voce','categoria',r->>'categoria','riferimento','') order by pos)
     from jsonb_array_elements(p_model->'requisiti') with ordinality as x(r,pos)));
   insert into public.notebook_company_models(organization_id,owner_id,campaign,model)
     values(company,auth.uid(),p_campaign,candidate) on conflict do nothing;
   if not exists(select from public.notebook_company_models where organization_id=company and owner_id=auth.uid()
        and campaign=p_campaign and model=candidate) then raise exception 'version_conflict';end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'model',model) order by created_at desc,id),'[]'::jsonb)
   from public.notebook_company_models where organization_id=company and owner_id=auth.uid() and campaign=p_campaign);
end $$;
revoke all on function public.company_notebook_models(uuid,int,jsonb) from public,anon;
grant execute on function public.company_notebook_models(uuid,int,jsonb) to authenticated;
