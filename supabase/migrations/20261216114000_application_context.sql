-- Optional context for a declared situation or application-specific timing.
-- Missing judgments on legacy rows remain unknown.
alter table public.nutrition_treatments add column if not exists application_context jsonb
  check (application_context is null or jsonb_typeof(application_context)='object');
alter table public.treatment_register add column if not exists application_context jsonb
  check (application_context is null or jsonb_typeof(application_context)='object');

alter table public.nutrition_treatments drop constraint if exists plan_context_choices;
alter table public.nutrition_treatments add constraint plan_context_choices check (
  application_context is null or (
    application_context - array['time','stage','reason','situation'] = '{}'::jsonb
    and (not (application_context ? 'time') or coalesce(application_context->>'time','') in ('required','review','na'))
    and (not (application_context ? 'stage') or coalesce(application_context->>'stage','') in ('required','review','na'))
    and (not (application_context ? 'reason') or jsonb_typeof(application_context->'reason')='string')
    and (not (application_context ? 'situation') or jsonb_typeof(application_context->'situation')='string')
    and (not (application_context ?| array['time','stage']) or nullif(btrim(application_context->>'reason'),'') is not null)
  )
);

create or replace function public.capture_application_context()
returns trigger language plpgsql security invoker set search_path='' as $$
declare ctx jsonb;
begin
  if tg_op='UPDATE' then
    new.application_context:=old.application_context;
    return new;
  end if;
  select p.application_context into ctx from public.nutrition_treatments p
    where p.id::text=new.planner_execution_id and p.garden_id=new.garden_id;
  if new.phyto_job is not null and new.phyto_job<>new.id and pg_trigger_depth()>1 then
    select t.application_context into ctx from public.treatment_register t
      where t.id=new.phyto_job and t.garden_id=new.garden_id and t.user_id=new.user_id;
  end if;
  new.application_context:=ctx;
  if ctx is null then return new; end if;
  if (ctx ? 'time' or ctx ? 'stage') and nullif(btrim(ctx->>'reason'),'') is null then
    raise exception 'Indica la fonte per ora e stadio BBCH.';
  end if;
  if new.use_type='ambiente_chiuso' and nullif(btrim(ctx->>'situation'),'') is not null and new.eppo_code is null then
    new.crop_name:=btrim(ctx->>'situation');
  end if;
  if ctx->>'time'='required' and new.application_time is null or ctx->>'stage'='required' and new.bbch_stage is null or
     ctx->>'time'='review' or ctx->>'stage'='review' then
    new.register_warnings:=array_append(new.register_warnings,'Verifica e completa ora o stadio BBCH secondo la fonte indicata.');
  end if;
  return new;
end $$;

drop trigger if exists zz_application_context on public.treatment_register;
create trigger zz_application_context before insert or update of application_context on public.treatment_register
  for each row execute function public.capture_application_context();
