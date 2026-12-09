-- Predisposizione per la modalità Supabase. L'app usa il browser fino all'attivazione esplicita.
create table public.notebook_material_lots (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  category text not null check (category in ('corroboranti','sostanze-di-base','trappole','ausiliari')),
  product text not null check (length(btrim(product)) between 1 and 200),
  code text not null check (length(btrim(code)) between 1 and 200),
  unit text not null check (
    category in ('corroboranti','sostanze-di-base','ausiliari') and unit in ('g','kg','ml','L')
    or category in ('trappole','ausiliari') and unit in ('pz','confezioni')),
  amount bigint not null check (amount between 1 and 9007199254740991),
  date date not null,
  sector text not null check(length(sector)<=200),
  supplier text not null check(length(supplier)<=200),
  document text not null check(length(document)<=200),
  expiry date,
  check(unit not in ('pz','confezioni') or amount%1000=0)
);
comment on column public.notebook_material_lots.amount is 'Quantità di carico in millesimi della propria unità.';
create index notebook_material_lots_garden on public.notebook_material_lots(garden_id,id);
create table public.notebook_material_exits (
  id uuid primary key,
  lot_id uuid not null references public.notebook_material_lots(id) on delete cascade,
  date date not null,
  amount bigint not null check (amount between 1 and 9007199254740991),
  reason text not null check(reason in ('Impiego','Reso','Smaltimento')),
  notes text not null check(length(notes)<=200)
);
create index notebook_material_exits_lot on public.notebook_material_exits(lot_id,date,id);
alter table public.notebook_material_lots enable row level security;
alter table public.notebook_material_exits enable row level security;
create policy read_material_lots on public.notebook_material_lots for select to authenticated
  using(exists(select from public.gardens g where g.id=garden_id and g.user_id=auth.uid()));
create policy read_material_exits on public.notebook_material_exits for select to authenticated
  using(exists(select from public.notebook_material_lots l where l.id=lot_id));

-- L'aggregazione avviene prima della paginazione dei lotti.
create view public.notebook_material_balances with (security_invoker=true) as
select l.id,l.garden_id,(to_jsonb(l)-'garden_id') || jsonb_build_object(
  'expiry',coalesce(to_char(l.expiry,'YYYY-MM-DD'),''),
  'exits',coalesce((select jsonb_agg(to_jsonb(e)-'lot_id' order by e.date,e.id)
    from public.notebook_material_exits e where e.lot_id=l.id),'[]'::jsonb)) as record
from public.notebook_material_lots l;

revoke all on public.notebook_material_lots, public.notebook_material_exits, public.notebook_material_balances from public,anon,authenticated;
grant select on public.notebook_material_lots, public.notebook_material_exits, public.notebook_material_balances to authenticated;

-- Lo stesso comando serve il carico, lo scarico e l'importazione di un lotto con storico.
-- Il blocco sul lotto serializza gli scarichi. Un ID riutilizzato con dati diversi rifiuta l'intero lotto.
create function public.post_notebook_material(p_garden uuid,p_receipt jsonb,p_exits jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  incoming public.notebook_material_lots%rowtype;
  stored public.notebook_material_lots%rowtype;
  withdrawal public.notebook_material_exits%rowtype;
  previous public.notebook_material_exits%rowtype;
  entry jsonb;
  balance bigint;
  today date := (now() at time zone 'Europe/Rome')::date;
begin
  perform 1 from public.gardens where id=p_garden and user_id=auth.uid() and archived_at is null for share;
  if not found then raise exception 'garden_unavailable'; end if;
  if jsonb_typeof(p_receipt) is distinct from 'object' or jsonb_typeof(p_exits) is distinct from 'array' then
    raise exception 'invalid_material';
  end if;
  incoming:=jsonb_populate_record(null::public.notebook_material_lots,p_receipt || jsonb_build_object(
    'garden_id',p_garden,'expiry',nullif(p_receipt->>'expiry','')));
  if incoming.date>today then raise exception 'invalid_date'; end if;
  insert into public.notebook_material_lots select incoming.* on conflict(id) do nothing;
  select * into stored from public.notebook_material_lots where id=incoming.id and garden_id=p_garden for update;
  if not found or stored is distinct from incoming then raise exception 'material_conflict'; end if;
  select stored.amount-coalesce(sum(amount),0) into balance from public.notebook_material_exits where lot_id=stored.id;
  for entry in select value from jsonb_array_elements(p_exits) loop
    withdrawal:=jsonb_populate_record(null::public.notebook_material_exits,entry || jsonb_build_object('lot_id',stored.id));
    if stored.unit in ('pz','confezioni') and withdrawal.amount%1000<>0 then raise exception 'invalid_quantity'; end if;
    if withdrawal.date<stored.date or withdrawal.date>today then raise exception 'invalid_date'; end if;
    insert into public.notebook_material_exits select withdrawal.* on conflict(id) do nothing;
    if found then
      balance:=balance-withdrawal.amount;
      if balance<0 then raise exception 'insufficient_stock'; end if;
    else
      select * into previous from public.notebook_material_exits where id=withdrawal.id and lot_id=stored.id;
      if not found or previous is distinct from withdrawal then raise exception 'material_conflict'; end if;
    end if;
  end loop;
end $$;
revoke all on function public.post_notebook_material(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.post_notebook_material(uuid,jsonb,jsonb) to authenticated;
