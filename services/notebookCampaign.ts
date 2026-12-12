export const campaignCalendars = {
  '01-01':'Anno solare (1 gennaio – 31 dicembre)',
  '11-01':'1 novembre – 31 ottobre',
  '11-11':'11 novembre – 10 novembre',
  '05-15':'15 maggio – 14 maggio',
} as const

export type CampaignStart = keyof typeof campaignCalendars
export type CampaignPeriod = {from:string;to:string}

export function campaignYear(date:string,start:CampaignStart) {
  const civilYear=Number(date.slice(0,4))
  return start!=='01-01' && date.slice(5,10)>=start ? civilYear+1 : civilYear
}

export function campaignPeriod(year:number,start:CampaignStart='01-01'):CampaignPeriod {
  const firstYear=start==='01-01'?year:year-1
  const next=Date.parse((firstYear+1)+'-'+start+'T00:00:00Z')
  return {from:firstYear+'-'+start,to:new Date(next-86400000).toISOString().slice(0,10)}
}

export function inCampaign(date:string,period:CampaignPeriod) {
  return date>=period.from && date<=period.to
}
