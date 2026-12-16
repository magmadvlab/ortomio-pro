// A missing interval must never be treated as an explicit zero.
export function preHarvestDays(raw:unknown) {
  if(typeof raw!=='number' && !(typeof raw==='string' && /^\d+$/.test(raw.trim())))return null
  const days=Number(raw)
  return Number.isInteger(days)&&days>=0&&days<=3650?days:null
}
