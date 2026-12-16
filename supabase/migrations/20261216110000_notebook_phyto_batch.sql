-- A plan contains one primary product plus an optional split and additional catalog lines.
-- A recorded use and a physical stock movement have separate lifecycles.
alter table public.nutrition_treatments add column if not exists phyto_batch jsonb;
alter table public.treatment_register add column if not exists phyto_job uuid;
create table if not exists public.notebook_phyto_lines (
  treatment_id uuid primary key references public.treatment_register(id) on delete cascade,
  job uuid not null references public.treatment_register(id) on delete cascade,
  user_id uuid not null, shares jsonb not null, issue text,
  status text not null check(status in ('held','posted','disabled'))
);
create index if not exists phyto_job_lines on public.notebook_phyto_lines(job);
create table if not exists public.notebook_phyto_reviews (
  treatment_id uuid references public.treatment_register(id) on delete cascade,
  revision integer not null, actual jsonb not null, reason text not null,
  user_id uuid not null, movements jsonb not null, reviewed_at timestamptz not null default now(),
  primary key (treatment_id,revision)
);
alter table public.notebook_phyto_lines enable row level security;
alter table public.notebook_phyto_reviews enable row level security;
revoke all on public.notebook_phyto_lines,public.notebook_phyto_reviews from public,anon,authenticated;
grant select on public.notebook_phyto_lines,public.notebook_phyto_reviews to authenticated;
drop policy if exists own_phyto_lines on public.notebook_phyto_lines;
create policy own_phyto_lines on public.notebook_phyto_lines for select to authenticated using (user_id=auth.uid());
drop policy if exists own_phyto_reviews on public.notebook_phyto_reviews;
create policy own_phyto_reviews on public.notebook_phyto_reviews for select to authenticated using (user_id=auth.uid());

-- Reuse the production register trigger for authoritative product and operator snapshots.
-- Never run the legacy per-line debit on a group.
do $$
declare body text:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
  anchor text:='  -- Un lotto esplicito';
begin
  if strpos(body,'plan.phyto_batch')>0 then return;end if;
  if strpos(body,anchor)=0 or strpos(body,'new.inventory_used:=null;')=0 then raise exception 'unexpected_phyto_definition'; end if;
  body:=replace(body,'new.inventory_used:=null;', $guard$
    new.inventory_used:=null;
    if pg_trigger_depth()=1 then new.phyto_job:=null; end if;$guard$);
  execute replace(body,anchor,$batch$
  if plan.phyto_batch is not null then
    new.inventory_id:=null;
    new.phyto_job:=new.id;
    select string_agg(i.lot_code,', ') into new.product_lot_code from jsonb_array_elements(plan.phyto_batch->'shares') x
      join public.phyto_inventory i on i.id=nullif(x->>'lot','')::uuid and i.garden_id=new.garden_id and i.user_id=new.user_id;
    new.register_warnings:=array_append(new.register_warnings,'Intervento con più prodotti o lotti. Consulta Verifica giacenza per lo stato degli scarichi.');
    return new;
  end if;
$batch$||anchor);
end $$;

-- Child rows inherit the operator and equipment warnings from the lead line.
do $$
declare body text:=pg_get_functiondef('public.notebook_prepare_execution()'::regprocedure);
begin
  if strpos(body,'pg_trigger_depth()>1 and new.phyto_job')=0 then
    execute replace(body,'new.register_warnings:=''{}'';', $guard$
      if pg_trigger_depth()>1 and new.phyto_job is not null and new.planner_execution_id is null then
        new.register_warnings:=array_append(new.register_warnings,'Verifica sull’etichetta intervallo di carenza e requisiti per il prodotto aggiuntivo.');
      else new.register_warnings:='{}'; end if;
    $guard$);
  end if;
end $$;

-- Removing a planned debit never confirms the remaining debits automatically.
-- Keep canceled allocations and their reason available for audit.
create or replace function public.hold_remaining_phyto_lines() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.phyto_job is not null and old.voided_at is null and new.voided_at is not null then
    update public.notebook_phyto_lines a set issue=case when t.voided_at is null
      then 'Una riga è annullata. Con Riprova confermi solo le righe valide dell’intervento.'
      else 'Riga annullata esclusa dagli scarichi. Riprova riguarda solo le righe valide dell’intervento.' end
      from public.treatment_register t where a.treatment_id=t.id and a.job=new.phyto_job and a.status='held';
  end if;
  return new;
