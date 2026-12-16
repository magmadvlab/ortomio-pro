import { refreshTreatmentShares } from './refreshTreatmentShares'
import type { TreatmentWaterMode } from './treatmentWater'
/**
 * Unified Operations Service
 * Manages operations across multiple levels: Garden → Row → Plant
 * Handles automatic propagation and synchronization
 */

import {
  PlantOperation,
} from '../types/individualPlant';
import { resolveEppo } from '../data/eppoCrops';
import { allocateTotal, productAmount } from './plantAllocation';
import { autoSyncRowOperation } from './plantRowSyncService';
import { createControlledEnvironmentExecutionService } from './controlledEnvironmentExecutionService';
import { appendSourceTaskReference } from './taskExecutionTraceService';
import type {
  ControlledEnvironmentExecutionMode,
  ControlledEnvironmentOperationType,
  SolutionSnapshot,
} from '../types/controlledEnvironment';
import type { IStorageProvider } from '@/packages/core/storage/interface';

import { validateTreatmentWater, sameWaterValue } from './treatmentWater';
import { orderedUnitIds, sameTreatmentUnits } from './treatmentProductionUnits';

export interface UnifiedOperationRequest {
  productionUnitIds?: string[];
  waterApplicationMode?: TreatmentWaterMode | null
  waterVolumeHlPerHa?: number | null;
  totalWaterHl?: number | null;
  mixtureLiters?: number | null;
  // Target level
  level: 'garden' | 'row' | 'plant';
  executionMode?: ControlledEnvironmentExecutionMode;

  // Target identifiers
  gardenId: string;
  irrigationZoneId?: string;
  productId?: string;
  targetZoneId?: string;
  registerGardenTotal?: boolean;
  plannerExecutionId?: string;
  workType?: import('../types').MechanicalWorkType;
  gardenRowId?: string;
  fieldRowId?: string;
  plantIds?: string[];
  environmentProfileId?: string;
  reservoirId?: string;
  loopId?: string;
  growSiteIds?: string[];

  // Operation details
  operationType:
    | 'watering'
    | 'fertilizing'
    | 'treatment'
    | 'work'
    | ControlledEnvironmentOperationType;
  operationDate: string;
  operationTime?: string;

  // Treatment register (Reg. UE 2023/564)
  cropName?: string;
  eppoCode?: string;
  treatmentKind?: string;
  useType?: string;
  treatmentReason?: 'preventive' | 'curative' | 'pest_control' | 'disease_control' | 'nutrient' | 'weed_control' | 'growth_regulation';
  operatorName?: string;
  operatorId?: string;
  registrationNumber?: string;
  targetPest?: string;

  // Quantities and products
  quantityScope?: 'selection' | 'plant';
  quantity?: number;
  unit?: string;
  productName?: string;
  durationMinutes?: number;
  method?: string;
  areaSqm?: number;
  solutionSnapshot?: SolutionSnapshot;
  waterAddedLiters?: number;
  solutionRemovedLiters?: number;
  nutrientProductId?: string;
  nutrientDoseAmount?: number;
  nutrientDoseUnit?: string;
  phAdjusterProductId?: string;
  phAdjusterAmount?: number;
  bufferAdded?: string;
  fishFeedType?: string;
  fishFeedAmountGrams?: number;

  // Options
  propagateToPlants?: boolean;
  notes?: string;
  sourceTaskId?: string;
  sourceType?: 'manual' | 'iot' | 'orchestrator_auto' | 'orchestrator_sync';
  actorType?: 'manual' | 'iot' | 'orchestrator';
  deviceId?: string;
  contextSnapshot?: PlantOperation['context'];
  weatherConditions?: PlantOperation['weatherConditions'];
  geoSnapshot?: PlantOperation['geoSnapshot'];
}

export interface UnifiedOperationResponse {
  success: boolean;
  operationsCreated: number;
  plantsAffected: number;
  rowsAffected: number;

  // Created operation IDs
  rowOperationIds: string[];
  plantOperationIds: string[];
  controlledEnvironmentExecutionIds?: string[];

  // Sync information
  syncLogId?: string;
  errors?: string[];
}

