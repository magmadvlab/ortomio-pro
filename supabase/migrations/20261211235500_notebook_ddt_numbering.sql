alter table public.notebook_settings
  add column automatic_ddt_number boolean not null default true;

-- Keep the existing authorization, garden lock, idempotency receipt and lot accounting.
-- Choose a number only after the replay check, before inserting the document.
do $$
declare
  definition text := pg_get_functiondef('public.save_notebook_production_dispatch(uuid,uuid,jsonb)'::regprocedure);
  original text := $old$  select coalesce(max(ddt_number),0)+1 into next_number
    from public.notebook_production_dispatches where garden_id=p_garden and ddt_year=extract(year from dispatch_date);$old$;
begin
  if strpos(definition,original)=0 then raise exception 'unexpected_dispatch_numbering_definition'; end if;
  execute replace(definition,original,$new$  if exists(select from public.notebook_settings where garden_id=p_garden and not automatic_ddt_number) then
    if jsonb_typeof(p_input->'ddtNumber') is distinct from 'number'
      or (p_input->>'ddtNumber')::numeric not between 1 and 2147483647
      or trunc((p_input->>'ddtNumber')::numeric)<>(p_input->>'ddtNumber')::numeric
    then raise exception 'Indica un numero DDT intero positivo per la numerazione manuale'; end if;
    next_number := (p_input->>'ddtNumber')::numeric::integer;
    if exists(select from public.notebook_production_dispatches where garden_id=p_garden
      and ddt_year=extract(year from dispatch_date) and ddt_number=next_number)
    then raise exception 'Numero DDT già emesso per questo orto e anno'; end if;
  else
    if p_input ? 'ddtNumber' then raise exception 'Numerazione DDT automatica attiva. Riapri la nuova partita.'; end if;
    select coalesce(max(ddt_number),0) into next_number from public.notebook_production_dispatches
      where garden_id=p_garden and ddt_year=extract(year from dispatch_date);
    if next_number=2147483647 then raise exception 'Numerazione automatica esaurita per questo anno'; end if;
    next_number := next_number+1;
  end if;$new$);
end $$;