end $$;
revoke all on function public.hold_remaining_phyto_lines() from public,anon,authenticated;
drop trigger if exists hold_remaining_phyto_lines on public.treatment_register;
create trigger hold_remaining_phyto_lines after update on public.treatment_register for each row execute function public.hold_remaining_phyto_lines();

-- Every share is expressed in the selected lot's unit. Compute the physical
-- requirement in grams or millilitres before comparing the sum of all shares.
create or replace function public.post_notebook_phyto_job(p_job uuid) returns text
language plpgsql security definer set search_path='' as $$
declare
  g uuid; r public.treatment_register; s jsonb; l public.phyto_inventory;
  needed numeric; allocated numeric; amount numeric; problem text; updated jsonb; mid uuid;
begin
  select garden_id into strict g from public.treatment_register
    where id=p_job and phyto_job=p_job and user_id=auth.uid() for update;
  perform from public.gardens where id=g and user_id=auth.uid() and archived_at is null for share;
  if not found then raise exception 'garden_unavailable';end if;
  perform from public.treatment_register t join public.notebook_phyto_lines a on a.treatment_id=t.id
    where a.job=p_job order by t.id for update of t;
  if not exists(select from public.notebook_phyto_lines a join public.treatment_register t on t.id=a.treatment_id
    where a.job=p_job and a.status='held' and t.voided_at is null) then
    return (select coalesce(max(a.status),'cancelled') from public.notebook_phyto_lines a
      join public.treatment_register t on t.id=a.treatment_id where a.job=p_job and t.voided_at is null);
  end if;
  if exists(select from public.notebook_settings where garden_id=g and not stock_management_enabled) then raise exception 'stock_disabled';end if;
  perform from public.phyto_inventory i where i.user_id=auth.uid() and i.garden_id=g and i.id in (
    select (x->>'lot')::uuid from public.notebook_phyto_lines a cross join lateral jsonb_array_elements(a.shares) x where a.job=p_job
  ) order by i.id for update;
  for r in select t.* from public.treatment_register t join public.notebook_phyto_lines a on a.treatment_id=t.id
    where a.job=p_job and t.voided_at is null and a.status='held' order by t.id for update of t loop
    if r.user_id is distinct from auth.uid() or r.garden_id is distinct from g or r.voided_at is not null then
      raise exception 'job_changed'; end if;
    needed:=r.dosage*case r.dosage_unit
      when 'g' then 1 when 'ml' then 1 when 'kg' then 1000 when 'L' then 1000
      when 'kg_per_ha' then r.area_treated/10 when 'l_per_ha' then r.area_treated/10
      when 'g_per_sqm' then r.area_treated
      when 'g_per_liter' then r.mixture_liters when 'ml_per_liter' then r.mixture_liters end;
    allocated:=0;
    for s in select jsonb_array_elements(shares) from public.notebook_phyto_lines where treatment_id=r.id loop
      select * into l from public.phyto_inventory where id=(s->>'lot')::uuid and user_id=auth.uid() and garden_id=g;
      amount:=(s->>'quantity')::numeric;
      if not found or l.lot_code is distinct from s->>'code' or l.quantity_unit is distinct from s->>'unit'
        or coalesce(l.quantity_unit,'') not in ('kg','g','L','ml') or l.purchase_date>r.treatment_date
        or coalesce(l.registration_number,'') !~ '^[0-9]{1,6}$' or coalesce(r.registration_number,'') !~ '^[0-9]{1,6}$'
        or lpad(l.registration_number,6,'0')<>lpad(r.registration_number,6,'0')
        or (r.dosage_unit in ('g','kg','kg_per_ha','g_per_sqm','g_per_liter'))<>(l.quantity_unit in ('g','kg'))
        or jsonb_typeof(s->'quantity') is distinct from 'number' or amount<=0 then
        problem:='Verifica lotto, prodotto, data e unità di '||r.product_name;exit;
      end if;
      allocated:=allocated+amount*case when l.quantity_unit in ('kg','L') then 1000 else 1 end;
    end loop;
    exit when problem is not null;
    if needed is distinct from allocated or allocated<=0 then
      problem:='Verifica dose, volume e somma delle quote di '||r.product_name;exit;
    end if;
  end loop;
  if problem is null then
    select 'Scorta insufficiente per '||coalesce(i.lot_code,i.product_name)||'. Mancano '||(d.qty-i.quantity)::text||' '||i.quantity_unit
      into problem from public.phyto_inventory i join (
        select (x->>'lot')::uuid id,sum((x->>'quantity')::numeric) qty
        from public.notebook_phyto_lines a cross join lateral jsonb_array_elements(a.shares) x where a.job=p_job and a.status='held' and exists(select from public.treatment_register t where t.id=a.treatment_id and t.voided_at is null) group by 1
      ) d on i.id=d.id where i.quantity<d.qty limit 1;
  end if;
  if problem is not null then
    update public.notebook_phyto_lines a set issue=problem ||
      case when exists(select from public.treatment_register t where t.phyto_job=p_job and t.voided_at is not null)
        then '. Riprova conferma solo le righe valide.' else '' end
      where a.job=p_job and a.status='held' and exists(select from public.treatment_register t where t.id=a.treatment_id and t.voided_at is null);
    return problem;
  end if;
  for r in select t.* from public.treatment_register t join public.notebook_phyto_lines a on a.treatment_id=t.id where a.job=p_job and a.status='held' and t.voided_at is null loop
    updated:='[]';
    for s in select jsonb_array_elements(shares) from public.notebook_phyto_lines where treatment_id=r.id loop
      amount:=(s->>'quantity')::numeric;
      update public.phyto_inventory set quantity=quantity-amount,updated_at=now()
        where id=(s->>'lot')::uuid and quantity>=amount and garden_id=g and user_id=auth.uid() returning * into strict l;
      insert into public.notebook_stock_movements(garden_id,user_id,inventory_id,product_name,lot_code,unit,quantity,operation_date,reason,notes)
        values(g,auth.uid(),l.id,l.product_name,l.lot_code,l.quantity_unit,amount,r.treatment_date,'altro','Intervento '||p_job||' · prodotto '||r.id)
        returning id into mid;
      updated:=updated||jsonb_build_object('lot',l.id,'unit',l.quantity_unit,'quantity',amount,'code',l.lot_code,'movement',mid);
    end loop;
    update public.notebook_phyto_lines set status='posted',issue=null,shares=updated where treatment_id=r.id;
  end loop;
  return 'posted';
