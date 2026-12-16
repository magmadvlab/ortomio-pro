-- A plan can reference a private product OR the shared registry. No fictitious
-- concentration, dose, harvest interval or inventory is needed for a catalog entry.
alter table public.nutrition_treatments
  add column catalog_registration_number text,
  add constraint nutrition_catalog_reference check (catalog_registration_number is null or (
    catalog_registration_number ~ '^[0-9]{6}$' and product_id is null and product_type='treatment'
  ));

create function public.planner_catalog_product(registration text)
returns public.phyto_catalog language plpgsql stable security invoker set search_path='' as $$
declare item public.phyto_catalog;
begin
  select * into item from public.phyto_catalog c where c.registration_number=registration
    and c.status ~ '^(Autorizzato|Ri-registrato|Rinnovato)( |$)'
    and c.authorization_expires >= (now() at time zone 'Europe/Rome')::date
    and c.revoked_from is null and nullif(btrim(c.active_ingredient),'') is not null;
  if not found then raise exception 'Prodotto non disponibile. Ricontrolla il catalogo ministeriale.'; end if;
  return item;
end $$;
revoke all on function public.planner_catalog_product(text) from public,anon;
grant execute on function public.planner_catalog_product(text) to authenticated, service_role;

create function public.check_planner_catalog_product() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and old.status='completed' and
    (new.catalog_registration_number is distinct from old.catalog_registration_number or
     (old.catalog_registration_number is not null and new.product_name is distinct from old.product_name))
    then raise exception 'Prodotto già registrato. Usa la rettifica nel Quaderno.'; end if;
  if new.catalog_registration_number is not null then
    new.product_name:=(public.planner_catalog_product(new.catalog_registration_number)).name;
  end if;
  return new;
end $$;
create trigger check_planner_catalog_product before insert or update of catalog_registration_number,product_name
  on public.nutrition_treatments for each row execute function public.check_planner_catalog_product();

-- Resolve the authoritative fields before lot matching. Preserve the existing
-- operator, equipment, warehouse settings and stock checks in this trigger.
do $$
declare
  definition text:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
  anchor text:='  select * into prod from public.treatment_products where id=plan.product_id and garden_id=new.garden_id;';
begin
  if strpos(definition,anchor)=0 then raise exception 'unexpected_phyto_definition'; end if;
  execute replace(definition,anchor,$change$
  if plan.catalog_registration_number is not null then
    select c.registration_number,c.name,c.active_ingredient
      into prod.registration_number,prod.name,prod.active_ingredient
      from public.planner_catalog_product(plan.catalog_registration_number) c;
    if prod.name is distinct from plan.product_name then raise exception 'Catalogo aggiornato. Ricontrolla il prodotto.'; end if;
    new.product_name:=prod.name;
    new.register_warnings:=array_append(new.register_warnings,'Verifica sull’etichetta intervallo di carenza e requisiti per l’impiego. La scheda ministeriale non contiene questi dati.');
  else
$change$||anchor||E'\n  end if;');
end $$;
