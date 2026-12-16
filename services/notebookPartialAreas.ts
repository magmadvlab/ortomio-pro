export function partialAreaText(details:Record<string,unknown>) {
  const portion=typeof details.fraction==='string' ? details.fraction.trim() : ''
  const buffer=details.bufferAreaSqm
  const shares=Object.entries(details).filter(([key,value])=>/^sqm_[a-f0-9-]{36}$/.test(key) && Number(value)>0)
    .map(([key,value])=>'Campo '+key.slice(4)+' · '+Number(value).toLocaleString('it-IT',{maximumSignificantDigits:15})+' m²')
  return [...shares,portion && 'Porzione interessata · '+portion,
    (typeof buffer==='number' || typeof buffer==='string') && Number(buffer)>0 &&
      'Buffer zone esclusa · '+Number(buffer).toLocaleString('it-IT',{maximumSignificantDigits:15})+' m²',
  ].filter(Boolean).join(' · ')
}
