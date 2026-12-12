-- Isolated fixture only. Run psql -v garden=UUID
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claim.sub',user_id::text,true) as owner from public.gardens where id=:'garden' \gset
insert into public.ai_suggestions(user_id,garden_id,suggestion_type,title,description,reasoning,suggested_action,action_priority)
values (:'owner',:'garden','ROTATION_PLAN','QA','QA','QA','QA','MEDIUM') returning id as suggestion \gset
select set_config('test.suggestion',:'suggestion',true) as fixture \gset
set local role authenticated;
do $$
declare
  sid uuid:=current_setting('test.suggestion')::uuid;
  tasks jsonb:='[{"plantName":"Pisello","taskType":"Sowing","date":"2026-12-16"},{"plantName":"Pisello B","taskType":"Sowing","date":"2026-12-18"}]';
  a jsonb; b jsonb;
begin
  begin
    perform public.accept_planner_suggestion(sid,jsonb_set(tasks,'{1,taskType}','"Harvest"'));
    raise exception 'Seconda riga non respinta';
  exception when raise_exception then
    if sqlerrm <> 'task_type_mismatch' then raise; end if;
  end;
  if exists(select from public.garden_tasks where suggested_by='ai_suggestion:'||sid)
    or not exists(select from public.ai_suggestions where id=sid and status='PENDING')
    then raise exception 'Scrittura parziale'; end if;
  a:=public.accept_planner_suggestion(sid,tasks);
  b:=public.accept_planner_suggestion(sid,tasks);
  if a->'taskIds' is distinct from b->'taskIds' or b->>'alreadyAccepted' is distinct from 'true'
    or (select count(*) from public.garden_tasks where suggested_by='ai_suggestion:'||sid)<>2
    then raise exception 'Ritentativo incoerente'; end if;
end $$;
rollback;
