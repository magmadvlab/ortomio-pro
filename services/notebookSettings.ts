import type { SupabaseClient } from '@supabase/supabase-js'

export const notebookSettingsDefaults = { print_water: true, sqnpi_sra01_heading: false }
export type NotebookSettings = typeof notebookSettingsDefaults

export async function readNotebookSettings(db: SupabaseClient, garden: string, allowMissingTable = false): Promise<NotebookSettings> {
  const {data,error} = await db.from('notebook_settings').select('print_water,sqnpi_sra01_heading')
    .eq('garden_id',garden).maybeSingle()
  if (error && !(allowMissingTable && ['42P01','PGRST205'].includes(error.code))) throw error
  return data ?? notebookSettingsDefaults
}
