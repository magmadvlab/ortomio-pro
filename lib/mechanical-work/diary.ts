import type { MechanicalWorkRecord } from '@/types'
import type { DiaryEvent } from '@/types/diary'
import { formatMechanicalWorkType } from './mechanicalWorkStats'

export function mergeWorkDiary(entries: DiaryEvent[], works: MechanicalWorkRecord[], gardenId: string) {
  const events = works.filter(w => w.garden_id === gardenId).map((w): DiaryEvent => ({
    id: 'work:' + w.id, gardenId, date: w.work_date, time: '',
    category: 'care', type: 'operation', status: 'active', source: 'import',
    title: formatMechanicalWorkType(w.work_type),
    description: [w.area_m2 + ' m²', w.duration_minutes != null && w.duration_minutes + ' min',
      w.operator_name, w.work_metadata?.standardCost != null && '€' + Number(w.work_metadata.standardCost).toFixed(2),
      w.notes].filter(Boolean).join(' · '),
    verified: false, revision: 1, createdAt: w.created_at, updatedAt: w.created_at,
  }))
  return [...entries, ...events].sort((a,b) => b.date.localeCompare(a.date))
}
