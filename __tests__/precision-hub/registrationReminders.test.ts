import test from 'node:test'
import assert from 'node:assert/strict'
import { registrationReminders, remindersForCampaign, loadExecutionPlans, type ExecutionPlan } from '../../services/registrationReminders'
import { registrationDeadline, recordedDelay } from '../../services/qdcaCompliance'
import { buildEntries } from '../../services/campaignNotebookService'

const plan: ExecutionPlan = {
  id:'p', garden_id:'g', actual_application_date:'2027-01-01', status:'completed',
  product_type:'treatment', product_name:'Prova', field_row_id:'r',
}
const reminders = (now:string, plans=[plan]) => registrationReminders(plans, {}, 'g', now)

test('G7 inizia il 23° giorno, include il 30° e segnala il superamento dal 31° in Italia', () => {
  assert.deepEqual(reminders('2027-01-23T22:59:59Z'),[])
  const [first] = reminders('2027-01-23T23:00:00Z')
  assert.equal(first.status,'due_soon')
  assert.equal(first.deadline,'2027-01-31')
  assert.match(first.message,/Da registrare entro il 31\/01\/2027/)
  assert.equal(reminders('2027-01-31')[0].status,'due_soon')
  assert.equal(reminders('2027-02-01')[0].status,'late')
  assert.equal(registrationDeadline('2028-02-01'),'2028-03-02')
  assert.equal(registrationDeadline('2027-03-15'),'2027-04-14')
  assert.equal(registrationDeadline('2027-02-29'),null)
})

test('G7 esclude piani, annullati, concimi, date future o assenti e duplicati, anche su altri orti', () => {
  const cases = [{status:'planned'}, {status:'postponed'}, {status:'cancelled'}, {garden_id:'other'},
    {product_type:'fertilizer'}, {actual_application_date:null}, {actual_application_date:'2028-01-01'},
    {actual_application_date:'2027-02-30'}]
  for (const patch of cases) assert.deepEqual(reminders('2027-05-01',[{...plan,...patch}]),[])
  assert.equal(reminders('2027-05-01',[plan,plan]).length,1)
  for(const voided_at of [null,'2027-01-10']) {
    const data={treatment_register:[{planner_execution_id:'p',voided_at}]}
    assert.deepEqual(registrationReminders([plan],data,'g','2027-05-01'),[])
  }
  const [started]=reminders('2027-05-01',[{...plan,status:'in_progress'}])
  assert.equal(started.status,'verify')
  assert.doesNotMatch(started.message,/ritardo|superata|Da registrare/)
})

test('G7 conserva contesto di campagna, filare e zona anche a cavallo di Capodanno', () => {
  const data = {field_rows:[{id:'r',zone_id:'z'}],farm_parcels:[{id:'zone',zone_id:'z'},{id:'row',field_row_id:'r'}]}
  const alerts = registrationReminders([{...plan,actual_application_date:'2026-12-15'}],data,'g','2027-01-09')
  assert.equal(remindersForCampaign(alerts,2026,'row').length,1)
  assert.equal(remindersForCampaign(alerts,2027,'row').length,1)
  assert.equal(remindersForCampaign(alerts,2027,'zone').length,0)
  assert.equal(remindersForCampaign(alerts,2028,'').length,0)
  assert.equal(buildEntries(data).length,0)
  assert.equal(recordedDelay('2026-01-01',null),null)
  assert.equal(recordedDelay('2026-01-01','2026-01-03')?.status,'ok')
})

test('G7 carica tutte le pagine del solo orto richiesto e propaga gli errori', async () => {
  const offsets:number[]=[]
  const query = {
    from(table:string){assert.equal(table,'nutrition_treatments');return this},
    select(columns:string){assert.match(columns,/production_unit_ids/);return this},eq(k:string,v:string){if(k==='garden_id')assert.equal(v,'g');return this},
    in(){return this},not(){return this},order(){return this},
    range(start:number){offsets.push(start);return {data:[{...plan,id:String(start),production_unit_ids:['A','B']}],count:2,error:null}},
  }
  type Client=Parameters<typeof loadExecutionPlans>[0]
  const loaded=await loadExecutionPlans(query as unknown as Client,'g')
  assert.deepEqual(loaded.map(p=>p.production_unit_ids),[['A','B'],['A','B']])
  assert.deepEqual(offsets,[0,1])
  await assert.rejects(loadExecutionPlans({...query,range:()=>({error:'offline'})} as unknown as Client,'g'))
})

test('un piano su più unità compare una sola volta e la raccolta su ciascuna unità può anticipare il promemoria', () => {
  const data = {
    field_rows: [{id:'filaB',zone_id:'zonaB'}],
    farm_parcels: [{id:'A',field_row_id:'filaA'}, {id:'B',zone_id:'zonaB'}, {id:'vecchio',field_row_id:'r'}],
    harvest_logs: [{field_row_id:'filaB',harvest_date:'2027-01-05'}],
  }
  const both = {...plan,production_unit_ids:['B','A','A']}
  const alerts = registrationReminders([both,both],data,'g','2027-01-03')
  assert.equal(alerts.length,1)
  assert.match(alerts[0].message,/05\/01\/2027/)
  for (const id of ['', 'A', 'B']) assert.deepEqual(remindersForCampaign(alerts,2027,id).map(a=>a.id),['p'])
  assert.deepEqual(remindersForCampaign(alerts,2027,'vecchio'),[])
  assert.deepEqual(registrationReminders([both],{...data,treatment_register:[{planner_execution_id:'p'}]},'g','2027-01-03'),[])
})

test('la proiezione più vecchia si usa solo se manca la colonna delle unità, anche sulle pagine successive', async () => {
  const columns: string[]=[]
  const offsets: number[]=[]
  const db={
    from(){return this}, select(value:string){columns.push(value);return this}, eq(){return this},
    in(){return this}, not(){return this}, order(){return this},
    range(offset:number){
      offsets.push(offset)
      if(columns.at(-1)?.includes('production_unit_ids')) return {error:{code:'42703',message:'column nutrition_treatments.production_unit_ids does not exist'}}
      return {data:[{...plan,id:String(offset)}],count:2}
    },
  }
  type Client=Parameters<typeof loadExecutionPlans>[0]
  assert.equal((await loadExecutionPlans(db as unknown as Client,'g')).length,2)
  assert.deepEqual(offsets,[0,0,1])
  assert.deepEqual(columns.map(s=>s.includes('production_unit_ids')),[true,false,false])
  const fail={...db,range:()=>({error:{code:'42703',message:'column status does not exist'}})}
  await assert.rejects(loadExecutionPlans(fail as unknown as Client,'g'))
})