export type TreatmentDosageUnit =
  | 'g' | 'kg' | 'ml' | 'L'
  | 'ml_per_liter' | 'g_per_liter' | 'g_per_sqm' | 'kg_per_ha' | 'l_per_ha';

const DOSAGE_UNIT_ALIASES: Record<string, TreatmentDosageUnit> = {
  g: 'g', kg: 'kg', ml: 'ml', l: 'L',
  ml_per_liter: 'ml_per_liter', 'ml/l': 'ml_per_liter',
  g_per_liter: 'g_per_liter', 'g/l': 'g_per_liter',
  g_per_sqm: 'g_per_sqm', 'g/m²': 'g_per_sqm', 'g/m2': 'g_per_sqm',
  kg_per_ha: 'kg_per_ha', 'kg/ha': 'kg_per_ha',
  l_per_ha: 'l_per_ha', 'l/ha': 'l_per_ha',
};

function normalizeDosageUnit(unit: string | undefined): TreatmentDosageUnit {
  const normalized = DOSAGE_UNIT_ALIASES[(unit ?? 'ml').trim().toLowerCase()];
  if (!normalized) throw new Error('Unità di dose non valida: usa g, kg, ml, L, ml/L, g/L, g/m², kg/ha o L/ha.');
  return normalized;
}

const TREATMENT_REASON_BY_KIND: Record<string, 'pest_control' | 'disease_control' | 'nutrient' | 'weed_control' | 'growth_regulation'> = {
  pest_control: 'pest_control',
  disease_control: 'disease_control',
  fertilization: 'nutrient',
  weed_control: 'weed_control',
  growth_regulation: 'growth_regulation',
};

/**
 * UNIFIED OPERATIONS SERVICE
 */
export class UnifiedOperationsService {
  private storageProvider: IStorageProvider;

  constructor(storageProvider: IStorageProvider) {
    this.storageProvider = storageProvider;
  }

  /**
   * Execute unified operation across multiple levels
   */
  async executeUnifiedOperation(
    request: UnifiedOperationRequest
  ): Promise<UnifiedOperationResponse> {
    try {
      const response: UnifiedOperationResponse = {
        success: false,
        operationsCreated: 0,
        plantsAffected: 0,
        rowsAffected: 0,
        rowOperationIds: [],
        plantOperationIds: [],
        errors: []
      };

      // Validate request
      const validationErrors = this.validateRequest(request);
      if (validationErrors.length > 0) {
        response.errors = validationErrors;
        return response;
      }

      if (request.executionMode === 'recirculating') {
        return await this.executeRecirculatingOperation(request);
      }

      if (request.level === 'garden' && request.registerGardenTotal &&
          (request.operationType === 'treatment' || request.operationType === 'fertilizing')) {
        const id = request.operationType === 'treatment'
          ? await this.createTreatmentOperation(request)
          : await this.createFertilizerOperation(request);
        return { ...response, success: true, operationsCreated: 1, rowOperationIds: [id] };
      }

      // Execute based on target level
      switch (request.level) {
        case 'garden':
          return await this.executeGardenLevelOperation(request);

        case 'row':
          return await this.executeRowLevelOperation(request);

        case 'plant':
          return await this.executePlantLevelOperation(request);

        default:
          response.errors = ['Invalid operation level'];
          return response;
      }
    } catch (error) {
      console.error('Error executing unified operation:', error);
      return {
        success: false,
        operationsCreated: 0,
        plantsAffected: 0,
        rowsAffected: 0,
        rowOperationIds: [],
        plantOperationIds: [],
        errors: [error instanceof Error ? error.message : 'Unknown error']
      };
    }
  }