end $$;

create or replace function public.create_notebook_phyto_job() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  batch jsonb; line jsonb; r public.treatment_register; item public.phyto_catalog;
  shares jsonb; disabled boolean;
begin
  if new.phyto_job is null or new.phyto_job<>new.id then return new; end if;
  if new.user_id is distinct from auth.uid() or auth.uid() is null then raise exception 'invalid_owner';end if;
  perform from public.gardens where id=new.garden_id and user_id=auth.uid() and archived_at is null for share;
  if not found then raise exception 'garden_unavailable';end if;
  select phyto_batch into strict batch from public.nutrition_treatments
    where id::text=new.planner_execution_id and garden_id=new.garden_id;
  if jsonb_typeof(batch->'products') is distinct from 'array' or jsonb_array_length(batch->'products')>30 then
    raise exception 'invalid_batch'; end if;
  disabled:=exists(select from public.notebook_settings where garden_id=new.garden_id and not stock_management_enabled);
  for line in select * from jsonb_array_elements(jsonb_build_array(jsonb_build_object('shares',batch->'shares'))||(batch->'products')) loop
    r:=new;
    if line ? 'registration' then
      item:=public.planner_catalog_product(line->>'registration');
      r.id:=gen_random_uuid();r.planner_execution_id:=null;
      r.registration_number:=item.registration_number;r.product_name:=item.name;r.active_ingredient:=item.active_ingredient;
      r.pre_harvest_interval_days:=null;r.dosage:=(line->>'dose')::numeric;r.dosage_unit:=line->>'unit';
      r.target_pest:=nullif(btrim(line->>'pest'),'');r.reason:=line->>'reason';
      if r.target_pest is null or r.reason is null or r.dosage_unit is null or jsonb_typeof(line->'dose') is distinct from 'number'
        or r.dosage<=0 then raise exception 'invalid_product_line'; end if;
    end if;
    if jsonb_typeof(line->'shares') is distinct from 'array' or jsonb_array_length(line->'shares')>50 then raise exception 'invalid_shares';end if;
    select coalesce(jsonb_agg(jsonb_build_object('lot',i.id,'code',i.lot_code,'unit',i.quantity_unit,'quantity',x->'quantity') order by ord),'[]'::jsonb)
      into shares from jsonb_array_elements(line->'shares') with ordinality u(x,ord)
      left join public.phyto_inventory i on i.id=nullif(x->>'lot','')::uuid and i.user_id=auth.uid() and i.garden_id=new.garden_id;
    if r.id<>new.id then
      select string_agg(x->>'code',', ') into r.product_lot_code from jsonb_array_elements(shares) x;
      insert into public.treatment_register select (r).*;
    end if;
    insert into public.notebook_phyto_lines(treatment_id,job,user_id,shares,status)
      values(r.id,new.id,auth.uid(),shares,case when disabled then 'disabled' else 'held' end);
  end loop;
  if not disabled then perform public.post_notebook_phyto_job(new.id);end if;
  return new;
