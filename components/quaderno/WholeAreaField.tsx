export function WholeAreaField({area,onChange}:{area?:number;onChange?:(value:number|undefined)=>void}) {
  if (area === undefined) return <p>Per usare la superficie intera, seleziona unità con superficie registrata.</p>
  return <label><input type="checkbox" name="wholeSelectedArea" onChange={event=>onChange?.(event.target.checked ? area : undefined)}/>
    {' '}Intervento sull’intera superficie selezionata ({area.toLocaleString('it-IT')} m²)</label>
}