  private async executeRecirculatingOperation(
    request: UnifiedOperationRequest
  ): Promise<UnifiedOperationResponse> {
    const response: UnifiedOperationResponse = {
      success: false,
      operationsCreated: 0,
      plantsAffected: request.plantIds?.length || 0,
      rowsAffected: 0,
      rowOperationIds: [],
      plantOperationIds: [],
      controlledEnvironmentExecutionIds: [],
      errors: []
    };

    try {
      const executionService = createControlledEnvironmentExecutionService(this.storageProvider);
      const created = await executionService.createExecution({
        gardenId: request.gardenId,
        environmentProfileId: request.environmentProfileId || `ce-env-${request.gardenId}`,
        reservoirId: request.reservoirId,
        loopId: request.loopId,
        growSiteIds: request.growSiteIds,
        plantIds: request.plantIds,
        executionMode: 'recirculating',
        operationType: request.operationType as ControlledEnvironmentOperationType,
        operationDate: request.operationDate,
        operationTime: request.operationTime,
        sourceType: request.sourceType || 'manual',
        actorType: request.actorType
          || (request.sourceType === 'iot'
            ? 'iot'
            : request.sourceType === 'manual'
              ? 'manual'
              : 'orchestrator'),
        notes: request.notes,
        solutionSnapshot: request.solutionSnapshot,
        waterAddedLiters: request.waterAddedLiters
          ?? (request.operationType === 'solution_top_up' ? request.quantity : undefined),
        solutionRemovedLiters: request.solutionRemovedLiters,
        nutrientProductId: request.nutrientProductId,
        nutrientProductName: request.productName,
        nutrientDoseAmount: request.nutrientDoseAmount ?? request.quantity,
        nutrientDoseUnit: request.nutrientDoseUnit ?? request.unit,
        phAdjusterProductId: request.phAdjusterProductId,
        phAdjusterAmount: request.phAdjusterAmount,
        bufferAdded: request.bufferAdded,
        fishFeedType: request.fishFeedType || request.productName,
        fishFeedAmountGrams: request.fishFeedAmountGrams
          ?? (request.operationType === 'fish_feed' ? request.quantity : undefined),
      });

      response.success = true;
      response.operationsCreated = 1;
      response.controlledEnvironmentExecutionIds = [created.id];
      return response;
    } catch (error) {
      response.errors = [error instanceof Error ? error.message : 'Recirculating operation failed'];
      return response;
    }
  }

  /**
   * Execute garden-level operation (propagates to all rows and plants)
   */
  private async executeGardenLevelOperation(
    request: UnifiedOperationRequest
  ): Promise<UnifiedOperationResponse> {
    const response: UnifiedOperationResponse = {
      success: false,
      operationsCreated: 0,
      plantsAffected: 0,
      rowsAffected: 0,
      rowOperationIds: [],
      plantOperationIds: [],
      errors: []
    };

    try {
      // A garden quantity is one physical event. Never clone it into every row.
      if(request.operationType==='watering' && !request.irrigationZoneId && !request.fieldRowId && !request.gardenRowId)
        throw Error('Seleziona la zona irrigua o un filare prima di registrare il volume.');
      return await this.executeRowLevelOperation({
        ...request,
        propagateToPlants: request.propagateToPlants !== false && Boolean(request.irrigationZoneId || request.targetZoneId)
      });
    } catch (error) {
      response.errors = [error instanceof Error ? error.message : 'Garden operation failed'];
      return response;
    }
  }

  /**
   * Execute row-level operation (creates row operation and optionally propagates to plants)
   */
  private async executeRowLevelOperation(
    request: UnifiedOperationRequest
  ): Promise<UnifiedOperationResponse> {
    const response: UnifiedOperationResponse = {
      success: false,
      operationsCreated: 0,
      plantsAffected: 0,
      rowsAffected: 0,
      rowOperationIds: [],
      plantOperationIds: [],
      errors: []
    };

    try {
      let rowOperationId: string;

      // Create row-level operation based on type
      switch (request.operationType) {
        case 'watering':
          rowOperationId = await this.createWateringOperation(request);
          break;

        case 'fertilizing':
          rowOperationId = await this.createFertilizerOperation(request);
          break;

        case 'treatment':
          rowOperationId = await this.createTreatmentOperation(request);
          break;

        case 'work':
          rowOperationId = await this.createWorkOperation(request);
          break;

        default:
          response.errors = ['Unsupported operation type for row level'];
          return response;
      }

      response.rowOperationIds.push(rowOperationId);
      response.operationsCreated += 1;
      response.rowsAffected += request.level==='row'?1:0;

      // If propagation is enabled, trigger the precise irrigation sync
      if (request.propagateToPlants !== false && request.operationType !== 'work') {
        // CALL PRECISE SYNC SERVICE
        try {
          console.log(`Starting precise sync for ${request.operationType} ${rowOperationId}`);

          // Map operation types if needed
          const syncOpType = request.operationType === 'fertilizing' ? 'fertilizer' : request.operationType;

          const syncResult = await autoSyncRowOperation(
            this.storageProvider,
            syncOpType,
            rowOperationId
          );

          if (syncResult.success) {
            response.plantsAffected = syncResult.plantsAffected;
            response.operationsCreated += syncResult.operationsProcessed;
            response.plantOperationIds = syncResult.plantOperationIds || [];
          } else if (syncResult.errors.length > 0) {
            response.errors?.push(...syncResult.errors);
          }

        } catch (syncError) {
          console.error('Error during precise sync:', syncError);
          // Don't fail the whole operation, but log it
          response.errors?.push(`Sync warning: ${syncError instanceof Error ? syncError.message : 'Unknown sync error'}`);
        }
      }

      response.success = true;
      return response;
    } catch (error) {
      response.errors = [error instanceof Error ? error.message : 'Row operation failed'];
      return response;
    }
  }

