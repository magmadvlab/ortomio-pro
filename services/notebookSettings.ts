import type { SupabaseClient } from '@supabase/supabase-js'

import {campaignCalendars,type CampaignStart} from './notebookCampaign'

export const notebookSettingsDefaults = { campaign_start:'01-01' as CampaignStart, show_ddt_note:false, automatic_ddt_number:true, highlight_search_filters:true, stock_management_enabled:true, stock_residue_threshold:0, graphic_area_tolerance:10, automatic_unit_codes:true, manual_area_enabled:true, bbch_enabled:true, default_slurry_dry:false, sra_control_enabled:true, eco_control_enabled:true, nitrate_control_enabled:true, use_minimum_phyto_dose:false, suggest_phyto_dose:true, show_treatment_sheets:true,print_npk:true, print_partial_areas:false, print_areas: true, print_water: true, sqnpi_sra01_heading: false }
export type NotebookSettings = typeof notebookSettingsDefaults

export async function readNotebookSettings(db: SupabaseClient, garden: string, allowMissingTable = false): Promise<NotebookSettings> {
  const {data,error} = await db.from('notebook_settings').select('*')
    .eq('garden_id',garden).maybeSingle()
  if (error && !(allowMissingTable && ['42P01','PGRST205'].includes(error.code))) throw error
  return {campaign_start:data?.campaign_start && Object.hasOwn(campaignCalendars,data.campaign_start)?data.campaign_start:'01-01',show_ddt_note:data?.show_ddt_note??false,automatic_ddt_number:data?.automatic_ddt_number??true,highlight_search_filters:data?.highlight_search_filters??true,stock_management_enabled:data?.stock_management_enabled??true,stock_residue_threshold:data?.stock_residue_threshold??0,graphic_area_tolerance:data?.graphic_area_tolerance??10,automatic_unit_codes:data?.automatic_unit_codes??true,manual_area_enabled:data?.manual_area_enabled??true,bbch_enabled:data?.bbch_enabled??true,default_slurry_dry:data?.default_slurry_dry??false,sra_control_enabled:data?.sra_control_enabled??true,eco_control_enabled:data?.eco_control_enabled??true,nitrate_control_enabled:data?.nitrate_control_enabled??true,use_minimum_phyto_dose:data?.use_minimum_phyto_dose??false,suggest_phyto_dose:data?.suggest_phyto_dose??true,print_water:data?.print_water??true,show_treatment_sheets:data?.show_treatment_sheets??true,print_npk:data?.print_npk??true,print_partial_areas:data?.print_partial_areas??false,print_areas:data?.print_areas??true,sqnpi_sra01_heading:data?.sqnpi_sra01_heading??false}
}
