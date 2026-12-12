/**
 * Plant-Row Sync Service
 * Handles synchronization between row-level and plant-level operations
 * Maintains data consistency and provides sync monitoring
 */


import { nutrientMasses } from './notebookNutrients'
import { allocateTotal, productAmount } from './plantAllocation'
import { GardenPlant } from '../types/individualPlant';
import { PreciseIrrigationService, DripperConfig, PlantPosition } from './preciseIrrigationService';
import type { IStorageProvider } from '../packages/core/storage/interface';

type PlantRowSyncStorageProvider = Pick<
  IStorageProvider,
  | 'getGardenRow'
  | 'getGardenRows'
  | 'getFieldRow'
  | 'getFieldRows'
  | 'getIndividualPlants'
  | 'getAllocationPlants'
  | 'savePlantShares'
  | 'getWateringLog'
  | 'getFertilizerApplicationLog'
  | 'getTreatment'
  | 'updateIndividualPlant'
  | 'createPlantOperation'
>;

interface StorageErrorLike {
  message?: unknown;
  code?: unknown;
  details?: unknown;
  hint?: unknown;
}

interface RowSyncSource {
  plantCount?: number;
  id?: string;
  zoneId?: string | null;
  name?: string;
  lengthMeters?: number;
  length_meters?: number;
  plantSpacing?: number;
  plant_spacing?: number;
  irrigationLine?: unknown;
  irrigationConfig?: unknown;
}

interface IrrigationLineConfigSource {
  emitterSpacingCm?: number;
  emitterSpacing?: number;
  dripperSpacing?: number;
  pressureBar?: number;
  pressure?: number;
  nominalPressureBar?: number;
  referencePressureBar?: number;
  emitterFlowRateLph?: number;
  emitterFlowRate?: number;
  dripperFlowRate?: number;
  flowRatePerMeterLph?: number;
  flowRatePerMeter?: number;
  totalFlowRate?: number;
}

interface SyncOperationDetailsSource {
  plantIds?:string[]|null;
  plant_ids?:string[]|null;
  plantsAffected?:number|null;
  plants_affected?:number|null;
  completed?:boolean;
  npk?: {n?:number|null;p?:number|null;k?:number|null}|null;
  areaSqm?:number|null;
  area_applied?:number|null;
  area_treated?:number|null;
  revision_no?: number;
  total_water_hl?: number | null;
  mixture_liters?:number|null;
  use_type?:string|null;
  durationMinutes?: number;
  duration_minutes?: number;
  litersApplied?: number;
  liters_applied?: number;
  litersTotal?: number;
  liters_total?: number;
  notes?: string | null;
  date?: string;
  operationDate?: string;
  wateredAt?: string;
  weatherCondition?: string;
  weather_condition?: string;
  airTemperatureC?: number;
  air_temperature_c?: number;
  dosageAmount?: number;
  dosage_amount?: number;
  quantity?: number;
  dosageUnit?: string;
  dosage_unit?: string;
  unit?: string;
  fertilizerProductName?: string;
  fertilizer_product_name?: string;
  fertilizer_name?: string;
  applicationDate?: string;
  application_date?: string;
  weatherConditions?: unknown;
  weather_conditions?: unknown;
  dosage?: number;
  product_name?: string;
  treatment_date?: string;
  gardenId?: string | null;
  garden_id?: string | null;
  fieldRowId?: string | null;
  field_row_id?: string | null;
  bedRowId?: string | null;
  bed_row_id?: string | null;
  rowId?: string | null;
  row_id?: string | null;
  zoneId?: string | null;
  zone_id?: string | null;
  bedId?: string | null;
  bed_id?: string | null;
}

export interface SyncConfiguration {
  autoSyncEnabled: boolean;
  syncOnRowOperations: boolean;
  syncOnPlantOperations: boolean;
  batchSize: number;
  retryAttempts: number;
  retryDelayMs: number;
}