  /**
   * Execute plant-level operation (direct plant operations)
   */
  private async executePlantLevelOperation(
    request: UnifiedOperationRequest
  ): Promise<UnifiedOperationResponse> {
    const response: UnifiedOperationResponse = {
      success: false,
      operationsCreated: 0,
      plantsAffected: 0,
      rowsAffected: 0,
      rowOperationIds: [],
      plantOperationIds: [],
      errors: []
    };

    try {
      if (!request.plantIds || request.plantIds.length === 0) {
        response.errors = ['No plants specified for plant-level operation'];
        return response;
      }

      const targets=[...new Set(request.plantIds)];
      const spread=request.quantityScope==='selection' ||
        (request.plannerExecutionId && (request.operationType==='treatment'||request.operationType==='fertilizing'));
      let shares:Map<string,number>|undefined;
      let unit=request.unit;
      if(spread && request.operationType!=='work'){
        const amount=request.operationType==='watering'
          ? {value:request.quantity??0,unit:'L'}
          : request.unit && productAmount(request.quantity??0,normalizeDosageUnit(request.unit),request.areaSqm,
              request.mixtureLiters);
        if(!amount) throw Error('Indica quantità, unità e base della dose prima di ripartire il prodotto.');
        unit=amount.unit;
        shares=new Map(allocateTotal(amount.value,targets.map(plantId=>({plantId,weight:1})))
          .map(({plantId,quantity})=>[plantId,quantity]));
      }
      // Validate the allocation before creating the original treatment.
      if (request.plannerExecutionId && request.operationType === 'treatment') {
        response.rowOperationIds.push(await this.createTreatmentOperation(request));
        response.operationsCreated++;
      }
      if (response.rowOperationIds.length && this.storageProvider.savePlantShares) {
        const ids=await refreshTreatmentShares(this.storageProvider,response.rowOperationIds[0],targets);
        response.plantOperationIds=ids;
        response.plantsAffected=ids.length;
        response.operationsCreated+=ids.length;
        response.success=true;
        return response;
      }
      // Create plant operations directly
      for (const plantId of targets) {
        const plantOperationId = await this.createPlantOperation({
          plantId,
          gardenId: request.gardenId,
          gardenRowId: request.gardenRowId,
          fieldRowId: request.fieldRowId,
          operationType: request.operationType,
          operationDate: request.operationDate,
          operationTime: request.operationTime,
          quantity: shares?.get(plantId) ?? request.quantity,
          unit,
          productName: request.productName,
          notes: shares?[request.notes,'Quota stimata uniforme'].filter(Boolean).join(' · '):request.notes,
          sourceTaskId: request.sourceTaskId,
          sourceType: shares?'orchestrator_sync':request.sourceType || 'manual',
          actorType: request.actorType
            || (request.sourceType === 'iot'
              ? 'iot'
              : request.sourceType === 'manual'
                ? 'manual'
                : 'orchestrator'),
          deviceId: request.deviceId,
          contextSnapshot: request.contextSnapshot,
          weatherConditions: request.weatherConditions,
          geoSnapshot: request.geoSnapshot,
          sourceOperationId: response.rowOperationIds[0],
          idempotencyKey: request.plannerExecutionId ? `nutrition:${request.plannerExecutionId}` : undefined,
          autoGenerated: false
        });

        response.plantOperationIds.push(plantOperationId);
        response.operationsCreated += 1;
        response.plantsAffected += 1;
      }

      response.success = true;
      return response;
    } catch (error) {
      response.errors = [error instanceof Error ? error.message : 'Plant operation failed'];
      return response;
    }
  }

