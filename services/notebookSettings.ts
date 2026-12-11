import type { SupabaseClient } from '@supabase/supabase-js'

export const notebookSettingsDefaults = { print_areas: true, print_water: true, sqnpi_sra01_heading: false }
export type NotebookSettings = typeof notebookSettingsDefaults

export async function readNotebookSettings(db: SupabaseClient, garden: string, allowMissingTable = false): Promise<NotebookSettings> {
  const {data,error} = await db.from('notebook_settings').select('*')
    .eq('garden_id',garden).maybeSingle()
  if (error && !(allowMissingTable && ['42P01','PGRST205'].includes(error.code))) throw error
  return {print_water:data?.print_water??true,print_areas:data?.print_areas??true,sqnpi_sra01_heading:data?.sqnpi_sra01_heading??false}
}
