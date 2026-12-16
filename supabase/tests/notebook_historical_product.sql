begin;
do $$
declare p public.phyto_catalog; rejected boolean:=false; n int; before_count int;
begin
  select * into strict p from public.phyto_catalog where registration_number='012768';
  update public.phyto_catalog set authorization_expires=current_date-1,status='Scaduto' where registration_number=p.registration_number;
  perform public.notebook_catalog_fact(p.registration_number,current_date-2,'[Impiego storico] Etichetta di prova');
  begin
    perform public.notebook_catalog_fact(p.registration_number,current_date,'[Impiego storico] Etichetta di prova');
  exception when others then rejected:=true;
  end;
  if not rejected then raise exception 'current use allowed'; end if;
  rejected:=false;
  begin
    perform public.notebook_catalog_fact(p.registration_number,current_date-2,'');
  exception when others then rejected:=true;
  end;
  if not rejected then raise exception 'missing source allowed'; end if;

  select count(*) into before_count from public.phyto_catalog;
  -- Trigger a duplicate key during publication after DELETE, then verify rollback.
  begin
    perform public.publish_phyto_catalog(current_date,(
      select jsonb_agg(to_jsonb(c))||jsonb_build_array(to_jsonb(p)) from public.phyto_catalog c
    ));
    raise exception 'invalid publication accepted';
  exception when unique_violation then null;
  end;
  select count(*) into n from public.phyto_catalog;
  if n<>before_count or not exists(select from public.phyto_catalog where registration_number=p.registration_number and status='Scaduto') then
    raise exception 'previous release lost';
  end if;
end $$;
rollback;