  /**
   * Create watering operation
   */
  private async createWateringOperation(request: UnifiedOperationRequest): Promise<string> {
    const wateringMethod = request.method === 'Automatic' || request.method === 'Timer'
      ? request.method
      : 'Manual';

    const wateringLog = await this.storageProvider.createWateringLog({
      gardenId: request.gardenId,
      zoneId: request.irrigationZoneId,
      taskId: request.sourceTaskId,
      bedId: request.gardenRowId ? await this.getBedIdForRow(request.gardenRowId) : undefined,
      rowId: request.gardenRowId,
      fieldRowId: request.fieldRowId,
      wateredAt: `${request.operationDate}T${request.operationTime || '12:00'}:00`,
      date: request.operationDate,
      durationMinutes: request.durationMinutes ?? 0,
      litersApplied: request.quantity || 0,
      method: wateringMethod,
      weatherCondition: typeof request.weatherConditions?.condition === 'string'
        ? request.weatherConditions.condition
        : undefined,
      airTemperatureC: this.parseWeatherTemperature(request.weatherConditions),
      notes: request.sourceTaskId
        ? appendSourceTaskReference(request.notes, request.sourceTaskId)
        : request.notes,
      completed: true
    });

    return wateringLog.id;
  }

  /**
   * Create fertilizer operation
   */
  private async createFertilizerOperation(request: UnifiedOperationRequest): Promise<string> {
    if (!this.storageProvider.createFertilizerApplicationLog) {
      throw new Error('Fertilizer operations not supported by storage provider');
    }

    const fertilizerLog = await this.storageProvider.createFertilizerApplicationLog({
      gardenId: request.gardenId,
      taskId: request.sourceTaskId || null,
      bedId: request.gardenRowId ? await this.getBedIdForRow(request.gardenRowId) : null,
      bedRowId: request.gardenRowId || null,
      fieldRowId: request.fieldRowId || null,
      zoneId: request.targetZoneId,
      plannerExecutionId: request.plannerExecutionId,
      fertilizerProductId: request.productId || 'manual',
      fertilizerProductName: request.productName || 'Fertilizzante generico',
      dosageAmount: request.quantity || 0,
      dosageUnit: request.unit || 'g',
      applicationDate: request.operationDate,
      method: request.method === 'incorporated' || request.method === 'fertigation' || request.method === 'foliar'
        ? request.method
        : 'surface',
      areaSqm: request.areaSqm,
      weatherConditions: request.weatherConditions || null,
      notes: request.sourceTaskId
        ? appendSourceTaskReference(request.notes, request.sourceTaskId)
        : request.notes
    });

    return fertilizerLog.id;
  }