export interface SyncStatus {
  isRunning: boolean;
  lastSyncDate?: string;
  pendingOperations: number;
  failedOperations: number;
  totalSynced: number;
}

export interface SyncResult {
  success: boolean;
  operationsProcessed: number;
  plantsAffected: number;
  errors: string[];
  syncLogId?: string;
  plantOperationIds?: string[];
}

export interface PlantRowMapping {
  plantingDate?: string;
  plantId: string;
  plantCode: string;
  gardenRowId?: string;
  fieldRowId?: string;
  rowName?: string;
  positionInRow: number;
  isActive: boolean;
}

/**
 * PLANT-ROW SYNC SERVICE
 */
export class PlantRowSyncService {
  private storageProvider: PlantRowSyncStorageProvider;
  private config: SyncConfiguration;
  private syncStatus: SyncStatus;

  constructor(storageProvider: PlantRowSyncStorageProvider, config?: Partial<SyncConfiguration>) {
    this.storageProvider = storageProvider;
    this.config = {
      autoSyncEnabled: true,
      syncOnRowOperations: true,
      syncOnPlantOperations: false, // Usually one-way: row → plant
      batchSize: 50,
      retryAttempts: 3,
      retryDelayMs: 1000,
      ...config
    };
    this.syncStatus = {
      isRunning: false,
      pendingOperations: 0,
      failedOperations: 0,
      totalSynced: 0
    };
  }

  /**
   * Get current sync status
   */
  getSyncStatus(): SyncStatus {
    return { ...this.syncStatus };
  }

