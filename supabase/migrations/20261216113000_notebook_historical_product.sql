-- Keep the existing current-use filter for all plans. Past facts require a
-- recorded source and remain subject to documentary review.
create or replace function public.notebook_catalog_fact(registration text, applied date, evidence text)
returns public.phyto_catalog language plpgsql stable security invoker set search_path='' as $$
declare item public.phyto_catalog;
begin
  if applied < (now() at time zone 'Europe/Rome')::date and
    evidence ~ '^\[Impiego storico\] [^[:space:]]' then
    select * into item from public.phyto_catalog c where c.registration_number=registration
      and c.authorization_expires >= applied and c.authorization_expires < (now() at time zone 'Europe/Rome')::date
      and (c.revoked_from is null or c.revoked_from > applied)
      and nullif(btrim(c.active_ingredient),'') is not null;
    if not found then raise exception 'Verifica prodotto e data storica con la fonte originale.'; end if;
    return item;
  end if;
  return public.planner_catalog_product(registration);
end $$;
revoke all on function public.notebook_catalog_fact(text,date,text) from public,anon;
grant execute on function public.notebook_catalog_fact(text,date,text) to authenticated, service_role;

create or replace function public.check_planner_catalog_product() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and old.status='completed' and
    (new.catalog_registration_number is distinct from old.catalog_registration_number or
     (old.catalog_registration_number is not null and new.product_name is distinct from old.product_name))
    then raise exception 'Prodotto già registrato. Usa la rettifica nel Quaderno.'; end if;
  if new.catalog_registration_number is not null then
    new.product_name:=(public.notebook_catalog_fact(new.catalog_registration_number,new.actual_application_date::date,new.notes)).name;
  end if;
  return new;
end $$;

do $$
declare
  body text:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
  anchor text:='public.planner_catalog_product(plan.catalog_registration_number) c;';
begin
  if strpos(body,'public.notebook_catalog_fact(plan.catalog_registration_number,')>0 then return; end if;
  if strpos(body,anchor)=0 then raise exception 'unexpected_catalog_reference'; end if;
  execute replace(body,anchor,$change$public.notebook_catalog_fact(plan.catalog_registration_number,new.treatment_date::date,plan.notes) c;
    if plan.notes like '[Impiego storico] %' then
      if plan.actual_application_date::date is distinct from new.treatment_date::date then
        raise exception 'Data diversa dalla fonte storica.';
      end if;
      new.register_warnings:=array_append(new.register_warnings,'Impiego storico dichiarato. Verificare fonte e condizioni alla data indicata.');
    end if;$change$);
end $$;