  /**
   * Create treatment operation
   */
  private async createTreatmentOperation(request: UnifiedOperationRequest): Promise<string> {
    validateTreatmentWater(request.waterVolumeHlPerHa, request.totalWaterHl, request.waterApplicationMode);
    const cropName = request.cropName?.trim() || await this.getCropNameForRow(request.fieldRowId) || 'Coltura generica';
    const method = request.method === 'soil_drench' ? 'soil' : request.method === 'seed_treatment' ? 'seed' : request.method;
    const registerMethod = method === 'foliar' || method === 'seed' || method === 'soil' || method === 'spray' ? method : undefined;
    const detail = request.plannerExecutionId && method && !registerMethod ? `Metodo di applicazione: ${method}` : undefined;
    const notes = request.sourceTaskId ? appendSourceTaskReference(request.notes, request.sourceTaskId) : request.notes;
    const treatment = await this.storageProvider.createTreatment({
      garden_id: request.gardenId,
      task_id: request.sourceTaskId || null,
      bed_id: request.gardenRowId ? await this.getBedIdForRow(request.gardenRowId) : undefined,
      bed_row_id: request.gardenRowId,
      field_row_id: request.fieldRowId,
      zone_id: request.targetZoneId,
      planner_execution_id: request.plannerExecutionId,
      water_application_mode: request.waterApplicationMode ?? undefined,
      water_volume_hl_per_ha: request.waterVolumeHlPerHa ?? undefined,
      total_water_hl: request.totalWaterHl ?? undefined,
      production_unit_ids: request.productionUnitIds?.length ? orderedUnitIds(request.productionUnitIds) : undefined,
      crop_name: cropName,
      use_type: request.useType,
      eppo_code: request.eppoCode || resolveEppo(cropName),
      treatment_date: request.operationDate,
      application_time: request.operationTime,
      product_name: request.productName || 'Prodotto generico',
      dosage: request.quantity,
      dosage_unit: normalizeDosageUnit(request.unit),
      area_treated: request.areaSqm,
      method: registerMethod ?? (request.plannerExecutionId ? undefined : 'spray'),
      reason: request.treatmentReason
        ?? TREATMENT_REASON_BY_KIND[request.treatmentKind ?? ''],
      registration_number: request.registrationNumber,
      target_pest: request.targetPest,
      operator_name: request.operatorName,
      operator_id: request.operatorId,
      weather_conditions: request.weatherConditions || undefined,
      notes: detail ? [notes, detail].filter(Boolean).join(' | ') : notes
    });

    if (request.plannerExecutionId && treatment.treatment_date !== request.operationDate) {
      throw new Error(`Trattamento già registrato con data effettiva ${treatment.treatment_date}. Ricarica il piano.`);
    }
    if (!sameWaterValue(request.waterApplicationMode, treatment.water_application_mode) || !sameWaterValue(request.waterVolumeHlPerHa, treatment.water_volume_hl_per_ha) ||
        !sameWaterValue(request.totalWaterHl, treatment.total_water_hl)) {
      throw new Error('I dati sull’acqua registrati sono diversi da quelli confermati. Ricarica il piano.');
    }
    if (!sameTreatmentUnits(request.productionUnitIds, treatment.production_unit_ids)) {
      throw new Error('Le unità produttive registrate sono diverse da quelle selezionate. Ricarica il piano.');
    }
    return treatment.id;
  }

