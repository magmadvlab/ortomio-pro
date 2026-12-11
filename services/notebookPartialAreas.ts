export function partialAreaText(details:Record<string,unknown>) {
  const portion=typeof details.fraction==='string' ? details.fraction.trim() : ''
  const buffer=details.bufferAreaSqm
  return [portion && 'Porzione interessata · '+portion,
    (typeof buffer==='number' || typeof buffer==='string') && Number(buffer)>0 &&
      'Buffer zone esclusa · '+Number(buffer).toLocaleString('it-IT',{maximumSignificantDigits:15})+' m²',
  ].filter(Boolean).join(' · ')
}
