export function bbchCode(value:unknown):string {
  return typeof value==='number' && Number.isInteger(value) && value>=0 && value<=99
    ? String(value).padStart(2,'0') : ''
}

export function readBbch(form:FormData) {
  const raw=form.get('bbchStage')
  if(raw===null || raw==='')return {}
  if(typeof raw!=='string' || !/^\d{1,2}$/.test(raw))throw Error('Indica un codice BBCH da 00 a 99.')
  return {bbchStage:Number(raw)}
}