  private async getCropNameForRow(fieldRowId?: string): Promise<string | undefined> {
    if (!fieldRowId || !this.storageProvider.getFieldRow) return undefined;
    try {
      const row = await this.storageProvider.getFieldRow(fieldRowId);
      return row?.cultivar?.trim() || undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Create mechanical work operation
   */
  private async createWorkOperation(request: UnifiedOperationRequest): Promise<string> {
    if (!this.storageProvider.createMechanicalWork) {
      throw new Error('Work operations not supported by storage provider');
    }

    const rowWorkTypes = { weeding: 'Weeding', hoeing: 'Hoeing', mulching: 'Mulching', pruning: 'Pruning' } as const;
    const workType = request.workType ?? rowWorkTypes[request.productName as keyof typeof rowWorkTypes];
    if (!workType) throw new Error('Indica il tipo di lavorazione.');
    const area = request.areaSqm;
    if (typeof area !== 'number' || !Number.isFinite(area) || area <= 0) throw new Error('Indica la superficie lavorata in m².');
    const work = await this.storageProvider.createMechanicalWork({
      garden_id: request.gardenId,
      task_id: request.sourceTaskId || null,
      bed_id: request.gardenRowId ? await this.getBedIdForRow(request.gardenRowId) : undefined,
      bed_row_id: request.gardenRowId,
      field_row_id: request.fieldRowId,
      work_type: workType,
      work_date: request.operationDate,
      area_m2: area,
      equipment_type: request.productName === 'weeding' ? 'Manual' : undefined,
      weather_conditions: request.weatherConditions || undefined,
      notes: request.sourceTaskId
        ? appendSourceTaskReference(request.notes, request.sourceTaskId)
        : request.notes
    });

    return work.id;
  }

  /**
   * Create individual plant operation
   */
  private async createPlantOperation(params: {
    plantId: string;
    gardenId: string;
    gardenRowId?: string;
    fieldRowId?: string;
    operationType: string;
    operationDate: string;
    operationTime?: string;
    quantity?: number;
    unit?: string;
    productName?: string;
    notes?: string;
    sourceTaskId?: string;
    sourceType?: 'manual' | 'iot' | 'orchestrator_auto' | 'orchestrator_sync';
    actorType?: 'manual' | 'iot' | 'orchestrator';
    deviceId?: string;
    contextSnapshot?: PlantOperation['context'];
    weatherConditions?: PlantOperation['weatherConditions'];
    geoSnapshot?: PlantOperation['geoSnapshot'];
    idempotencyKey?: string;
    autoGenerated: boolean;
    sourceOperationId?: string;
  }): Promise<string> {
    if (!this.storageProvider.createPlantOperation) {
      throw new Error('Plant operations not supported by storage provider');
    }

    const created = await this.storageProvider.createPlantOperation({
      gardenId: params.gardenId,
      plantId: params.plantId,
      idempotencyKey: params.idempotencyKey,
      gardenRowId: params.gardenRowId,
      fieldRowId: params.fieldRowId,
      operationType: params.operationType,
      operationDate: params.operationDate,
      operationTime: params.operationTime,
      quantity: params.quantity,
      unit: params.unit,
      productName: params.productName,
      context: params.contextSnapshot,
      operationContext: params.contextSnapshot,
      weatherConditions: params.weatherConditions,
      geoSnapshot: params.geoSnapshot,
      notes: params.sourceTaskId
        ? appendSourceTaskReference(params.notes, params.sourceTaskId)
        : params.notes,
      parentOperationId: params.sourceOperationId,
      parentOperationTable: params.sourceOperationId ? 'treatment_register' : params.autoGenerated
        ? 'orchestrator_auto'
        : (params.sourceType === 'iot' ? 'iot_sensor' : 'manual_orchestrator'),
      sourceType: params.autoGenerated
        ? 'orchestrator_auto'
        : params.sourceType,
      actorType: params.actorType
        || (params.sourceType === 'iot'
          ? 'iot'
          : params.sourceType === 'manual'
            ? 'manual'
            : 'orchestrator'),
      deviceId: params.deviceId
    });

    return created.id;
  }

  private validateRequest(request: UnifiedOperationRequest): string[] {
    const errors: string[] = [];

    if (!request.gardenId) {
      errors.push('Garden ID is required');
    }

    if (!request.operationType) {
      errors.push('Operation type is required');
    }

    if (!request.operationDate) {
      errors.push('Operation date is required');
    }

    if (request.level === 'row' && !request.gardenRowId && !request.fieldRowId) {
      if (request.executionMode !== 'recirculating') {
      errors.push('Row ID is required for row-level operations');
      }
    }

    if (request.level === 'plant' && (!request.plantIds || request.plantIds.length === 0)) {
      errors.push('Plant IDs are required for plant-level operations');
    }

    return errors;
  }

  private async getBedIdForRow(rowId: string): Promise<string | undefined> {
    try {
      if (!this.storageProvider.getGardenRow) return undefined;
      const row = await this.storageProvider.getGardenRow(rowId);
      return row?.bedId ?? undefined;
    } catch (error) {
      console.error('Error getting bed ID for row:', error);
      return undefined;
    }
  }

  private parseWeatherTemperature(weather?: PlantOperation['weatherConditions']): number | undefined {
    const candidate = weather?.temp ?? (weather as { temperature?: number })?.temperature;
    const parsed = Number(candidate);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}

/**
 * UTILITY FUNCTIONS
 */

/**
 * Create unified operations service instance
 */
export const createUnifiedOperationsService = (storageProvider: IStorageProvider) => {
  return new UnifiedOperationsService(storageProvider);
};

/**
 * Execute bulk operation with unified approach
 */
export const executeBulkUnifiedOperation = async (
  storageProvider: IStorageProvider,
  request: UnifiedOperationRequest
): Promise<UnifiedOperationResponse> => {
  const service = createUnifiedOperationsService(storageProvider);
  return await service.executeUnifiedOperation(request);
};

export default UnifiedOperationsService;
