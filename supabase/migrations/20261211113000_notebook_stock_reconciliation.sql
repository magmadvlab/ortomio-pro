create table public.notebook_stock_activation (
  garden_id uuid not null references public.gardens on delete cascade, kind text not null,
  confirmed_by uuid not null references auth.users, confirmed_at timestamptz not null default now(), primary key(garden_id,kind)
);
alter table public.notebook_stock_activation enable row level security;
revoke all on public.notebook_stock_activation from public,anon,authenticated;
grant select on public.notebook_stock_activation to authenticated;
create policy activation_read on public.notebook_stock_activation for select to authenticated using(public.notebook_access(garden_id,'read'));

create function public.activate_notebook_stock(p_garden uuid,p_kind text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.notebook_legacy_snapshots; rows jsonb;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for update;
  if not found or p_kind not in ('materiali','sementi','piantine','fertilizzanti') then raise exception 'garden_unavailable'; end if;
  for s in select * from public.notebook_legacy_snapshots where garden_id=p_garden and kind=p_kind loop
    rows:=s.original::jsonb->(case when p_kind='materiali' then 'lots' else 'movements' end);
    if jsonb_typeof(rows) is distinct from 'array' or (select count(*) from public.notebook_legacy_items i
      where i.snapshot_id=s.id and i.outcome='verified' and i.position>=0)<>jsonb_array_length(rows) then raise exception 'stock_reconciliation_required'; end if;
  end loop;
  insert into public.notebook_stock_activation(garden_id,kind,confirmed_by) values(p_garden,p_kind,auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.activate_notebook_stock(uuid,text) from public,anon;
grant execute on function public.activate_notebook_stock(uuid,text) to authenticated;

create function public.require_notebook_stock(g uuid,k text) returns void
language plpgsql set search_path='' as $$
begin
  if not exists(select from public.notebook_stock_activation where garden_id=g and kind=k) then raise exception 'stock_reconciliation_required'; end if;
end $$;
revoke all on function public.require_notebook_stock(uuid,text) from public,anon,authenticated;

alter function public.post_notebook_material(uuid,jsonb,jsonb) rename to post_notebook_material_reconciled;
revoke all on function public.post_notebook_material_reconciled(uuid,jsonb,jsonb) from public,anon,authenticated;
create function public.post_notebook_material(p_garden uuid,p_receipt jsonb,p_exits jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_notebook_stock(p_garden,'materiali');
  perform public.post_notebook_material_reconciled(p_garden,p_receipt,p_exits);
end $$;
revoke all on function public.post_notebook_material(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.post_notebook_material(uuid,jsonb,jsonb) to authenticated;

alter function public.post_notebook_seeds(uuid,jsonb) rename to post_notebook_seeds_reconciled;
revoke all on function public.post_notebook_seeds_reconciled(uuid,jsonb) from public,anon,authenticated;
create function public.post_notebook_seeds(p_garden uuid,p_moves jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_notebook_stock(p_garden,'sementi');
  perform public.post_notebook_seeds_reconciled(p_garden,p_moves);
end $$;
revoke all on function public.post_notebook_seeds(uuid,jsonb) from public,anon;
grant execute on function public.post_notebook_seeds(uuid,jsonb) to authenticated;

alter function public.post_notebook_seedlings(uuid,jsonb) rename to post_notebook_seedlings_reconciled;
revoke all on function public.post_notebook_seedlings_reconciled(uuid,jsonb) from public,anon,authenticated;
create function public.post_notebook_seedlings(p_garden uuid,p_moves jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_notebook_stock(p_garden,'piantine');
  perform public.post_notebook_seedlings_reconciled(p_garden,p_moves);
end $$;
revoke all on function public.post_notebook_seedlings(uuid,jsonb) from public,anon;
grant execute on function public.post_notebook_seedlings(uuid,jsonb) to authenticated;

alter function public.post_notebook_fertilizers(uuid,jsonb) rename to post_notebook_fertilizers_reconciled;
revoke all on function public.post_notebook_fertilizers_reconciled(uuid,jsonb) from public,anon,authenticated;
create function public.post_notebook_fertilizers(p_garden uuid,p_moves jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_notebook_stock(p_garden,'fertilizzanti');
  perform public.post_notebook_fertilizers_reconciled(p_garden,p_moves);
end $$;
revoke all on function public.post_notebook_fertilizers(uuid,jsonb) from public,anon;
grant execute on function public.post_notebook_fertilizers(uuid,jsonb) to authenticated;

-- Retain the application's transactional treatment and its linked stock consumption.
alter function public.register_notebook_fertilization(jsonb,jsonb) rename to register_notebook_fertilization_reconciled;
revoke all on function public.register_notebook_fertilization_reconciled(jsonb,jsonb) from public,anon,authenticated;
do $$
declare definition text:=pg_get_functiondef('public.register_notebook_fertilization_reconciled(jsonb,jsonb)'::regprocedure);
begin
  if strpos(definition,'perform public.post_notebook_fertilizers(garden,moves);')=0 then raise exception 'unexpected_fertilization_definition'; end if;
  execute replace(definition,'perform public.post_notebook_fertilizers(garden,moves);','perform public.post_notebook_fertilizers_reconciled(garden,moves);');
end $$;
create function public.register_notebook_fertilization(p_input jsonb,p_labels jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_notebook_stock((p_input->>'gardenId')::uuid,'fertilizzanti');
  return public.register_notebook_fertilization_reconciled(p_input,p_labels);
end $$;
revoke all on function public.register_notebook_fertilization(jsonb,jsonb) from public,anon;
grant execute on function public.register_notebook_fertilization(jsonb,jsonb) to authenticated;

create function public.restore_notebook_stock(g uuid,k text,item jsonb,archive jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare actual jsonb; mapped uuid:=(item->>'id')::uuid; app jsonb; labels jsonb; part text; group_labels jsonb; linked uuid;
begin
  case k
  when 'materiali' then
    if exists(select from public.notebook_material_lots l where l.garden_id=g and l.id<>mapped
      and l.category=item->>'category' and lower(btrim(l.product))=lower(btrim(item->>'product')) and lower(btrim(l.code))=lower(btrim(item->>'code')))
      then raise exception 'identity_conflict'; end if;
    perform public.post_notebook_material_reconciled(g,item-'exits',item->'exits');
    select record into actual from public.notebook_material_balances where id=mapped and garden_id=g;
    if actual-'exits' is distinct from item-'exits' or not ((actual->'exits') @> (item->'exits')) then raise exception 'content_conflict'; end if;
    return;
  when 'sementi','piantine' then
    if k='sementi' then select payload into actual from public.notebook_seed_movements where id=mapped and garden_id=g;
    else select payload into actual from public.notebook_seedling_movements where id=mapped and garden_id=g; end if;
    if actual is null then
      -- A link to an existing consumption with no matching ledger row requires reconciliation.
      if k='sementi' and item ? 'sowing' and not (item#>>'{sowing,accounted}')::boolean then
        if item#>>'{sowing,table}'='garden_tasks' then select seed_packet_id into linked from public.garden_tasks where garden_id=g and id=(item#>>'{sowing,id}')::uuid;
        else select seed_packet_id into linked from public.planting_batches where garden_id=g and id=(item#>>'{sowing,id}')::uuid; end if;
      elsif k='piantine' and item ? 'transplant' and not (item#>>'{transplant,accounted}')::boolean then
        if item#>>'{transplant,table}'='garden_tasks' then select seedling_batch_id into linked from public.garden_tasks where garden_id=g and id=(item#>>'{transplant,id}')::uuid;
        else select seedling_batch_id into linked from public.planting_batches where garden_id=g and id=(item#>>'{transplant,id}')::uuid; end if;
      end if;
      if linked is not null then raise exception 'content_conflict'; end if;
      if k='sementi' then
        perform public.post_notebook_seeds_reconciled(g,jsonb_build_array(item));
        select payload into actual from public.notebook_seed_movements where id=mapped and garden_id=g;
      else
        perform public.post_notebook_seedlings_reconciled(g,jsonb_build_array(item));
        select payload into actual from public.notebook_seedling_movements where id=mapped and garden_id=g;
      end if;
    end if;
  when 'fertilizzanti' then
    select a into app from jsonb_array_elements(coalesce(archive->'applications','[]')) a
    where exists(select from jsonb_array_elements(a#>'{input,products}') p where p->>'movementId'=item->>'id');
    if app is not null then
      if (app#>>'{input,gardenId}')::uuid is distinct from g then raise exception 'invalid_garden'; end if;
      labels:='{}';
      foreach part in array array['operators','equipment','productionUnits'] loop
        select coalesce(jsonb_object_agg(v->>'id',v->'name'),'{}') into group_labels from jsonb_array_elements(app->'labels'->part) v;
        labels:=labels||jsonb_build_object(part,group_labels);
      end loop;
      if exists(select from jsonb_array_elements(app#>'{input,products}') p where not exists(
        select from jsonb_array_elements(archive->'movements') m where m->>'id'=p->>'movementId' and m->>'reference'=app#>>'{input,operationId}'
        and m->>'inventoryId'=p->>'inventoryId' and m->'quantity'=p->'quantity' and m->>'unit'=p->>'unit'
        and m->>'date'=app#>>'{input,date}' and m->>'reason'='Impiego')) then raise exception 'content_conflict'; end if;
      select jsonb_object_agg(p->>'inventoryId',m->'product') into group_labels from jsonb_array_elements(app#>'{input,products}') p
        join jsonb_array_elements(archive->'movements') m on m->>'id'=p->>'movementId';
      perform public.register_notebook_fertilization_reconciled(app->'input',labels||jsonb_build_object('products',group_labels));
    else
      perform public.post_notebook_fertilizers_reconciled(g,jsonb_build_array(item));
    end if;
    select payload into actual from public.notebook_fertilizer_movements where id=mapped and garden_id=g;
  else raise exception 'unsupported_source';
  end case;
  if actual is distinct from item then raise exception 'content_conflict'; end if;
end $$;
revoke all on function public.restore_notebook_stock(uuid,text,jsonb,jsonb) from public,anon,authenticated;

do $$
declare definition text:=pg_get_functiondef('public.reconcile_notebook_item(uuid,integer,boolean)'::regprocedure);
begin
  if strpos(definition,'perform public.restore_notebook_item(s.garden_id,s.kind,s.campaign,item,mapped);')=0 then raise exception 'unexpected_reconciliation_definition'; end if;
  execute replace(definition,'perform public.restore_notebook_item(s.garden_id,s.kind,s.campaign,item,mapped);',
    'if s.kind in (''materiali'',''sementi'',''piantine'',''fertilizzanti'') then
       perform public.restore_notebook_stock(s.garden_id,s.kind,item,archive);
     else perform public.restore_notebook_item(s.garden_id,s.kind,s.campaign,item,mapped); end if;');
end $$;
