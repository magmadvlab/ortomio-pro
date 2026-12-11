alter table public.notebook_settings add column show_treatment_sheets boolean not null default true;

alter table public.treatment_register add column mixing_instructions text;
create function public.capture_notebook_mixing_instructions() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.planner_execution_id is not null then
    select t.mixing_instructions into new.mixing_instructions
      from public.nutrition_treatments t
      join public.gardens g on g.id=t.garden_id and g.user_id=new.user_id
      where t.garden_id=new.garden_id and t.id::text=new.planner_execution_id and t.product_type='treatment';
  end if;
  return new;
end $$;
create trigger capture_notebook_mixing_instructions before insert on public.treatment_register
for each row execute function public.capture_notebook_mixing_instructions();
revoke all on function public.capture_notebook_mixing_instructions() from public,anon,authenticated;