end $$;
drop trigger if exists zz_create_phyto_job on public.treatment_register;
create trigger zz_create_phyto_job after insert on public.treatment_register for each row execute function public.create_notebook_phyto_job();
revoke all on function public.create_notebook_phyto_job() from public,anon,authenticated;

-- Reviews are separate from the immutable, possibly voided register line.
-- Values are actual net consumptions in original share order, never deltas.
create or replace function public.review_notebook_phyto_use(p_id uuid,p_revision integer,p_actual jsonb,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r public.treatment_register; a public.notebook_phyto_reviews; l public.phyto_inventory;
  shares jsonb; s jsonb; n integer:=0; movement uuid; delta numeric; movements jsonb:='[]';
begin
  select * into strict r from public.treatment_register where id=p_id and user_id=auth.uid() for update;
  if r.revision_no is distinct from p_revision or p_revision<1 or nullif(btrim(p_reason),'') is null or length(p_reason)>500
    then raise exception 'revision_conflict';end if;
  select * into a from public.notebook_phyto_reviews where treatment_id=p_id order by revision desc limit 1;
  if a.revision=p_revision then
    if a.actual=p_actual and a.reason=btrim(p_reason) then return a.movements;end if;
    raise exception 'review_conflict';
  end if;
  perform from public.gardens where id=r.garden_id and user_id=auth.uid() and archived_at is null for share;
  if not found then raise exception 'garden_unavailable';end if;
  if r.phyto_job is null and r.inventory_used>0 then
    shares:=jsonb_build_array(jsonb_build_object('lot',r.inventory_id,'unit',r.inventory_unit,'code',r.product_lot_code,'quantity',r.inventory_used));
  else
    select b.shares into strict shares from public.notebook_phyto_lines b where treatment_id=p_id and status='posted';
  end if;
  if jsonb_typeof(p_actual) is distinct from 'array' or jsonb_array_length(p_actual)<>jsonb_array_length(shares)
    then raise exception 'invalid_actual';end if;
  perform from public.phyto_inventory where user_id=auth.uid() and garden_id=r.garden_id
    and id in (select (x->>'lot')::uuid from jsonb_array_elements(shares) x) order by id for update;
  for s in select * from jsonb_array_elements(shares) loop
    select * into strict l from public.phyto_inventory where id=(s->>'lot')::uuid and user_id=auth.uid() and garden_id=r.garden_id;
    if l.quantity_unit is distinct from s->>'unit' or l.lot_code is distinct from s->>'code'
      or jsonb_typeof(p_actual->n) is distinct from 'number' or (p_actual->>n)::numeric<0 then raise exception 'invalid_actual'; end if;
    delta:=coalesce((a.actual->>n)::numeric,(s->>'quantity')::numeric)-(p_actual->>n)::numeric;
    movement:=null;
    if delta<>0 then
      update public.phyto_inventory set quantity=quantity+delta, updated_at=now() where id=l.id and quantity+delta>=0;
      if not found then raise exception 'insufficient_stock';end if;
      insert into public.notebook_stock_movements(garden_id,user_id,inventory_id,product_name,lot_code,unit,quantity,operation_date,reason,notes)
        values(r.garden_id,auth.uid(),l.id,l.product_name,l.lot_code,l.quantity_unit,abs(delta),(now() at time zone 'Europe/Rome')::date,
          case when delta>0 then 'carico' else 'altro' end,'Rettifica '||p_id||' · '||btrim(p_reason)) returning id into movement;
    end if;
    movements:=movements||jsonb_build_object('lot',l.id,'unit',l.quantity_unit,'delta',delta,'movement',movement,'original',coalesce(s->>'movement',p_id::text));
    n:=n+1;
  end loop;
  insert into public.notebook_phyto_reviews(treatment_id,revision,actual,reason,user_id,movements)
    values(p_id,p_revision,p_actual,btrim(p_reason),auth.uid(),movements);
  return movements;
end $$;
revoke all on function public.post_notebook_phyto_job(uuid),public.review_notebook_phyto_use(uuid,integer,jsonb,text) from public,anon;
grant execute on function public.post_notebook_phyto_job(uuid),public.review_notebook_phyto_use(uuid,integer,jsonb,text) to authenticated;
notify pgrst,'reload schema';

-- Correct allocations on a suspended line. No movement until explicit group confirmation.
alter table public.notebook_phyto_lines add column if not exists corrections jsonb not null default '[]';
create or replace function public.correct_notebook_phyto_shares(p_id uuid,p_revision integer,p_previous jsonb,p_shares jsonb,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare
  r public.treatment_register; a public.notebook_phyto_lines; revised jsonb;
begin
  select * into strict a from public.notebook_phyto_lines where treatment_id=p_id and user_id=auth.uid();
  perform from public.treatment_register where id=a.job and user_id=auth.uid() for update;
  select * into strict r from public.treatment_register where id=p_id and user_id=auth.uid() for update;
  select * into strict a from public.notebook_phyto_lines where treatment_id=p_id and user_id=auth.uid() for update;
  perform from public.gardens where id=r.garden_id and user_id=auth.uid() and archived_at is null for share;
  if not found or a.status<>'held' or r.voided_at is not null or r.revision_no is distinct from p_revision
    or a.shares is distinct from p_previous or nullif(btrim(p_reason),'') is null or length(p_reason)>500
    or jsonb_typeof(p_shares) is distinct from 'array' or jsonb_array_length(p_shares) not between 1 and 50
    then raise exception 'allocation_conflict';end if;
  select jsonb_agg(jsonb_build_object('lot',i.id,'code',i.lot_code,'unit',i.quantity_unit,'quantity',x->'quantity') order by ord)
    into revised from jsonb_array_elements(p_shares) with ordinality u(x,ord)
    join public.phyto_inventory i on i.id=(x->>'lot')::uuid and i.user_id=auth.uid() and i.garden_id=r.garden_id
    where jsonb_typeof(x->'quantity')='number' and (x->>'quantity')::numeric>0
      and i.registration_number ~ '^[0-9]{1,6}$' and r.registration_number ~ '^[0-9]{1,6}$'
      and lpad(i.registration_number,6,'0')=lpad(r.registration_number,6,'0');
  if jsonb_array_length(revised) is distinct from jsonb_array_length(p_shares) then raise exception 'invalid_allocations'; end if;
  update public.notebook_phyto_lines set shares=revised,issue='Quote corrette. Riprova lo scarico.',
    corrections=corrections||jsonb_build_object('before',a.shares,'after',revised,'at',now(),'by',auth.uid(),'reason',btrim(p_reason))
    where treatment_id=p_id;
  perform set_config('ortomio.revision_reason',btrim(p_reason),true);
  update public.treatment_register set product_lot_code=(select string_agg(x->>'code',', ') from jsonb_array_elements(revised) x)
    where id=p_id;
  perform set_config('ortomio.revision_reason','',true);
end $$;
revoke all on function public.correct_notebook_phyto_shares(uuid,integer,jsonb,jsonb,text) from public,anon;
grant execute on function public.correct_notebook_phyto_shares(uuid,integer,jsonb,jsonb,text) to authenticated;

create or replace function public.pending_notebook_phyto(p_garden uuid)
returns table(id uuid,day date,product text,issue text)
language sql stable security invoker set search_path='' as $$
 select t.id,t.treatment_date,t.product_name,
   case when a.status='held' then coalesce(a.issue,'Scarico sospeso') else 'Verifica consumo dopo la rettifica o l’annullamento' end
 from public.treatment_register t left join public.notebook_phyto_lines a on a.treatment_id=t.id
 where t.user_id=auth.uid() and t.garden_id=p_garden and (
   (a.status='held' and t.voided_at is null)
   or ((a.status='posted' or t.inventory_used>0) and t.revision_no>0 and not exists(
      select from public.notebook_phyto_reviews v where v.treatment_id=t.id and v.revision=t.revision_no))
 ) order by t.treatment_date desc,t.id
$$;
revoke all on function public.pending_notebook_phyto(uuid) from public,anon;
grant execute on function public.pending_notebook_phyto(uuid) to authenticated;
notify pgrst,'reload schema';