  /**
   * Update sync configuration
   */
  updateConfig(newConfig: Partial<SyncConfiguration>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Get plant-row mappings for a garden
   */
  async getPlantRowMappings(gardenId: string, resolveNames=true): Promise<PlantRowMapping[]> {
    try {
      console.log('🔗 PLANT ROW SYNC DEBUG - Getting mappings for garden:', gardenId)
      console.log('🔗 PLANT ROW SYNC DEBUG - Storage provider:', this.storageProvider?.constructor?.name)

      // This would query individual_plants with row information
      console.log('🔗 PLANT ROW SYNC DEBUG - Getting garden plants...')
      const plants = await (this.storageProvider.getAllocationPlants?.(gardenId) ?? this.getGardenPlants(gardenId));
      console.log('🔗 PLANT ROW SYNC DEBUG - Plants loaded:', plants?.length || 0)

      const mappings: PlantRowMapping[] = [];

      for (const plant of plants) {
        if(plant.gardenId && plant.gardenId!==gardenId) continue;
        let rowName: string | undefined;

        // Get row name safely
        if (resolveNames && plant.gardenRowId) {
          try {
            console.log('🔗 PLANT ROW SYNC DEBUG - Getting garden row:', plant.gardenRowId)
            const row = await this.storageProvider.getGardenRow?.(plant.gardenRowId);
            rowName = row?.name;
            console.log('🔗 PLANT ROW SYNC DEBUG - Garden row name:', rowName)
          } catch (error) {
            console.warn('🔗 PLANT ROW SYNC WARN - Error getting garden row:', error);
          }
        } else if (resolveNames && plant.fieldRowId) {
          try {
            console.log('🔗 PLANT ROW SYNC DEBUG - Getting field row:', plant.fieldRowId)
            const fieldRows = await this.storageProvider.getFieldRows?.(gardenId);
            const row = fieldRows?.find((r) => r.id === plant.fieldRowId);
            rowName = row?.name;
            console.log('🔗 PLANT ROW SYNC DEBUG - Field row name:', rowName)
          } catch (error) {
            console.warn('🔗 PLANT ROW SYNC WARN - Error getting field row:', error);
          }
        }

        mappings.push({
          plantId: plant.id,
          plantCode: plant.plantCode,
          plantingDate: plant.plantingDate,
          gardenRowId: plant.gardenRowId,
          fieldRowId: plant.fieldRowId,
          rowName,
          positionInRow: plant.positionInRow,
          isActive: plant.status !== 'dead' && plant.status !== 'harvested'
        });
      }

      return mappings;
    } catch (error) {
      console.error('Error getting plant-row mappings:', error);
      return [];
    }
  }

  /**
   * Sync specific row operation to plants
   */
  /**
   * Sync specific row operation to plants
   */
  async syncRowOperationToPlants(
    operationType: 'watering' | 'fertilizer' | 'treatment',
    operationId: string
  ): Promise<SyncResult> {
    const result: SyncResult = {
      success: false,
      operationsProcessed: 0,
      plantsAffected: 0,
      errors: [],
      plantOperationIds: []
    };

    try {
      this.syncStatus.isRunning = true;
      const preciseIrrigationService = new PreciseIrrigationService();
      const toNumber = (value: unknown): number => {
        if (value === null || value === undefined) return 0;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const parseConfig = (value: unknown): IrrigationLineConfigSource | undefined => {
        if (!value) return undefined;
        if (typeof value === 'string') {
          try {
            return JSON.parse(value);
          } catch {
            return undefined;
          }
        }
        if (typeof value === 'object') return value as IrrigationLineConfigSource;
        return undefined;
      };
      const getRowLengthMeters = (row: RowSyncSource | null | undefined): number => {
        return toNumber(row?.lengthMeters ?? row?.length_meters) || 0;
      };
      const getRowPlantSpacingCm = (row: RowSyncSource | null | undefined): number => {
        return toNumber(row?.plantSpacing ?? row?.plant_spacing) || 30;
      };

      let operationsCreated = 0;
      const createdPlantOperationIds: string[] = [];

      // 1. Get Operation Details
      let operationDetails: SyncOperationDetailsSource | null | undefined;
      let durationMinutes = 0;
      let totalAmount = 0;
      let unit = '';
      let productName = '';
      let notes: string | null | undefined = '';
      let operationDate = '';
      let operationTime: string | undefined;
      let parentOperationTable: 'watering_logs' | 'fertilizer_application_logs' | 'treatment_register' = 'watering_logs';
      let derivedOperationType: 'watering' | 'fertilizing' | 'treatment' = 'watering';
      let weatherConditions: unknown;

      if (operationType === 'watering') {
        operationDetails = await this.storageProvider.getWateringLog?.(operationId);
        if (!operationDetails) throw new Error(`Watering log ${operationId} not found`);

        durationMinutes = toNumber(operationDetails.durationMinutes ?? operationDetails.duration_minutes);
        totalAmount = toNumber(
          operationDetails.litersApplied
          ?? operationDetails.liters_applied
          ?? operationDetails.litersTotal
          ?? operationDetails.liters_total
        );
        unit = 'L';
        notes = operationDetails.notes;
        operationDate = operationDetails.date || operationDetails.operationDate || new Date().toISOString().split('T')[0];
        operationTime = typeof operationDetails.wateredAt === 'string' && operationDetails.wateredAt.includes('T')
          ? operationDetails.wateredAt.split('T')[1]?.slice(0, 5)
          : undefined;
        parentOperationTable = 'watering_logs';
        derivedOperationType = 'watering';
        weatherConditions = {
          condition: operationDetails.weatherCondition || operationDetails.weather_condition,
          temp: toNumber(operationDetails.airTemperatureC ?? operationDetails.air_temperature_c) || undefined
        };
      } else if (operationType === 'fertilizer') {
        operationDetails = await this.storageProvider.getFertilizerApplicationLog?.(operationId);
        if (!operationDetails) throw new Error(`Fertilizer log ${operationId} not found`);
        totalAmount = toNumber(operationDetails.dosageAmount ?? operationDetails.dosage_amount ?? operationDetails.quantity ?? operationDetails.dosage);
        unit = operationDetails.dosageUnit || operationDetails.dosage_unit || operationDetails.unit || '';
        productName = operationDetails.fertilizerProductName || operationDetails.fertilizer_product_name || operationDetails.fertilizer_name || 'Fertilizer';
        notes = operationDetails.notes;
        operationDate = operationDetails.applicationDate || operationDetails.application_date || new Date().toISOString().split('T')[0];
        parentOperationTable = 'fertilizer_application_logs';
        derivedOperationType = 'fertilizing';
        weatherConditions = operationDetails.weatherConditions || operationDetails.weather_conditions || undefined;
      } else {
        operationDetails = await this.storageProvider.getTreatment?.(operationId);
        if (!operationDetails) throw new Error(`Treatment ${operationId} not found`);
        totalAmount = toNumber(operationDetails.dosage);
        unit = operationDetails.dosage_unit || '';
        productName = operationDetails.product_name || 'Treatment';
        notes = operationDetails.notes;
        operationDate = operationDetails.treatment_date || new Date().toISOString().split('T')[0];
        parentOperationTable = 'treatment_register';
        derivedOperationType = 'treatment';
        weatherConditions = operationDetails.weather_conditions || undefined;
      }

      // Get all plants for the Garden (we can filter by zone/row later)
      const gardenId = operationDetails?.gardenId || operationDetails?.garden_id;
      if (!gardenId) throw new Error('Garden ID not found in operation');

      const mappings = (await this.getPlantRowMappings(gardenId,false)).filter(m=>m.isActive);
      if (operationType!=='watering') {
        const area=operationType==='treatment'?operationDetails.area_treated:operationDetails.areaSqm??operationDetails.area_applied;
        const amount=productAmount(totalAmount,unit,area,
          operationDetails.mixture_liters);
        if (!amount || ['sementi','ambiente_chiuso'].includes(operationDetails.use_type??''))
          throw Error('Dose, unità o base di calcolo insufficiente per la ripartizione.');
        totalAmount=amount.value;
        unit=amount.unit;
      }

      const explicitFieldRowId = operationDetails?.fieldRowId || operationDetails?.field_row_id;
      const explicitGardenRowId =
        operationDetails?.bedRowId ||
        operationDetails?.bed_row_id ||
        operationDetails?.rowId ||
        operationDetails?.row_id;
      const zoneId = operationDetails?.zoneId || operationDetails?.zone_id || operationDetails?.bedId || operationDetails?.bed_id;

      if ((!explicitFieldRowId&&!explicitGardenRowId&&!zoneId)||(explicitFieldRowId&&explicitGardenRowId))
        throw Error('Ambito della ripartizione assente o ambiguo.');
      let targetMappings = mappings;
      if (explicitFieldRowId || explicitGardenRowId) {
        targetMappings = mappings.filter(m =>
          (explicitFieldRowId && m.fieldRowId === explicitFieldRowId) ||
          (explicitGardenRowId && m.gardenRowId === explicitGardenRowId)
        );
      } else if (zoneId) {
        const fieldRows = await this.storageProvider.getFieldRows?.(gardenId) || [];
        const gardenRows = await this.storageProvider.getGardenRows?.(zoneId) || [];

        const validRowIds = new Set([
          ...fieldRows.filter((r) => r.zoneId === zoneId).map((r) => r.id),
          ...gardenRows.map((r) => r.id)
        ]);

        targetMappings = mappings.filter(m =>
          (m.fieldRowId && validRowIds.has(m.fieldRowId)) ||
          (m.gardenRowId && validRowIds.has(m.gardenRowId))
        );
        if (!(operationDetails.plantIds ?? operationDetails.plant_ids)) {
          const covered = new Set(targetMappings.flatMap(m => [m.fieldRowId, m.gardenRowId]));
          if ([...validRowIds].some(id => !covered.has(id))) {
            throw Error('Zona con filari senza destinatari verificabili. Ripartizione sospesa.');
          }
        }
      }

      if(operationDetails.completed===false) throw Error('Intervento non completato.');
      const selected=operationDetails.plantIds??operationDetails.plant_ids;
      if(selected){
        const ids=new Set(selected);
        targetMappings=targetMappings.filter(m=>ids.has(m.plantId));
        if(!ids.size || ids.size!==targetMappings.length) throw Error('Selezione piante incompleta o esterna al filare.');
      }
      if (targetMappings.some(m => m.plantingDate && m.plantingDate.slice(0,10)>operationDate.slice(0,10))) {
        throw Error('Presenza non verificata alla data di impianto. Operazione conservata senza nuove quote.');
      }
      const expected=operationDetails.plantsAffected??operationDetails.plants_affected;
      if(expected!=null && expected!==targetMappings.length) throw Error('Numero di piante diverso da quello registrato.');

      // Group by Row to apply Precise Irrigation per Row
      const rows = new Map<string, typeof targetMappings>();
      for (const m of targetMappings) {
        const rId = m.fieldRowId || m.gardenRowId || 'unknown';
        if (!rows.has(rId)) rows.set(rId, []);
        rows.get(rId)?.push(m);
      }

      const weights:{plantId:string;weight:number}[]=[];
      let uniform=operationType!=='watering';
      const durationOnly=operationType==='watering' && totalAmount===0 && durationMinutes>0;
      if (!rows.size) throw Error('Nessuna pianta attiva associata alla selezione.');
      for (const [rId, plantMappings] of rows) {
        if (rId === 'unknown') throw Error('Fila non identificata.');

        // Get Row Config
        // We need to know if it's field or garden row to fetch config
        let row: RowSyncSource | null | undefined = await this.storageProvider.getFieldRow?.(rId);
        if (!row) row = await this.storageProvider.getGardenRow?.(rId);

        if (!row) throw Error('Dati della fila non disponibili.');

        if (!selected && row.plantCount && row.plantCount > plantMappings.length)
          throw Error('Censimento incompleto del filare. Nessuna quota registrata.');

        // Prepare Dripper Config (simulated or real)
        const dripperConfig: DripperConfig = {
          flowRateLph: 2.0, // Default
          spacingCm: 30,    // Default
          wettingRadiusCm: 15 // Default
        };

        // Override with real config if available (e.g. from irrigationConfig json)
        const config = parseConfig(row.irrigationLine ?? row.irrigationConfig);
        if (config) {
          const spacingCm = toNumber(config.emitterSpacingCm ?? config.emitterSpacing ?? config.dripperSpacing);
          if (spacingCm > 0) {
            dripperConfig.spacingCm = spacingCm;
          }

          const pressureBar = toNumber(config.pressureBar ?? config.pressure);
          const nominalPressureBar = toNumber(config.nominalPressureBar ?? config.referencePressureBar) || 1.5;
          const pressureFactor = pressureBar > 0 && nominalPressureBar > 0
            ? Math.sqrt(pressureBar / nominalPressureBar)
            : 1;

          const emitterFlowRateLph = toNumber(config.emitterFlowRateLph ?? config.emitterFlowRate ?? config.dripperFlowRate);
          if (emitterFlowRateLph > 0) {
            dripperConfig.flowRateLph = emitterFlowRateLph * pressureFactor;
          }

          const flowRatePerMeterLph = toNumber(config.flowRatePerMeterLph ?? config.flowRatePerMeter);
          if (flowRatePerMeterLph > 0 && dripperConfig.spacingCm > 0) {
            const inferredEmitterFlow = flowRatePerMeterLph * (dripperConfig.spacingCm / 100);
            if (inferredEmitterFlow > 0) {
              dripperConfig.flowRateLph = inferredEmitterFlow;
            }
          }

          const totalFlowRateLph = toNumber(config.totalFlowRate);
          const rowLengthMeters = getRowLengthMeters(row);
          if (
            totalFlowRateLph > 0 &&
            dripperConfig.spacingCm > 0 &&
            rowLengthMeters > 0 &&
            !flowRatePerMeterLph
          ) {
            const emitterCount = Math.max(1, Math.floor((rowLengthMeters * 100) / dripperConfig.spacingCm));
            dripperConfig.flowRateLph = totalFlowRateLph / emitterCount;
          }
        }

        // Prepare Plant Positions
        const plantSpacingCm = getRowPlantSpacingCm(row);
        const plantPositions: PlantPosition[] = plantMappings.map(m => ({
          id: m.plantId,
          // positionInRow is an ordinal index, while plantSpacing is already in cm.
          distanceFromStartCm: Math.max((m.positionInRow || 1) - 1, 0) * plantSpacingCm
        }));

        // Keep weights for the entire target before writing any individual operation.
        if (operationType!=='watering') {
          for(const p of plantPositions) weights.push({plantId:p.id,weight:1});
          continue;
        }
        const configuredFlow=config && (toNumber(config.emitterFlowRateLph??config.emitterFlowRate??config.dripperFlowRate)>0 ||
          toNumber(config.flowRatePerMeterLph??config.flowRatePerMeter)>0 || toNumber(config.totalFlowRate)>0);
        const configuredSpacing=toNumber(config?.emitterSpacingCm??config?.emitterSpacing??config?.dripperSpacing)>0;
        if(!configuredFlow || !configuredSpacing || !(getRowLengthMeters(row)>0) ||
          !(toNumber(row.plantSpacing??row.plant_spacing)>0) || plantMappings.some(p=>!(p.positionInRow>0))) {
          uniform=true;
          if(durationOnly) throw Error('Portata, geometria o posizioni insufficienti per stimare i litri dalla durata.');
          for(const p of plantPositions) weights.push({plantId:p.id,weight:1});
          continue;
        }
        const distribution=preciseIrrigationService.calculateWatering(
          getRowLengthMeters(row)*100,dripperConfig,plantPositions,durationOnly?durationMinutes:60);
        for(const p of distribution) weights.push({plantId:p.plantId,weight:p.litersReceived});
      }

      if(durationOnly) totalAmount=weights.reduce((sum,p)=>sum+p.weight,0);
      if(!this.storageProvider.createPlantOperation) throw Error('Archivio operazioni non disponibile.');
      if(weights.length!==targetMappings.length) throw Error('Ripartizione incompleta.');
      const shares=allocateTotal(totalAmount,uniform?weights.map(p=>({...p,weight:1})):weights);
      const destinations=new Map(targetMappings.map(m=>[m.plantId,m]));
      const method=durationOnly?'Stima da durata e portata':uniform?'Quota stimata uniforme':'Quota stimata per portata';
      const pending=shares.map(({plantId,quantity})=>{
        const grade=operationDetails.npk;
        const nutrients=operationType==='fertilizer'?nutrientMasses([{
          dosage:quantity,dosage_unit:unit,nitrogen_n:grade?.n,phosphorus_p:grade?.p,potassium_k:grade?.k
        }],null):undefined;
        return {
          operationContext:{allocation:{method,nutrients,revision:operationDetails.revision_no}},
          gardenId,plantId,operationType:derivedOperationType,operationDate,operationTime,
          quantity,unit,productName,
          fieldRowId:destinations.get(plantId)?.fieldRowId,gardenRowId:destinations.get(plantId)?.gardenRowId,
          notes:[notes,method].filter(Boolean).join(' · '),
          idempotencyKey:`sync:${parentOperationTable}:${operationId}`,
          parentOperationId:operationId,parentOperationTable,
          sourceType:'orchestrator_sync',actorType:'orchestrator',weatherConditions
        };
      });
      if (this.storageProvider.savePlantShares) {
        createdPlantOperationIds.push(...await this.storageProvider.savePlantShares(
          gardenId,parentOperationTable,operationId,pending));
        operationsCreated=createdPlantOperationIds.length;
      } else {
        for (const share of pending) {
          const created=await this.storageProvider.createPlantOperation(share);
          if(!created?.id) throw Error('Scrittura individuale non confermata.');
          createdPlantOperationIds.push(created.id);
          result.operationsProcessed=++operationsCreated;
          result.plantsAffected=operationsCreated;
          result.plantOperationIds=createdPlantOperationIds;
        }
      }

      result.operationsProcessed = operationsCreated;
      result.plantsAffected = createdPlantOperationIds.length;
      result.plantOperationIds = createdPlantOperationIds;
      result.success = operationsCreated > 0;

      // Update status
      this.syncStatus.totalSynced += operationsCreated;
      this.syncStatus.lastSyncDate = new Date().toISOString();

    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Sync failed');
      this.syncStatus.failedOperations += 1;
      console.error('SYNC ERROR DETAILS:', error);
    } finally {
      this.syncStatus.isRunning = false;
    }

    return result;
  }

  /**
   * Assign plants to rows
   */
  async assignPlantsToRow(
    plantIds: string[],
    rowId: string,
    rowType: 'garden_row' | 'field_row'
  ): Promise<{ success: boolean; plantsAssigned: number; errors: string[] }> {
    try {
      let plantsAssigned = 0;
      const errors: string[] = [];

      for (const plantId of plantIds) {
        try {
          // Update plant with row assignment
          await this.updatePlantRowAssignment(plantId, rowId, rowType);
          plantsAssigned++;
        } catch (error) {
          errors.push(`Failed to assign plant ${plantId}: ${error}`);
        }
      }

      return {
        success: plantsAssigned > 0,
        plantsAssigned,
        errors
      };
    } catch (error) {
      return {
        success: false,
        plantsAssigned: 0,
        errors: [error instanceof Error ? error.message : 'Assignment failed']
      };
    }
  }

  /**
   * Remove plants from rows
   */
  async removePlantsFromRow(plantIds: string[]): Promise<{ success: boolean; plantsRemoved: number; errors: string[] }> {
    try {
      let plantsRemoved = 0;
      const errors: string[] = [];

      for (const plantId of plantIds) {
        try {
          // Clear row assignment
          await this.updatePlantRowAssignment(plantId, null, null);
          plantsRemoved++;
        } catch (error) {
          errors.push(`Failed to remove plant ${plantId}: ${error}`);
        }
      }

      return {
        success: plantsRemoved > 0,
        plantsRemoved,
        errors
      };
    } catch (error) {
      return {
        success: false,
        plantsRemoved: 0,
        errors: [error instanceof Error ? error.message : 'Removal failed']
      };
    }
  }

  /**
   * Get sync statistics for dashboard
   */
  async getSyncStatistics(gardenId: string): Promise<{
    totalPlants: number;
    plantsInRows: number;
    plantsWithoutRows: number;
    recentSyncOperations: number;
    syncSuccessRate: number;
    lastSyncDate?: string;
  }> {
    try {
      const mappings = await this.getPlantRowMappings(gardenId);
      const totalPlants = mappings.length;
      const plantsInRows = mappings.filter(m => m.gardenRowId || m.fieldRowId).length;
      const plantsWithoutRows = totalPlants - plantsInRows;

      const recentSyncOperations = this.syncStatus.totalSynced + this.syncStatus.failedOperations;
      const syncSuccessRate = recentSyncOperations > 0
        ? (this.syncStatus.totalSynced / recentSyncOperations) * 100
        : 100;

      return {
        totalPlants,
        plantsInRows,
        plantsWithoutRows,
        recentSyncOperations,
        syncSuccessRate,
        lastSyncDate: this.syncStatus.lastSyncDate
      };
    } catch (error) {
      console.error('Error getting sync statistics:', error);
      return {
        totalPlants: 0,
        plantsInRows: 0,
        plantsWithoutRows: 0,
        recentSyncOperations: 0,
        syncSuccessRate: 0
      };
    }
  }

  /**
   * PRIVATE HELPER METHODS
   */

  private async getGardenPlants(gardenId: string): Promise<GardenPlant[]> {
    try {
      console.log('🔗 PLANT ROW SYNC DEBUG - getGardenPlants called for garden:', gardenId)
      console.log('🔗 PLANT ROW SYNC DEBUG - getIndividualPlants available:', typeof this.storageProvider.getIndividualPlants)

      // Use storageProvider to get individual plants
      if (this.storageProvider.getIndividualPlants) {
        console.log('🔗 PLANT ROW SYNC DEBUG - Calling getIndividualPlants...')
        const plants = await this.storageProvider.getIndividualPlants(gardenId);
        console.log('🔗 PLANT ROW SYNC DEBUG - getIndividualPlants returned:', plants?.length || 0, 'plants')
        return plants;
      }

      // Fallback: return empty array if method doesn't exist
      console.warn('🔗 PLANT ROW SYNC WARN - getIndividualPlants method not available in storageProvider');
      return [];
    } catch (error: unknown) {
      const err = error as StorageErrorLike;
      console.error('🔗 PLANT ROW SYNC ERROR - Error getting garden plants:');
      console.error('🔗 PLANT ROW SYNC ERROR - Error message:', err?.message || 'Unknown error');
      console.error('🔗 PLANT ROW SYNC ERROR - Error code:', err?.code || 'No code');
      console.error('🔗 PLANT ROW SYNC ERROR - Error details:', err?.details || 'No details');
      console.error('🔗 PLANT ROW SYNC ERROR - Error hint:', err?.hint || 'No hint');

      // Return empty array instead of throwing to prevent cascading failures
      return [];
    }
  }

  private async updatePlantRowAssignment(
    plantId: string,
    rowId: string | null,
    rowType: 'garden_row' | 'field_row' | null
  ): Promise<void> {
    const update = this.storageProvider.updateIndividualPlant;
    if (typeof update !== 'function') {
      throw new Error('Plant row assignment requires durable individual-plant storage');
    }
    await update.call(this.storageProvider, plantId, {
      gardenRowId: rowType === 'garden_row' ? rowId || undefined : undefined,
      fieldRowId: rowType === 'field_row' ? rowId || undefined : undefined,
    });
  }

}

/**
 * UTILITY FUNCTIONS
 */

/**
 * Create plant-row sync service instance
 */
export const createPlantRowSyncService = (
  storageProvider: PlantRowSyncStorageProvider,
  config?: Partial<SyncConfiguration>
) => {
  return new PlantRowSyncService(storageProvider, config);
};

/**
 * Auto-sync row operation to plants
 */
export const autoSyncRowOperation = async (
  storageProvider: PlantRowSyncStorageProvider,
  operationType: 'watering' | 'fertilizer' | 'treatment',
  operationId: string
): Promise<SyncResult> => {
  const syncService = createPlantRowSyncService(storageProvider);
  return await syncService.syncRowOperationToPlants(operationType, operationId);
};

/**
 * Batch assign plants to row with position calculation
 */
export const batchAssignPlantsToRow = async (
  storageProvider: PlantRowSyncStorageProvider,
  plantIds: string[],
  rowId: string,
  rowType: 'garden_row' | 'field_row'
): Promise<{ success: boolean; plantsAssigned: number; errors: string[] }> => {
  try {
    const syncService = createPlantRowSyncService(storageProvider);

    // Assign plants with sequential positions
    let plantsAssigned = 0;
    const errors: string[] = [];

    for (let i = 0; i < plantIds.length; i++) {
      try {
        await syncService.assignPlantsToRow([plantIds[i]], rowId, rowType);

        // Update position in row
        // This would need additional method to update position

        plantsAssigned++;
      } catch (error) {
        errors.push(`Failed to assign plant ${plantIds[i]}: ${error}`);
      }
    }

    return {
      success: plantsAssigned > 0,
      plantsAssigned,
      errors
    };
  } catch (error) {
    return {
      success: false,
      plantsAssigned: 0,
      errors: [error instanceof Error ? error.message : 'Batch assignment failed']
    };
  }
};

export default PlantRowSyncService;
