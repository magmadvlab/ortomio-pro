import type { Garden } from '@/types'

export function GardenOptions({ gardens }: { gardens: Garden[] }) {
  const options = (archived: boolean) => gardens.filter(g => !!g.archivedAt === archived)
    .map(g => <option key={g.id} value={g.id}>{g.name}</option>)
  return <>
    {options(false)}
    {gardens.some(g => g.archivedAt) && <optgroup label="Orti archiviati">{options(true)}</optgroup>}
  </>
}
