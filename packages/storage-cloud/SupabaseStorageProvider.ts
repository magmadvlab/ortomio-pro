import { nutritionPages } from '../../services/nutritionPages';
/**
 * Supabase Storage Provider Implementation
 * Implements IStorageProvider for cloud storage via Supabase
 */

import { missingTreatmentFields } from '../../services/treatmentCompletenessService';
import { IStorageProvider } from '../core/storage/interface';
import { Garden, GardenTask, SmartDevice, SmartDeviceAutomationLog, SeedPacket, HarvestLogData, PlantPhotoLog, MechanicalWorkRecord, TreatmentRecordDB, FertilizerInventoryItemDB, PhytoInventoryItemDB, CompostLogDB, FertilizerApplicationLogDB, GardenRow, GardenZone, FieldRow, PlantingBatch, PhenologyObservation, QualityResult } from '@/types';
import { CustomCrop, CropLearningEvent } from '@/types/customCrop';
import { CustomPlan } from '@/types/customPlan';
import { Agronomist, AgronomistConsultation, AgronomistAdvice } from '@/types/agronomist';
import { GardenAccessory } from '@/types/accessories';
import { HydroponicReading, AquaponicReading } from '@/types/indoorGrowing';
import { GardenBed } from '@/types/gardenBed';
import { SeedlingBatch } from '@/services/seedlingService';
import { SaplingBatch } from '@/services/saplingService';
import { getSupabaseClient } from '@/config/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CropArchetype, CropProfile, CropAlias, ArchetypeId, OfficialCrop } from '@/types/archetypes';
import { IrrigationSystem, IrrigationZone, IrrigationComponent, WateringLog } from '@/types/irrigation';
import { HealthAlert } from '@/types/healthAlert';
import { sendNotification, createTaskCompletedNotification, createTaskReminderNotification } from '@/services/notificationService';
import { normalizeGeoCoordinates } from '@/utils/coordinates';
import {
  ensurePlantOperationLineageContext,
  extractRowScopeFromOperationContext,
} from '@/utils/plantOperationLineage';
import {
  hasAgronomicScope,
  normalizeSmartDeviceScope,
  touchesAgronomicScope,
  validateSmartDeviceScope,
} from '@/utils/smartDeviceScope';
import { mapSmartDeviceFromDb, mapSmartDeviceToDb } from '@/utils/smartDeviceDb';
import {
  mapSmartDeviceAutomationLogFromDb,
  mapSmartDeviceAutomationLogToDb,
} from '@/utils/smartDeviceAutomationLogDb';
import {
  mapPhenologyObservationFromDb,
  mapPhenologyObservationToDb,
} from '@/utils/phenologyObservationDb';
import {
  mapQualityResultFromDb,
  mapQualityResultToDb,
} from '@/utils/qualityResultDb';
import {
  mapPrescriptionMapFromDb,
  mapPrescriptionMapToDb,
  mapPrescriptionZoneFromDb,
  mapPrescriptionZoneToDb,
} from '@/utils/prescriptionMapDb';
import {
  mapPrescriptionExecutionFromDb,
  mapPrescriptionExecutionToDb,
} from '@/utils/prescriptionExecutionDb';
import {
  mapPrescriptionMapExportRecordFromDb,
  mapPrescriptionMapExportRecordToDb,
} from '@/utils/prescriptionMapExportDb';
import type { PrescriptionExecutionRecord, PrescriptionMap, PrescriptionMapExportRecord, PrescriptionZone } from '@/types/prescriptionMaps';
import type { PlantOperation } from '@/types/individualPlant';
import type { AgronomicDecisionLedgerEntry } from '@/services/agronomicDecisionLedgerService';
import type { AgronomicQueueOutcomeRecord } from '@/services/agronomicQueueOutcomeService';
import type {
  AgronomicOperationOutcomeProjection,
  AgronomicOperationSignalProjection,
  AgronomicPrecisionExecutionProjection,
  OperationalLedgerProjectionFilters,
} from '@/types/operationalLedger';
import { StoragePersistenceError, StorageReadError } from '../core/storage/errors';
import type { FieldAlert } from '@/types/fieldAlerts';
import type { DiaryEvent, DiaryEventCreate } from '@/types/diary';
import type { UnifiedAgronomicMemoryEvent } from '@/types/unifiedAgronomicMemory';

import type { FarmProfile, FarmProfileInput, FarmParcel, FarmParcelInput } from '@/types/farmRegistry';

import { validateTreatmentWater, checkTreatmentWaterSchema } from '../../services/treatmentWater';
import { checkTreatmentUnitSchema } from '../../services/treatmentProductionUnits';

export class SupabaseStorageProvider implements IStorageProvider {
  readonly persistenceKind = 'cloud' as const;
  private client: SupabaseClient | null;

  constructor() {
    this.client = getSupabaseClient();
  }

  private buildCloudPersistenceError(
    operation: string,
    userMessage: string,
    cause?: unknown
  ): StoragePersistenceError {
    return new StoragePersistenceError(operation, userMessage, cause);
  }

  private buildCloudReadError(
    operation: string,
    userMessage: string,
    cause?: unknown
  ): StorageReadError {
    return new StorageReadError(operation, userMessage, cause);
  }

  // Garden Rows (Filari)
  private mapGardenRowFromDB(db: any): GardenRow {
    return {
      id: db.id,
      gardenId: db.garden_id,
      // NEW schema uses garden_zone_id, OLD schema used bed_id
      bedId: db.garden_zone_id ?? db.bed_id,
      // NEW schema uses crop_name, OLD schema used name
      name: db.crop_name ?? db.name ?? `Row ${db.row_number || 'Unknown'}`,
      rowNumber: db.row_number ?? null,
      // NEW schema uses row_length_cm, OLD schema used length_meters
      lengthMeters: db.length_meters ?? (db.row_length_cm ? Number(db.row_length_cm) / 100 : 0),
      irrigationLine: db.irrigation_line,
      notes: db.notes ?? null,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  private mapGardenRowToDB(row: Partial<GardenRow>): any {
    const db: any = {};
    if (row.gardenId !== undefined) db.garden_id = row.gardenId;

    // NEW schema uses garden_zone_id (not bed_id)
    if (row.bedId !== undefined) {
      db.garden_zone_id = row.bedId;   // Map to new schema
    }

    // NEW schema uses crop_name (not name)
    if (row.name !== undefined) {
      db.crop_name = row.name;         // Map to new schema
    }

    if (row.rowNumber !== undefined) db.row_number = row.rowNumber;

    // NEW schema uses row_length_cm (not length_meters)
    if (row.lengthMeters !== undefined) {
      db.row_length_cm = Math.round(row.lengthMeters * 100);  // Convert to cm for new schema
    }

    if (row.irrigationLine !== undefined) db.irrigation_line = row.irrigationLine;
    if (row.notes !== undefined) db.notes = row.notes;

    return db;
  }

  private mapGardenZoneFromDB(db: any): any {
    return {
      id: db.id,
      gardenId: db.garden_id,
      name: db.name,
      description: db.description ?? undefined,
      coordinates: db.coordinates || [],
      soilType: db.soil_type ?? undefined,
      soilPh: db.soil_ph ? Number(db.soil_ph) : undefined,
      waterCapacity: db.water_capacity ? Number(db.water_capacity) : undefined,
      soilDepthCm: db.soil_depth_cm ? Number(db.soil_depth_cm) : undefined,
      sunExposure: db.sun_exposure ?? undefined,
      dailySunHours: db.daily_sun_hours ? Number(db.daily_sun_hours) : undefined,
      areaSqMeters: db.area_sq_meters ? Number(db.area_sq_meters) : undefined,
      color: db.color || '#3B82F6',
      orderIndex: db.order_index ?? 0,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  private mapGardenZoneToDB(zone: Partial<any>): any {
    const db: any = {};
    if (zone.gardenId !== undefined) db.garden_id = zone.gardenId;
    if (zone.name !== undefined) db.name = zone.name;
    if (zone.description !== undefined) db.description = zone.description;
    if (zone.coordinates !== undefined) db.coordinates = zone.coordinates;
    if (zone.soilType !== undefined) db.soil_type = zone.soilType;
    if (zone.soilPh !== undefined) db.soil_ph = zone.soilPh;
    if (zone.waterCapacity !== undefined) db.water_capacity = zone.waterCapacity;
    if (zone.soilDepthCm !== undefined) db.soil_depth_cm = zone.soilDepthCm;
    if (zone.sunExposure !== undefined) db.sun_exposure = zone.sunExposure;
    if (zone.dailySunHours !== undefined) db.daily_sun_hours = Math.round(Number(zone.dailySunHours));
    if (zone.areaSqMeters !== undefined) db.area_sq_meters = zone.areaSqMeters;
    if (zone.color !== undefined) db.color = zone.color;
    if (zone.orderIndex !== undefined) db.order_index = zone.orderIndex;
    return db;
  }

  private mapFieldRowFromDB(db: any): any {
    return {
      id: db.id,
      gardenId: db.garden_id,
      zoneId: db.zone_id ?? undefined,
      name: db.name,
      rowNumber: db.row_number ?? 0,
      lengthMeters: typeof db.length_meters === 'number' ? db.length_meters : Number(db.length_meters),
      distanceFromPreviousRow: db.distance_from_previous_row ? Number(db.distance_from_previous_row) : undefined,
      rowWidthMeters: Number(db.row_width_meters) || undefined,
      plantSpacing: Number(db.plant_spacing_cm ?? db.plant_spacing) || undefined,
      cultivar: db.cultivar ?? undefined,
      plantCount: db.plant_count ?? undefined,
      orientation: db.orientation ?? undefined,
      rowOrdering: db.row_ordering ?? undefined,
      plantOrderingInRow: db.plant_ordering_in_row ?? undefined,
      irrigationLine: db.irrigation_line ?? undefined,
      // Mantieni compatibilità con irrigationConfig per il frontend
      irrigationConfig: db.irrigation_line ?? undefined,
      plantedDate: db.planted_date ?? undefined,
      status: db.status ?? 'Active',
      isActive: db.is_active ?? true,
      notes: db.notes ?? undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  private mapFieldRowToDB(row: Partial<any>): any {
    const db: any = {};
    if (row.gardenId !== undefined) db.garden_id = row.gardenId;
    if (row.zoneId !== undefined) db.zone_id = row.zoneId;
    if (row.name !== undefined) db.name = row.name;
    if (row.rowNumber !== undefined) db.row_number = row.rowNumber;
    if (row.lengthMeters !== undefined) db.length_meters = row.lengthMeters;
    if (row.distanceFromPreviousRow !== undefined) db.distance_from_previous_row = row.distanceFromPreviousRow;
    if (row.plantSpacing !== undefined) db.plant_spacing = row.plantSpacing;
    if (row.cultivar !== undefined) db.cultivar = row.cultivar;
    if (row.plantCount !== undefined) db.plant_count = row.plantCount;
    if (row.orientation !== undefined) db.orientation = row.orientation;
    if (row.rowOrdering !== undefined) db.row_ordering = row.rowOrdering;
    if (row.plantOrderingInRow !== undefined) db.plant_ordering_in_row = row.plantOrderingInRow;
    if (row.irrigationLine !== undefined) db.irrigation_line = row.irrigationLine;
    if (row.plantedDate !== undefined) db.planted_date = row.plantedDate;
    if (row.status !== undefined) db.status = row.status;
    if (row.isActive !== undefined) db.is_active = row.isActive;
    if (row.notes !== undefined) db.notes = row.notes;
    return db;
  }

  private mapPlantingBatchFromDB(db: any): any {
    return {
      id: db.id,
      fieldRowId: db.field_row_id,
      gardenId: db.garden_id,
      batchNumber: db.batch_number ?? 0,
      plantName: db.plant_name,
      variety: db.variety ?? undefined,
      plantsCount: db.plants_count ?? 0,
      seedsUsed: db.seeds_used ?? undefined,
      sowingDate: db.sowing_date ?? undefined,
      transplantingDate: db.transplanting_date ?? undefined,
      expectedHarvestDate: db.expected_harvest_date ?? undefined,
      seedPacketId: db.seed_packet_id ?? undefined,
      seedlingBatchId: db.seedling_batch_id ?? undefined,
      status: db.status ?? 'Planned',
      currentQuantity: db.current_quantity ?? 0,
      notes: db.notes ?? undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  private mapPlantingBatchToDB(batch: Partial<any>): any {
    const db: any = {};
    if (batch.fieldRowId !== undefined) db.field_row_id = batch.fieldRowId;
    if (batch.gardenId !== undefined) db.garden_id = batch.gardenId;
    if (batch.batchNumber !== undefined) db.batch_number = batch.batchNumber;
    if (batch.plantName !== undefined) db.plant_name = batch.plantName;
    if (batch.variety !== undefined) db.variety = batch.variety;
    if (batch.plantsCount !== undefined) db.plants_count = batch.plantsCount;
    if (batch.seedsUsed !== undefined) db.seeds_used = batch.seedsUsed;
    if (batch.sowingDate !== undefined) db.sowing_date = batch.sowingDate;
    if (batch.transplantingDate !== undefined) db.transplanting_date = batch.transplantingDate;
    if (batch.expectedHarvestDate !== undefined) db.expected_harvest_date = batch.expectedHarvestDate;
    if (batch.seedPacketId !== undefined) db.seed_packet_id = batch.seedPacketId;
    if (batch.seedlingBatchId !== undefined) db.seedling_batch_id = batch.seedlingBatchId;
    if (batch.status !== undefined) db.status = batch.status;
    if (batch.currentQuantity !== undefined) db.current_quantity = batch.currentQuantity;
    if (batch.notes !== undefined) db.notes = batch.notes;
    return db;
  }

  async getGardenRows(bedId: string): Promise<GardenRow[]> {
    const client = this.ensureClient();

    // The database is using the NEW schema (garden_zone_id), so query with that
    try {
      const { data, error } = await client
        .from('garden_rows')
        .select('*')
        .eq('garden_zone_id', bedId)
        .order('row_number', { ascending: true });

      if (error) {
        throw error;
      }

      return (data || []).map((db) => this.mapGardenRowFromDB(db));

    } catch (error: any) {
      throw this.buildCloudReadError(
        'GARDEN_ROWS_FETCH_FAILED',
        `Impossibile caricare i filari: ${error?.message ?? error}`,
        error
      );
    }
  }

  async getGardenRow(id: string): Promise<GardenRow | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_rows')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? this.mapGardenRowFromDB(data) : null;
  }

  async createGardenRow(row: Omit<GardenRow, 'id' | 'createdAt' | 'updatedAt'>): Promise<GardenRow> {
    const client = this.ensureClient();
    const dbRow = this.mapGardenRowToDB(row);
    const { data, error } = await client
      .from('garden_rows')
      .insert(dbRow)
      .select()
      .single();
    if (error) throw error;
    return this.mapGardenRowFromDB(data);
  }

  async updateGardenRow(id: string, updates: Partial<GardenRow>): Promise<GardenRow> {
    const client = this.ensureClient();
    const dbUpdates = this.mapGardenRowToDB(updates);
    const { data, error } = await client
      .from('garden_rows')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return this.mapGardenRowFromDB(data);
  }

  async deleteGardenRow(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.from('garden_rows').delete().eq('id', id);
    if (error) throw error;
  }

  isAvailable(): boolean {
    return this.client !== null;
  }

  private ensureClient(): SupabaseClient {
    if (!this.client) {
      throw new Error('Supabase client not available. Check configuration.');
    }
    return this.client;
  }

  async getDiaryEvents(gardenId: string, filters: { dateFrom?: string; dateTo?: string; type?: DiaryEvent['type']; category?: DiaryEvent['category']; includeVoided?: boolean } = {}): Promise<DiaryEvent[]> {
    const client = this.ensureClient();
    let query = client.from('diary_events').select('*').eq('garden_id', gardenId).order('event_date', { ascending: false }).order('event_time', { ascending: false });
    if (!filters.includeVoided) query = query.eq('status', 'active');
    if (filters.dateFrom) query = query.gte('event_date', filters.dateFrom);
    if (filters.dateTo) query = query.lte('event_date', filters.dateTo);
    if (filters.type) query = query.eq('event_type', filters.type);
    if (filters.category) query = query.eq('category', filters.category);
    const { data, error } = await query;
    if (error) throw this.buildCloudReadError('getDiaryEvents', 'Impossibile leggere il diario operativo.', error);
    return (data || []).map(row => this.mapDiaryEventFromDb(row));
  }

  async createDiaryEvent(event: DiaryEventCreate): Promise<DiaryEvent> {
    const client = this.ensureClient();
    const { data, error } = await client.from('diary_events').insert(this.mapDiaryEventToDb(event)).select().single();
    if (error) throw this.buildCloudPersistenceError('createDiaryEvent', 'Il nuovo evento non è stato salvato.', error);
    return this.mapDiaryEventFromDb(data);
  }

  async updateDiaryEvent(id: string, updates: Partial<DiaryEvent>): Promise<DiaryEvent> {
    const client = this.ensureClient();
    const existing = await client.from('diary_events').select('*').eq('id', id).single();
    if (existing.error) throw this.buildCloudReadError('updateDiaryEvent.read', 'Evento diario non disponibile.', existing.error);
    const merged = { ...this.mapDiaryEventFromDb(existing.data), ...updates, id } as DiaryEvent;
    const db = this.mapDiaryEventToDb(merged);
    delete db.garden_id;
    db.revision = (existing.data.revision || 1) + 1;
    db.updated_at = new Date().toISOString();
    const { data, error } = await client.from('diary_events').update(db).eq('id', id).select().single();
    if (error) throw this.buildCloudPersistenceError('updateDiaryEvent', 'La modifica al diario non è stata salvata.', error);
    return this.mapDiaryEventFromDb(data);
  }

  async voidDiaryEvent(id: string, reason: string): Promise<DiaryEvent> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    const { data, error } = await client.from('diary_events').update({ status: 'voided', voided_at: new Date().toISOString(), voided_by: user?.id || null, void_reason: reason, updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) throw this.buildCloudPersistenceError('voidDiaryEvent', 'L’annullamento non è stato salvato.', error);
    return this.mapDiaryEventFromDb(data);
  }

  async getAgronomicMemoryEvents(gardenId: string): Promise<UnifiedAgronomicMemoryEvent[]> {
    const client = this.ensureClient();
    const { data, error } = await client.from('agronomic_memory_events').select('*').eq('garden_id', gardenId).order('occurred_at', { ascending: false }).limit(500);
    if (error) throw this.buildCloudReadError('getAgronomicMemoryEvents', 'Impossibile leggere la memoria agronomica.', error);
    return (data || []).map(row => ({ id: row.id, gardenId: row.garden_id, type: row.event_type, occurredAt: row.occurred_at, zoneId: row.zone_id || undefined, fieldRowId: row.field_row_id || undefined, plantId: row.plant_id || undefined, taskId: row.task_id || undefined, sourceService: row.source_service, summary: row.summary, payload: row.payload || undefined }));
  }

  async createAgronomicMemoryEvent(event: UnifiedAgronomicMemoryEvent): Promise<UnifiedAgronomicMemoryEvent> {
    const client = this.ensureClient();
    const { data, error } = await client.from('agronomic_memory_events').upsert({ id: event.id, garden_id: event.gardenId, event_type: event.type, occurred_at: event.occurredAt, zone_id: event.zoneId || null, field_row_id: event.fieldRowId || null, plant_id: event.plantId || null, task_id: event.taskId || null, source_service: event.sourceService, summary: event.summary, payload: event.payload || {} }, { onConflict: 'id' }).select().single();
    if (error) throw this.buildCloudPersistenceError('createAgronomicMemoryEvent', 'La memoria agronomica non è stata salvata.', error);
    return { id: data.id, gardenId: data.garden_id, type: data.event_type, occurredAt: data.occurred_at, zoneId: data.zone_id || undefined, fieldRowId: data.field_row_id || undefined, plantId: data.plant_id || undefined, taskId: data.task_id || undefined, sourceService: data.source_service, summary: data.summary, payload: data.payload || undefined };
  }

  private mapDiaryEventFromDb(row: any): DiaryEvent {
    const payload = row.payload || row.metadata || {};
    return { id: row.id, gardenId: row.garden_id, zoneId: row.zone_id || undefined, fieldRowId: row.field_row_id || undefined, plantId: row.plant_id || undefined, taskId: row.task_id || undefined, authorId: row.author_id || undefined, date: row.event_date, time: row.event_time ? String(row.event_time).slice(0, 5) : '00:00', type: row.event_type, category: row.category || 'care', title: row.title, description: row.description || '', source: row.source || 'manual', status: row.status || 'active', operationData: payload.operationData, results: payload.results, gpsLocation: payload.gpsLocation, photos: payload.photos || [], attachments: row.attachments || [], verified: payload.verified ?? false, aiGenerated: payload.aiGenerated, correlatedEntries: payload.correlatedEntries || [], tags: payload.tags || [], performance: payload.performance, idempotencyKey: row.idempotency_key || undefined, revision: row.revision || 1, createdAt: row.created_at, updatedAt: row.updated_at, voidedAt: row.voided_at || undefined, voidReason: row.void_reason || undefined };
  }

  private mapDiaryEventToDb(event: DiaryEventCreate | DiaryEvent): Record<string, any> {
    return { garden_id: event.gardenId, zone_id: event.zoneId || null, field_row_id: event.fieldRowId || null, plant_id: event.plantId || null, task_id: event.taskId || null, event_date: event.date, event_time: event.time || null, event_type: event.type, category: event.category, title: event.title, description: event.description, source: event.source, status: event.status || 'active', payload: { operationData: event.operationData, results: event.results, gpsLocation: event.gpsLocation, photos: event.photos || [], verified: event.verified, aiGenerated: event.aiGenerated, correlatedEntries: event.correlatedEntries || [], tags: event.tags || [], performance: event.performance }, attachments: event.attachments || [], idempotency_key: event.idempotencyKey || null };
  }

  private getLocalStoredDevices(): SmartDevice[] {
    if (typeof window === 'undefined') return [];
    const saved = window.localStorage.getItem('ortoDevices');
    if (!saved) return [];
    try {
      return (JSON.parse(saved) as SmartDevice[]).map(device => normalizeSmartDeviceScope(device));
    } catch {
      return [];
    }
  }

  private saveLocalStoredDevices(devices: SmartDevice[]): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('ortoDevices', JSON.stringify(devices.map(device => normalizeSmartDeviceScope(device))));
  }

  private getLocalStoredAutomationLogs(): SmartDeviceAutomationLog[] {
    if (typeof window === 'undefined') return [];
    const saved = window.localStorage.getItem('ortoSmartDeviceAutomationLogs');
    if (!saved) return [];
    try {
      return JSON.parse(saved) as SmartDeviceAutomationLog[];
    } catch {
      return [];
    }
  }

  private saveLocalStoredAutomationLogs(logs: SmartDeviceAutomationLog[]): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('ortoSmartDeviceAutomationLogs', JSON.stringify(logs));
  }

  async getUserPreference<T = any>(key: string): Promise<T | null> {
    const client = this.ensureClient();
    try {
      const {
        data: { user },
      } = await client.auth.getUser();

      if (!user) return null;

      const { data, error } = await client
        .from('profiles')
        .select('preferences')
        .eq('id', user.id)
        .maybeSingle();

      if (error) {
        return null;
      }

      const prefs = (data as any)?.preferences;
      if (!prefs || typeof prefs !== 'object') return null;
      return (prefs as any)[key] ?? null;
    } catch {
      return null;
    }
  }

  async setUserPreference<T = any>(key: string, value: T): Promise<void> {
    const client = this.ensureClient();
    try {
      const {
        data: { user },
      } = await client.auth.getUser();

      if (!user) return;

      const { data: existing } = await client
        .from('profiles')
        .select('preferences')
        .eq('id', user.id)
        .maybeSingle();

      const currentPrefs = ((existing as any)?.preferences ?? {}) as Record<string, any>;
      const nextPrefs = {
        ...currentPrefs,
        [key]: value,
      };

      await client
        .from('profiles')
        .upsert(
          {
            id: user.id,
            preferences: nextPrefs,
          } as any,
          {
            onConflict: 'id',
          }
        );
    } catch {
      // ignore errors (fallback to localStorage handled by caller)
    }
  }

  private async getAuthenticatedUserId(): Promise<string | null> {
    const client = this.ensureClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    return user?.id || null;
  }

  private mapAgronomicDecisionLedgerEntryFromDb(db: any): AgronomicDecisionLedgerEntry {
    return {
      id: db.id,
      gardenId: db.garden_id,
      queueItemId: db.queue_item_id,
      source: db.source,
      focus: db.focus,
      agronomicProfileId: db.agronomic_profile_id ?? undefined,
      scopeLabel: db.scope_label ?? undefined,
      plantName: db.plant_name ?? undefined,
      taskSuggestedBy: db.task_suggested_by ?? undefined,
      taskId: db.task_id ?? undefined,
      taskType: db.task_type ?? undefined,
      plannedDate: db.planned_date ?? undefined,
      status: db.status,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
      taskCreatedAt: db.task_created_at ?? undefined,
      completedAt: db.completed_at ?? undefined,
      decisionSnapshot: db.decision_snapshot || {},
    };
  }

  private async mapAgronomicDecisionLedgerEntryToDb(entry: AgronomicDecisionLedgerEntry): Promise<any> {
    const userId = await this.getAuthenticatedUserId();
    if (!userId) {
      throw this.buildCloudPersistenceError(
        'upsertAgronomicDecisionLedgerEntry',
        'Utente non autenticato: impossibile salvare il ledger decisionale.'
      );
    }

    return {
      id: entry.id,
      user_id: userId,
      garden_id: entry.gardenId,
      queue_item_id: entry.queueItemId,
      source: entry.source,
      focus: entry.focus,
      agronomic_profile_id: entry.agronomicProfileId ?? null,
      scope_label: entry.scopeLabel ?? null,
      plant_name: entry.plantName ?? null,
      task_suggested_by: entry.taskSuggestedBy ?? null,
      task_id: entry.taskId ?? null,
      task_type: entry.taskType ?? null,
      planned_date: entry.plannedDate ?? null,
      status: entry.status,
      task_created_at: entry.taskCreatedAt ?? null,
      completed_at: entry.completedAt ?? null,
      decision_snapshot: entry.decisionSnapshot || {},
      actor_type: 'ai',
      source_type: 'agronomic_queue',
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    };
  }

  async getAgronomicDecisionLedgerEntries(gardenId: string): Promise<AgronomicDecisionLedgerEntry[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('agronomic_decision_ledger_entries')
      .select('*')
      .eq('garden_id', gardenId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw this.buildCloudReadError(
        'getAgronomicDecisionLedgerEntries',
        'Impossibile leggere il ledger decisionale agronomico.',
        error
      );
    }

    return (data || []).map((entry) => this.mapAgronomicDecisionLedgerEntryFromDb(entry));
  }

  async upsertAgronomicDecisionLedgerEntry(
    entry: AgronomicDecisionLedgerEntry
  ): Promise<AgronomicDecisionLedgerEntry> {
    const client = this.ensureClient();
    const dbEntry = await this.mapAgronomicDecisionLedgerEntryToDb(entry);
    const { data, error } = await client
      .from('agronomic_decision_ledger_entries')
      .upsert(dbEntry)
      .select('*')
      .single();

    if (error) {
      throw this.buildCloudPersistenceError(
        'upsertAgronomicDecisionLedgerEntry',
        'Impossibile salvare il ledger decisionale agronomico.',
        error
      );
    }

    return this.mapAgronomicDecisionLedgerEntryFromDb(data);
  }

  private mapAgronomicQueueOutcomeRecordFromDb(db: any): AgronomicQueueOutcomeRecord {
    return {
      id: db.id,
      gardenId: db.garden_id,
      taskId: db.task_id,
      queueItemId: db.queue_item_id,
      completedAt: db.completed_at,
      taskType: db.task_type,
      plantName: db.plant_name,
      schedulingType: db.scheduling_type ?? undefined,
      success: db.success,
      notes: db.notes ?? undefined,
      metadata: db.metadata || null,
      executionEvidence: db.execution_evidence || null,
      measurementEvidence: db.measurement_evidence || null,
      evidenceSnapshot: db.evidence_snapshot || null,
      operatorEvidence: db.operator_evidence || null,
    };
  }

  private async mapAgronomicQueueOutcomeRecordToDb(record: AgronomicQueueOutcomeRecord): Promise<any> {
    const userId = await this.getAuthenticatedUserId();
    if (!userId) {
      throw this.buildCloudPersistenceError(
        'upsertAgronomicQueueOutcomeRecord',
        'Utente non autenticato: impossibile salvare outcome agronomico.'
      );
    }

    return {
      id: record.id,
      user_id: userId,
      garden_id: record.gardenId,
      task_id: record.taskId,
      queue_item_id: record.queueItemId,
      completed_at: record.completedAt,
      task_type: record.taskType,
      plant_name: record.plantName,
      scheduling_type: record.schedulingType ?? null,
      success: record.success,
      notes: record.notes ?? null,
      metadata: record.metadata || {},
      execution_evidence: record.executionEvidence || null,
      measurement_evidence: record.measurementEvidence || null,
      evidence_snapshot: record.evidenceSnapshot || null,
      operator_evidence: record.operatorEvidence || null,
      evidence_status: record.evidenceSnapshot?.status || null,
      execution_verified: record.evidenceSnapshot?.executionVerified || false,
      measured_outcome_recorded: record.evidenceSnapshot?.measuredOutcomeRecorded || false,
      high_confidence_execution: record.evidenceSnapshot?.highConfidenceExecution || false,
      operator_evidence_captured: record.evidenceSnapshot?.operatorEvidenceCaptured || false,
      last_evidence_at: record.evidenceSnapshot?.lastEvidenceAt || null,
      execution_evidence_kind: record.executionEvidence?.kind || null,
      execution_evidence_log_id: record.executionEvidence?.logId || null,
      execution_evidence_date: record.executionEvidence?.executionDate || null,
      execution_evidence_confidence: record.executionEvidence?.confidence || null,
      measurement_evidence_kind: record.measurementEvidence?.kind || null,
      measurement_evidence_record_id: record.measurementEvidence?.recordId || null,
      measurement_evidence_recorded_at: record.measurementEvidence?.recordedAt || null,
      agronomic_outcome_status: record.evidenceSnapshot?.agronomicOutcome?.status || null,
      agronomic_outcome_matched_by: record.evidenceSnapshot?.agronomicOutcome?.matchedBy || null,
      agronomic_outcome_recorded_at: record.evidenceSnapshot?.agronomicOutcome?.recordedAt || null,
      actor_type: record.operatorEvidence ? 'user' : 'automation',
      source_type: 'agronomic_queue',
    };
  }

  async getAgronomicQueueOutcomeRecords(gardenId: string): Promise<AgronomicQueueOutcomeRecord[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('agronomic_queue_outcomes')
      .select('*')
      .eq('garden_id', gardenId)
      .order('completed_at', { ascending: false });

    if (error) {
      throw this.buildCloudReadError(
        'getAgronomicQueueOutcomeRecords',
        'Impossibile leggere gli outcome della coda agronomica.',
        error
      );
    }

    return (data || []).map((record) => this.mapAgronomicQueueOutcomeRecordFromDb(record));
  }

  async upsertAgronomicQueueOutcomeRecord(
    record: AgronomicQueueOutcomeRecord
  ): Promise<AgronomicQueueOutcomeRecord> {
    const client = this.ensureClient();
    const dbRecord = await this.mapAgronomicQueueOutcomeRecordToDb(record);
    const { data, error } = await client
      .from('agronomic_queue_outcomes')
      .upsert(dbRecord)
      .select('*')
      .single();

    if (error) {
      throw this.buildCloudPersistenceError(
        'upsertAgronomicQueueOutcomeRecord',
        'Impossibile salvare outcome della coda agronomica.',
        error
      );
    }

    return this.mapAgronomicQueueOutcomeRecordFromDb(data);
  }

  // Gardens
  async getGardens(options?: { includeArchived?: boolean }): Promise<Garden[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('gardens')
      .select('*,garden_obstacles(*)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return this.mapGardensFromDB(data || []).filter(g => options?.includeArchived || !g.archivedAt);
  }

  async getGarden(id: string): Promise<Garden | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('gardens')
      .select('*,garden_obstacles(*)')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return data.archived_at ? null : this.mapGardenFromDB(data);
  }

  async createGarden(garden: Omit<Garden, 'id' | 'createdAt'>): Promise<Garden> {
    const client = this.ensureClient();

    // Get user ID - either from auth or from bypass mode
    let userId: string;

    // Check if bypass auth is active
    const isBypass = typeof process !== 'undefined' && process.env.NEXT_PUBLIC_BYPASS_AUTH === 'true';

    if (isBypass) {
      // In bypass mode, use hardcoded dev user ID
      // This is the first user in the local Supabase database
      userId = '1ad30bb6-0394-49ef-8d92-660a6938e670';
      console.log('🔓 Bypass mode: using dev user ID:', userId);
    } else {
      // Normal auth flow
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (authError) {
        console.error('Auth error in createGarden:', authError);
        throw new Error('Authentication error. Please log in again.');
      }

      if (!user) {
        console.error('No user found in createGarden');
        throw new Error('User not authenticated. Please log in to sync your data, or the app will use local storage automatically.');
      }

      userId = user.id;
    }

    console.log('Creating garden for user:', userId, 'Garden name:', garden.name);

    // Skip profile check in bypass mode (RLS policies would block it anyway)
    if (!isBypass) {
      // Ensure profile exists before creating garden - use maybeSingle() to avoid 406 error
      const { data: profile, error: profileCheckError } = await client
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle();

      if (profileCheckError) {
        console.error('Error checking profile:', profileCheckError);
        // Continue anyway - we'll try to create profile
      }

      if (!profile) {
        console.log('Profile not found, ensuring profile exists for user:', userId);
        // Use upsert to handle race conditions and existing profiles
        const { error: profileError } = await client
          .from('profiles')
          .upsert({
            id: userId,
            tier: 'PRO',
            ai_credits_total: 200,
            ai_credits_used: 0,
          }, {
            onConflict: 'id',
            ignoreDuplicates: false
          });

        if (profileError) {
          console.error('Error upserting profile before garden creation:', profileError);
          throw new Error(`Failed to ensure user profile exists: ${profileError.message}`);
        } else {
          console.log('Profile ensured for user:', userId);
        }
      } else {
        console.log('Profile exists for user:', userId);
      }
    } else {
      console.log('🔓 Bypass mode: skipping profile check (assuming profile exists)');
    }

    const dbGarden = this.mapGardenToDB(garden);

    // Ensure required fields are present
    if (!dbGarden.name) {
      throw new Error('Garden name is required');
    }

    console.log('Inserting garden into database:', {
      name: dbGarden.name,
      user_id: userId,
      size_sq_meters: dbGarden.size_sq_meters ?? 0,
      garden_type: dbGarden.garden_type
    });

    const { data, error } = await client
      .from('gardens')
      .insert({
        ...dbGarden,
        user_id: userId,
        size_sq_meters: dbGarden.size_sq_meters ?? 0,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating garden:', error);
      console.error('Garden data attempted:', { ...dbGarden, user_id: userId });
      console.error('Error details:', {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint
      });
      throw new Error(`Failed to create garden: ${error.message}`);
    }

    console.log('Garden created successfully:', data.id);

    // Salva strutture (filari, cassoni, vasche) se presenti
    if (garden.structureConfig) {
      console.log('Saving structures for garden:', data.id);

      // Salva filari
      if (garden.structureConfig.rows && garden.structureConfig.rows.length > 0) {
        const rowsToInsert = garden.structureConfig.rows.map((row, index) => ({
          garden_id: data.id,
          name: row.name || `Filare ${index + 1}`,
          row_number: index + 1,
          length_meters: row.length ? Number(row.length) : 0,
          distance_from_previous_row: row.distance ? Number(row.distance) : null,
          plant_spacing: row.plantSpacing ? Number(row.plantSpacing) : null,
          is_active: true
        }));

        console.log('Attempting to insert field rows:', {
          count: rowsToInsert.length,
          gardenId: data.id,
          sample: rowsToInsert[0]
        });

        const { data: insertedRows, error: rowsError } = await client
          .from('field_rows')
          .insert(rowsToInsert)
          .select();

        if (rowsError) {
          console.error('Error saving field rows:', {
            error: rowsError,
            code: rowsError.code,
            message: rowsError.message,
            details: rowsError.details,
            hint: rowsError.hint
          });
        } else {
          console.log(`Saved ${insertedRows?.length || 0} field rows successfully`);
        }
      }

      // Salva zone (cassoni, vasche, letti rialzati)
      const zonesToInsert: any[] = [];

      if (garden.structureConfig.beds && garden.structureConfig.beds.length > 0) {
        garden.structureConfig.beds.forEach((bed, index) => {
          zonesToInsert.push({
            garden_id: data.id,
            name: bed.name || `Cassone ${index + 1}`,
            size_sq_meters: (bed.length || 1) * (bed.width || 1),
            length_meters: bed.length,
            width_meters: bed.width,
            crop_type: 'mixed'
          });
        });
      }

      if (garden.structureConfig.pots && garden.structureConfig.pots.length > 0) {
        garden.structureConfig.pots.forEach((pot, index) => {
          zonesToInsert.push({
            garden_id: data.id,
            name: pot.name || `Vasca ${index + 1}`,
            size_sq_meters: (pot.length || 1) * (pot.width || 1),
            length_meters: pot.length,
            width_meters: pot.width,
            crop_type: 'aquatic'
          });
        });
      }

      if (zonesToInsert.length > 0) {
        const { error: zonesError } = await client
          .from('garden_zones')
          .insert(zonesToInsert);

        if (zonesError) {
          console.error('Error saving garden zones:', zonesError);
        } else {
          console.log(`Saved ${zonesToInsert.length} garden zones`);
        }
      }
    }

    return garden.obstacles?.length ? (await this.getGarden(data.id)) ?? this.mapGardenFromDB(data) : this.mapGardenFromDB(data);
  }

  async updateGarden(id: string, updates: Partial<Garden>): Promise<Garden> {
    const client = this.ensureClient();
    const dbUpdates = this.mapGardenToDB(updates as Garden);
    
    // Se non ci sono campi da aggiornare nel DB, ritorna il garden corrente
    if (Object.keys(dbUpdates).length === 0) {
      console.warn('updateGarden: No DB fields to update, fetching current garden');
      const { data, error } = await client
        .from('gardens')
        .select('*,garden_obstacles(*)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return this.mapGardenFromDB(data);
    }
    
    const { data, error } = await client
      .from('gardens')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return (await this.getGarden(id)) ?? this.mapGardenFromDB(data);
  }

  async archiveGarden(id: string): Promise<void> {
    const { error } = await this.ensureClient().rpc('archive_garden', { p_garden_id: id });
    if (error) throw error;
  }

  async deleteGarden(id: string): Promise<void> {
    await this.archiveGarden(id);
  }

  // Tasks
  async getTasks(gardenId?: string): Promise<GardenTask[]> {
    const client = this.ensureClient();
    let query = client.from('garden_tasks').select('*');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query.order('date', { ascending: false });
    if (error) throw error;
    return this.mapTasksFromDB(data || []);
  }

  async getTask(id: string): Promise<GardenTask | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_tasks')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapTaskFromDB(data);
  }

  async createTask(task: Omit<GardenTask, 'id'>): Promise<GardenTask> {
    const client = this.ensureClient();
    const dbTask = this.mapTaskToDB(task);
    const { data, error } = await client
      .from('garden_tasks')
      .insert(dbTask)
      .select()
      .single();

    if (error) throw error;
    const createdTask = this.mapTaskFromDB(data);

    // Invia notifica solo per task manuali (non suggeriti)
    if (!task.isSuggested) {
      try {
        const { data: { user } } = await client.auth.getUser();
        if (user?.email) {
          const { data: garden } = await client
            .from('gardens')
            .select('user_id')
            .eq('id', createdTask.gardenId)
            .single();

          if (garden) {
            await sendNotification({
              userId: garden.user_id,
              userEmail: user.email,
              type: 'task_created',
              subject: `📝 Nuovo task creato: ${createdTask.plantName}`,
              templateData: {
                taskId: createdTask.id,
                plantName: createdTask.plantName,
                taskType: createdTask.taskType,
                date: createdTask.date,
              },
            }, client).catch(err => {
              console.error('Error sending task created notification:', err);
            });
          }
        }
      } catch (err) {
        // Non bloccare operazione se notifica fallisce
        console.error('Error sending notification:', err);
      }
    }

    return createdTask;
  }

  async updateTask(id: string, updates: Partial<GardenTask>): Promise<GardenTask> {
    const client = this.ensureClient();

    // Ottieni task corrente per verificare se viene completato
    const { data: currentTask } = await client
      .from('garden_tasks')
      .select('*')
      .eq('id', id)
      .single();

    const dbUpdates = this.mapTaskToDB(updates as GardenTask);
    const { data, error } = await client
      .from('garden_tasks')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    const updatedTask = this.mapTaskFromDB(data);

    // Invia notifica se task è stato completato
    if (updates.completed === true && currentTask && !currentTask.completed) {
      try {
        const { data: { user } } = await client.auth.getUser();
        if (user?.email) {
          const { data: garden } = await client
            .from('gardens')
            .select('user_id')
            .eq('id', updatedTask.gardenId)
            .single();

          if (garden) {
            const notification = createTaskCompletedNotification(
              garden.user_id,
              user.email,
              {
                id: updatedTask.id,
                plant_name: updatedTask.plantName,
                task_type: updatedTask.taskType,
                date: updatedTask.date,
              }
            );
            await sendNotification(notification, client).catch(err => {
              console.error('Error sending task completed notification:', err);
            });
          }
        }
      } catch (err) {
        // Non bloccare operazione se notifica fallisce
        console.error('Error sending notification:', err);
      }
    }

    return updatedTask;
  }

  async deleteTask(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('garden_tasks')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async archiveTask(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.rpc('archive_completed_garden_task', {
      target_task_id: id,
    });
    if (error) throw error;
  }

  // Smart Devices
  async getDevices(gardenId?: string): Promise<SmartDevice[]> {
    if (!this.client) {
      const devices = this.getLocalStoredDevices();
      return gardenId ? devices.filter(device => device.gardenId === gardenId) : devices;
    }

    try {
      const client = this.ensureClient();
      const { data: { user } } = await client.auth.getUser();

      if (!user) {
        throw this.buildCloudReadError(
          'getDevices',
          'Lettura cloud non disponibile: sessione Supabase non valida per i device smart.'
        );
      }

      let query = client.from('smart_devices').select('*');
      if (gardenId) {
        query = query.eq('garden_id', gardenId);
      }

      const { data, error } = await query.order('created_at', { ascending: false });
      if (error || !data) {
        throw this.buildCloudReadError(
          'getDevices',
          'Lettura cloud fallita: impossibile caricare i device smart da Supabase.',
          error ?? undefined
        );
      }

      return data.map(device => mapSmartDeviceFromDb(device));
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error;
      }

      throw this.buildCloudReadError(
        'getDevices',
        'Lettura cloud fallita durante il caricamento dei device smart.',
        error
      );
    }
  }

  async getDevice(id: string): Promise<SmartDevice | null> {
    const devices = await this.getDevices();
    return devices.find(d => d.id === id) || null;
  }

  async createDevice(device: Omit<SmartDevice, 'id' | 'lastUpdate'>): Promise<SmartDevice> {
    const normalizedDevice = validateSmartDeviceScope(device, { requireScope: true })

    if (this.client) {
      try {
        const client = this.ensureClient();
        const { data: { user } } = await client.auth.getUser();

        if (!user) {
          throw this.buildCloudPersistenceError(
            'createDevice',
            'Persistenza cloud non disponibile: sessione Supabase non valida. Il dispositivo non e stato salvato.'
          );
        }

        const { data, error } = await client
          .from('smart_devices')
          .insert({
            ...mapSmartDeviceToDb({
              ...normalizedDevice,
              lastUpdate: new Date().toISOString(),
            }),
            user_id: user.id,
          })
          .select()
          .single();

        if (!error && data) {
          return mapSmartDeviceFromDb(data);
        }

        throw this.buildCloudPersistenceError(
          'createDevice',
          'Persistenza cloud fallita: il dispositivo non e stato salvato su Supabase.',
          error ?? undefined
        );
      } catch (error) {
        if (error instanceof StoragePersistenceError) {
          throw error;
        }

        throw this.buildCloudPersistenceError(
          'createDevice',
          'Persistenza cloud fallita durante il salvataggio del dispositivo.',
          error
        );
      }
    }

    const newDevice: SmartDevice = {
      ...normalizedDevice,
      id: crypto.randomUUID(),
      lastUpdate: new Date().toISOString(),
    };
    const devices = this.getLocalStoredDevices();
    devices.push(newDevice);
    this.saveLocalStoredDevices(devices);
    return newDevice;
  }

  async updateDevice(id: string, updates: Partial<SmartDevice>): Promise<SmartDevice> {
    if (this.client) {
      try {
        const client = this.ensureClient();
        const { data: { user } } = await client.auth.getUser();

        if (!user) {
          throw this.buildCloudPersistenceError(
            'updateDevice',
            'Persistenza cloud non disponibile: sessione Supabase non valida. Le modifiche non sono state salvate.'
          );
        }

        const { data: existingDevice, error: existingError } = await client
          .from('smart_devices')
          .select('*')
          .eq('id', id)
          .single();

        if (existingError || !existingDevice) {
          throw this.buildCloudPersistenceError(
            'updateDevice',
            'Persistenza cloud fallita: dispositivo non trovato su Supabase.',
            existingError ?? undefined
          );
        }

        const currentDevice = mapSmartDeviceFromDb(existingDevice)
        const mergedDevice = normalizeSmartDeviceScope({
          ...currentDevice,
          ...updates,
          lastUpdate: new Date().toISOString(),
        })
        const shouldRequireScope = hasAgronomicScope(currentDevice) || touchesAgronomicScope(updates)
        const validatedDevice = validateSmartDeviceScope(mergedDevice, { requireScope: shouldRequireScope }) as SmartDevice

        const { data, error } = await client
          .from('smart_devices')
          .update(mapSmartDeviceToDb(validatedDevice))
          .eq('id', id)
          .select()
          .single();

        if (!error && data) {
          return mapSmartDeviceFromDb(data);
        }

        throw this.buildCloudPersistenceError(
          'updateDevice',
          'Persistenza cloud fallita: le modifiche del device non sono state salvate su Supabase.',
          error ?? undefined
        );
      } catch (error) {
        if (error instanceof StoragePersistenceError) {
          throw error;
        }

        throw this.buildCloudPersistenceError(
          'updateDevice',
          'Persistenza cloud fallita durante l aggiornamento del dispositivo.',
          error
        );
      }
    }

    const devices = this.getLocalStoredDevices();
    const index = devices.findIndex(d => d.id === id);
    if (index === -1) throw new Error(`Device with id ${id} not found`);
    const currentDevice = normalizeSmartDeviceScope(devices[index])
    const mergedDevice = normalizeSmartDeviceScope({
      ...currentDevice,
      ...updates,
      lastUpdate: new Date().toISOString(),
    })
    const shouldRequireScope = hasAgronomicScope(currentDevice) || touchesAgronomicScope(updates)
    devices[index] = validateSmartDeviceScope(mergedDevice, { requireScope: shouldRequireScope }) as SmartDevice
    this.saveLocalStoredDevices(devices);
    return devices[index];
  }

  async deleteDevice(id: string): Promise<void> {
    if (this.client) {
      try {
        const client = this.ensureClient();
        const { data: { user } } = await client.auth.getUser();

        if (!user) {
          throw this.buildCloudPersistenceError(
            'deleteDevice',
            'Persistenza cloud non disponibile: sessione Supabase non valida. Il device non e stato eliminato.'
          );
        }

        const { error } = await client
          .from('smart_devices')
          .delete()
          .eq('id', id);

        if (!error) {
          return;
        }

        throw this.buildCloudPersistenceError(
          'deleteDevice',
          'Persistenza cloud fallita: il device non e stato eliminato su Supabase.',
          error
        );
      } catch (error) {
        if (error instanceof StoragePersistenceError) {
          throw error;
        }

        throw this.buildCloudPersistenceError(
          'deleteDevice',
          'Persistenza cloud fallita durante l eliminazione del device.',
          error
        );
      }
    }

    const devices = this.getLocalStoredDevices();
    const filtered = devices.filter(d => d.id !== id);
    this.saveLocalStoredDevices(filtered);
  }

  async getSmartDeviceAutomationLogs(gardenId?: string, deviceId?: string): Promise<SmartDeviceAutomationLog[]> {
    if (!this.client) {
      const logs = this.getLocalStoredAutomationLogs();
      return logs.filter(log => {
        if (gardenId && log.gardenId !== gardenId) return false;
        if (deviceId && log.deviceId !== deviceId) return false;
        return true;
      });
    }

    try {
      const client = this.ensureClient();
      const { data: { user } } = await client.auth.getUser();

      if (!user) {
        throw this.buildCloudReadError(
          'getSmartDeviceAutomationLogs',
          'Lettura cloud non disponibile: sessione Supabase non valida per i log automazione.'
        );
      }

      let query = client
        .from('smart_device_automation_logs')
        .select('*')
        .order('event_at', { ascending: false })
        .limit(300);

      if (gardenId) {
        query = query.eq('garden_id', gardenId);
      }

      if (deviceId) {
        query = query.eq('device_id', deviceId);
      }

      const { data, error } = await query;
      if (error || !data) {
        throw this.buildCloudReadError(
          'getSmartDeviceAutomationLogs',
          'Lettura cloud fallita: impossibile caricare i log di automazione da Supabase.',
          error ?? undefined
        );
      }

      return data.map(log => mapSmartDeviceAutomationLogFromDb(log));
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error;
      }

      throw this.buildCloudReadError(
        'getSmartDeviceAutomationLogs',
        'Lettura cloud fallita durante il caricamento dei log automazione.',
        error
      );
    }
  }

  async createSmartDeviceAutomationLog(
    log: Omit<SmartDeviceAutomationLog, 'id' | 'createdAt'>
  ): Promise<SmartDeviceAutomationLog> {
    if (this.client) {
      try {
        const client = this.ensureClient();
        const { data: { user } } = await client.auth.getUser();

        if (!user) {
          throw this.buildCloudPersistenceError(
            'createSmartDeviceAutomationLog',
            'Persistenza cloud non disponibile: sessione Supabase non valida. Il log automazione non e stato salvato.'
          );
        }

        const { data, error } = await client
          .from('smart_device_automation_logs')
          .insert({
            ...mapSmartDeviceAutomationLogToDb({
              ...log,
              createdAt: new Date().toISOString(),
            }),
            user_id: user.id,
          })
          .select()
          .single();

        if (!error && data) {
          return mapSmartDeviceAutomationLogFromDb(data);
        }

        throw this.buildCloudPersistenceError(
          'createSmartDeviceAutomationLog',
          'Persistenza cloud fallita: il log di automazione non e stato salvato su Supabase.',
          error ?? undefined
        );
      } catch (error) {
        if (error instanceof StoragePersistenceError) {
          throw error;
        }

        throw this.buildCloudPersistenceError(
          'createSmartDeviceAutomationLog',
          'Persistenza cloud fallita durante il salvataggio del log automazione.',
          error
        );
      }
    }

    const newLog: SmartDeviceAutomationLog = {
      ...log,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    const logs = this.getLocalStoredAutomationLogs();
    logs.unshift(newLog);
    this.saveLocalStoredAutomationLogs(logs.slice(0, 500));
    return newLog;
  }

  async getPhenologyObservations(
    gardenId: string,
    options?: {
      cropContextId?: PhenologyObservation['cropContextId']
      scopeType?: PhenologyObservation['scopeType']
      scopeId?: string
      zoneId?: string
      fieldRowId?: string
      treeId?: string
      plantId?: string
      limit?: number
    }
  ): Promise<PhenologyObservation[]> {
    if (!this.client) {
      return []
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()

      if (!user) {
        return []
      }

      let query = client
        .from('phenology_observations')
        .select('*')
        .eq('garden_id', gardenId)
        .order('observed_at', { ascending: false })

      if (options?.cropContextId) {
        query = query.eq('crop_context_id', options.cropContextId)
      }

      if (options?.scopeType) {
        query = query.eq('scope_type', options.scopeType)
      }

      if (options?.scopeId) {
        query = query.eq('scope_id', options.scopeId)
      }

      if (options?.zoneId) {
        query = query.eq('zone_id', options.zoneId)
      }

      if (options?.fieldRowId) {
        query = query.eq('field_row_id', options.fieldRowId)
      }

      if (options?.treeId) {
        query = query.eq('tree_id', options.treeId)
      }

      if (options?.plantId) {
        query = query.eq('plant_id', options.plantId)
      }

      if (typeof options?.limit === 'number') {
        query = query.limit(options.limit)
      }

      const { data, error } = await query
      if (!error && data) {
        return data.map(observation => mapPhenologyObservationFromDb(observation))
      }

      if (error) {
        console.warn('Phenology observations table unavailable, fallback a lista vuota:', error.message)
      }
    } catch (error) {
      console.warn('Phenology observations fallback vuoto:', error)
    }

    return []
  }

  async createPhenologyObservation(
    observation: Omit<PhenologyObservation, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PhenologyObservation> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'createPhenologyObservation',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per le osservazioni fenologiche.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()

      if (!user) {
        throw this.buildCloudPersistenceError(
          'createPhenologyObservation',
          'Persistenza cloud non disponibile: sessione Supabase non valida. L osservazione fenologica non e stata salvata.'
        )
      }

      const now = new Date().toISOString()
      const { data, error } = await client
        .from('phenology_observations')
        .insert({
          ...mapPhenologyObservationToDb({
            ...observation,
            createdAt: now,
            updatedAt: now,
          }),
          user_id: user.id,
        })
        .select()
        .single()

      if (!error && data) {
        return mapPhenologyObservationFromDb(data)
      }

      throw this.buildCloudPersistenceError(
        'createPhenologyObservation',
        'Persistenza cloud fallita: l osservazione fenologica non e stata salvata su Supabase.',
        error ?? undefined
      )
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'createPhenologyObservation',
        'Persistenza cloud fallita durante il salvataggio dell osservazione fenologica.',
        error
      )
    }
  }

  async getQualityResults(
    gardenId: string,
    options?: {
      cropContextId?: QualityResult['cropContextId']
      scopeType?: QualityResult['scopeType']
      scopeId?: string
      zoneId?: string
      fieldRowId?: string
      treeId?: string
      plantId?: string
      harvestLogId?: string
      lotCode?: string
      limit?: number
    }
  ): Promise<QualityResult[]> {
    if (!this.client) {
      return []
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()

      if (!user) {
        return []
      }

      let query = client
        .from('quality_results')
        .select('*')
        .eq('garden_id', gardenId)
        .order('recorded_at', { ascending: false })

      if (options?.cropContextId) query = query.eq('crop_context_id', options.cropContextId)
      if (options?.scopeType) query = query.eq('scope_type', options.scopeType)
      if (options?.scopeId) query = query.eq('scope_id', options.scopeId)
      if (options?.zoneId) query = query.eq('zone_id', options.zoneId)
      if (options?.fieldRowId) query = query.eq('field_row_id', options.fieldRowId)
      if (options?.treeId) query = query.eq('tree_id', options.treeId)
      if (options?.plantId) query = query.eq('plant_id', options.plantId)
      if (options?.harvestLogId) query = query.eq('harvest_log_id', options.harvestLogId)
      if (options?.lotCode) query = query.eq('lot_code', options.lotCode)
      if (typeof options?.limit === 'number') query = query.limit(options.limit)

      const { data, error } = await query
      if (!error && data) {
        return data.map((result) => mapQualityResultFromDb(result))
      }

      if (error) {
        console.warn('Quality results table unavailable, fallback a lista vuota:', error.message)
      }
    } catch (error) {
      console.warn('Quality results fallback vuoto:', error)
    }

    return []
  }

  async createQualityResult(
    result: Omit<QualityResult, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<QualityResult> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'createQualityResult',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per i risultati qualita.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()

      if (!user) {
        throw this.buildCloudPersistenceError(
          'createQualityResult',
          'Persistenza cloud non disponibile: sessione Supabase non valida. Il risultato qualita non e stato salvato.'
        )
      }

      const now = new Date().toISOString()
      const { data, error } = await client
        .from('quality_results')
        .insert({
          ...mapQualityResultToDb({
            ...result,
            createdAt: now,
            updatedAt: now,
          }),
          user_id: user.id,
        })
        .select()
        .single()

      if (!error && data) {
        return mapQualityResultFromDb(data)
      }

      throw this.buildCloudPersistenceError(
        'createQualityResult',
        'Persistenza cloud fallita: il risultato qualita non e stato salvato su Supabase.',
        error ?? undefined
      )
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'createQualityResult',
        'Persistenza cloud fallita durante il salvataggio del risultato qualita.',
        error
      )
    }
  }

  async updateQualityResult(
    id: string,
    updates: Partial<QualityResult>
  ): Promise<QualityResult> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'updateQualityResult',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per aggiornare il risultato qualita.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()

      if (!user) {
        throw this.buildCloudPersistenceError(
          'updateQualityResult',
          'Persistenza cloud non disponibile: sessione Supabase non valida. Il risultato qualita non e stato aggiornato.'
        )
      }

      const { data, error } = await client
        .from('quality_results')
        .update(mapQualityResultToDb({
          ...updates,
          updatedAt: new Date().toISOString(),
        }))
        .eq('id', id)
        .select()
        .single()

      if (!error && data) {
        return mapQualityResultFromDb(data)
      }

      throw this.buildCloudPersistenceError(
        'updateQualityResult',
        'Persistenza cloud fallita: il risultato qualita non e stato aggiornato su Supabase.',
        error ?? undefined
      )
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'updateQualityResult',
        'Persistenza cloud fallita durante l aggiornamento del risultato qualita.',
        error
      )
    }
  }

  async getPrescriptionMaps(gardenId: string): Promise<PrescriptionMap[]> {
    if (!this.client) {
      return []
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudReadError(
          'getPrescriptionMaps',
          'Lettura cloud non disponibile: sessione Supabase non valida per le prescription maps.'
        )
      }

      const { data: mapRows, error: mapsError } = await client
        .from('prescription_maps')
        .select('*')
        .eq('garden_id', gardenId)
        .order('generation_date', { ascending: false })

      if (mapsError || !mapRows) {
        throw this.buildCloudReadError(
          'getPrescriptionMaps',
          'Lettura cloud fallita: impossibile caricare le prescription maps da Supabase.',
          mapsError ?? undefined
        )
      }

      const mapIds = mapRows.map((row) => String(row.id))
      let zonesByMapId = new Map<string, PrescriptionZone[]>()

      if (mapIds.length > 0) {
        const { data: zoneRows, error: zonesError } = await client
          .from('prescription_zones')
          .select('*')
          .in('prescription_map_id', mapIds)
          .order('zone_number', { ascending: true })

        if (zonesError) {
          throw this.buildCloudReadError(
            'getPrescriptionMaps',
            'Lettura cloud fallita: le mappe sono presenti ma il caricamento delle zone non e riuscito.',
            zonesError
          )
        } else if (zoneRows) {
          zonesByMapId = zoneRows.reduce((acc, row) => {
            const mapId = String(row.prescription_map_id)
            if (!acc.has(mapId)) acc.set(mapId, [])
            acc.get(mapId)?.push(mapPrescriptionZoneFromDb(row))
            return acc
          }, new Map<string, PrescriptionZone[]>())
        }
      }

      return mapRows.map((row) => mapPrescriptionMapFromDb(row, zonesByMapId.get(String(row.id)) || []))
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error
      }

      throw this.buildCloudReadError(
        'getPrescriptionMaps',
        'Lettura cloud fallita durante il caricamento delle prescription maps.',
        error
      )
    }
  }

  async getPrescriptionMap(id: string): Promise<PrescriptionMap | null> {
    if (!this.client) {
      return null
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudReadError(
          'getPrescriptionMap',
          'Lettura cloud non disponibile: sessione Supabase non valida per la prescription map.'
        )
      }

      const { data: mapRow, error: mapError } = await client
        .from('prescription_maps')
        .select('*')
        .eq('id', id)
        .single()

      if (mapError || !mapRow) {
        throw this.buildCloudReadError(
          'getPrescriptionMap',
          'Lettura cloud fallita: prescription map non trovata su Supabase.',
          mapError ?? undefined
        )
      }

      const { data: zoneRows, error: zoneError } = await client
        .from('prescription_zones')
        .select('*')
        .eq('prescription_map_id', id)
        .order('zone_number', { ascending: true })

      if (zoneError) {
        throw this.buildCloudReadError(
          'getPrescriptionMap',
          'Lettura cloud fallita: impossibile caricare le zone della prescription map.',
          zoneError
        )
      }

      return mapPrescriptionMapFromDb(mapRow, (zoneRows || []).map((row) => mapPrescriptionZoneFromDb(row)))
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error
      }

      throw this.buildCloudReadError(
        'getPrescriptionMap',
        'Lettura cloud fallita durante il caricamento della prescription map.',
        error
      )
    }
  }

  async createPrescriptionMap(
    map: Omit<PrescriptionMap, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PrescriptionMap> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'createPrescriptionMap',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per le prescription maps.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'createPrescriptionMap',
          'Persistenza cloud non disponibile: sessione Supabase non valida. La prescription map non e stata salvata.'
        )
      }

      const now = new Date().toISOString()
      const mapPayload = mapPrescriptionMapToDb({
        ...map,
        generationDate: map.generationDate || now,
        createdAt: now,
        updatedAt: now,
        createdBy: user.id,
      })
      const zonePayloads = map.zones.map((zone, index) => mapPrescriptionZoneToDb({
        ...zone,
        prescriptionMapId: undefined,
        zoneNumber: zone.zoneNumber || index + 1,
        createdAt: zone.createdAt || now,
        updatedAt: zone.updatedAt || now,
      }))
      const { data: mapId, error: mapError } = await client.rpc('create_prescription_map_atomic', {
        p_map: mapPayload,
        p_zones: zonePayloads,
      })

      if (mapError || !mapId) {
        throw this.buildCloudPersistenceError(
          'createPrescriptionMap',
          'Persistenza cloud fallita: mappa e zone non sono state salvate atomicamente.',
          mapError ?? undefined
        )
      }
      const persisted = await this.getPrescriptionMap(String(mapId))
      if (!persisted) throw this.buildCloudPersistenceError('createPrescriptionMap', 'Mappa atomica non rileggibile dopo il salvataggio.')
      return persisted
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'createPrescriptionMap',
        'Persistenza cloud fallita durante il salvataggio della prescription map.',
        error
      )
    }
  }

  async updatePrescriptionMap(id: string, updates: Partial<PrescriptionMap>): Promise<PrescriptionMap> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'updatePrescriptionMap',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per aggiornare la prescription map.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'updatePrescriptionMap',
          'Persistenza cloud non disponibile: sessione Supabase non valida. La prescription map non e stata aggiornata.'
        )
      }

      const { data: mapRow, error: mapError } = await client
        .from('prescription_maps')
        .update(mapPrescriptionMapToDb({
          ...updates,
          updatedAt: new Date().toISOString(),
        }))
        .eq('id', id)
        .select()
        .single()

      if (mapError || !mapRow) {
        throw this.buildCloudPersistenceError(
          'updatePrescriptionMap',
          'Persistenza cloud fallita: la prescription map non e stata aggiornata su Supabase.',
          mapError ?? undefined
        )
      }

      if (updates.zones !== undefined) {
        if (updates.zones.length > 0) {
          const now = new Date().toISOString()
          const newZoneRows = updates.zones.map((zone, index) => ({
            ...mapPrescriptionZoneToDb({
              ...zone,
              prescriptionMapId: id,
              zoneNumber: zone.zoneNumber || index + 1,
              createdAt: zone.createdAt || now,
              updatedAt: now,
            }),
          }))

          // INSERT new zones first — if this fails, old zones are still intact
          const { data: insertedData, error: zonesError } = await client
            .from('prescription_zones')
            .insert(newZoneRows)
            .select('id')

          if (zonesError) {
            throw this.buildCloudPersistenceError(
              'updatePrescriptionMap',
              'Persistenza cloud fallita: la prescription map e stata aggiornata ma il refresh delle zone non e riuscito.',
              zonesError
            )
          }

          // DELETE old zones only after INSERT succeeded
          const newIds = (insertedData ?? []).map((z: { id: string }) => z.id)
          if (newIds.length > 0) {
            await client
              .from('prescription_zones')
              .delete()
              .eq('prescription_map_id', id)
              .not('id', 'in', `(${newIds.join(',')})`)
          }
        } else {
          // zones is explicitly an empty array: remove all zones
          await client.from('prescription_zones').delete().eq('prescription_map_id', id)
        }
      }

      const finalZones = updates.zones
        ? updates.zones.map((zone) => ({
            ...zone,
            prescriptionMapId: id,
          }))
        : (await this.getPrescriptionMap(id))?.zones || []

      return mapPrescriptionMapFromDb(mapRow, finalZones)
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'updatePrescriptionMap',
        'Persistenza cloud fallita durante l aggiornamento della prescription map.',
        error
      )
    }
  }

  async deletePrescriptionMap(id: string): Promise<void> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'deletePrescriptionMap',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per eliminare la prescription map.'
      )
    }

    try {
      const client = this.ensureClient()
      const { error } = await client
        .from('prescription_maps')
        .delete()
        .eq('id', id)

      if (error) {
        throw this.buildCloudPersistenceError(
          'deletePrescriptionMap',
          'Persistenza cloud fallita: la prescription map non e stata eliminata su Supabase.',
          error
        )
      }
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'deletePrescriptionMap',
        'Persistenza cloud fallita durante l eliminazione della prescription map.',
        error
      )
    }
  }

  async getPrescriptionExecutionRecords(
    prescriptionMapId: string,
    options?: {
      prescriptionZoneId?: string
      executionStatus?: PrescriptionExecutionRecord['executionStatus']
      limit?: number
    }
  ): Promise<PrescriptionExecutionRecord[]> {
    if (!this.client) {
      return []
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudReadError(
          'getPrescriptionExecutionRecords',
          'Lettura cloud non disponibile: sessione Supabase non valida per le esecuzioni prescrittive.'
        )
      }

      let query = client
        .from('variable_rate_applications')
        .select('*')
        .eq('prescription_map_id', prescriptionMapId)
        .order('application_date', { ascending: false })

      if (options?.prescriptionZoneId) {
        query = query.eq('prescription_zone_id', options.prescriptionZoneId)
      }

      if (options?.executionStatus) {
        query = query.eq('execution_status', options.executionStatus)
      }

      if (typeof options?.limit === 'number') {
        query = query.limit(options.limit)
      }

      const { data, error } = await query

      if (error || !data) {
        throw this.buildCloudReadError(
          'getPrescriptionExecutionRecords',
          'Lettura cloud fallita: impossibile caricare le esecuzioni prescrittive da Supabase.',
          error ?? undefined
        )
      }

      return data.map((row) => mapPrescriptionExecutionFromDb(row))
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error
      }

      throw this.buildCloudReadError(
        'getPrescriptionExecutionRecords',
        'Lettura cloud fallita durante il caricamento delle esecuzioni prescrittive.',
        error
      )
    }
  }

  async createPrescriptionExecutionRecord(
    record: Omit<PrescriptionExecutionRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PrescriptionExecutionRecord> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'createPrescriptionExecutionRecord',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per le esecuzioni prescrittive.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'createPrescriptionExecutionRecord',
          'Persistenza cloud non disponibile: sessione Supabase non valida. L esecuzione prescrittiva non e stata salvata.'
        )
      }

      const now = new Date().toISOString()
      const { data, error } = await client
        .from('variable_rate_applications')
        .insert({
          ...mapPrescriptionExecutionToDb({
            ...record,
            createdAt: now,
            updatedAt: now,
          }),
        })
        .select()
        .single()

      if (!error && data) {
        return mapPrescriptionExecutionFromDb(data)
      }

      throw this.buildCloudPersistenceError(
        'createPrescriptionExecutionRecord',
        'Persistenza cloud fallita: l esecuzione prescrittiva non e stata salvata su Supabase.',
        error ?? undefined
      )
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'createPrescriptionExecutionRecord',
        'Persistenza cloud fallita durante il salvataggio dell esecuzione prescrittiva.',
        error
      )
    }
  }

  async updatePrescriptionExecutionRecord(
    id: string,
    updates: Partial<PrescriptionExecutionRecord>
  ): Promise<PrescriptionExecutionRecord> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'updatePrescriptionExecutionRecord',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per aggiornare l esecuzione prescrittiva.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'updatePrescriptionExecutionRecord',
          'Persistenza cloud non disponibile: sessione Supabase non valida. L esecuzione prescrittiva non e stata aggiornata.'
        )
      }

      const { data, error } = await client
        .from('variable_rate_applications')
        .update(mapPrescriptionExecutionToDb({
          ...updates,
          updatedAt: new Date().toISOString(),
        }))
        .eq('id', id)
        .select()
        .single()

      if (!error && data) {
        return mapPrescriptionExecutionFromDb(data)
      }

      throw this.buildCloudPersistenceError(
        'updatePrescriptionExecutionRecord',
        'Persistenza cloud fallita: l esecuzione prescrittiva non e stata aggiornata su Supabase.',
        error ?? undefined
      )
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'updatePrescriptionExecutionRecord',
        'Persistenza cloud fallita durante l aggiornamento dell esecuzione prescrittiva.',
        error
      )
    }
  }

  async getPrescriptionMapExportRecords(
    prescriptionMapId: string,
    options?: {
      format?: PrescriptionMapExportRecord['format']
      status?: PrescriptionMapExportRecord['status']
      limit?: number
    }
  ): Promise<PrescriptionMapExportRecord[]> {
    if (!this.client) {
      return []
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudReadError(
          'getPrescriptionMapExportRecords',
          'Lettura cloud non disponibile: sessione Supabase non valida per gli export prescrittivi.'
        )
      }

      let query = client
        .from('prescription_map_exports')
        .select('*')
        .eq('prescription_map_id', prescriptionMapId)
        .order('created_at', { ascending: false })

      if (options?.format) {
        query = query.eq('export_format', options.format)
      }

      if (options?.status) {
        query = query.eq('field_status', options.status)
      }

      if (typeof options?.limit === 'number') {
        query = query.limit(options.limit)
      }

      const { data, error } = await query
      if (error || !data) {
        throw this.buildCloudReadError(
          'getPrescriptionMapExportRecords',
          'Lettura cloud fallita: impossibile caricare gli export della prescription map.',
          error ?? undefined
        )
      }

      return data.map((row) => mapPrescriptionMapExportRecordFromDb(row))
    } catch (error) {
      if (error instanceof StorageReadError) {
        throw error
      }

      throw this.buildCloudReadError(
        'getPrescriptionMapExportRecords',
        'Lettura cloud fallita durante il caricamento degli export prescrittivi.',
        error
      )
    }
  }

  async createPrescriptionMapExportRecord(
    record: Omit<PrescriptionMapExportRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PrescriptionMapExportRecord> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'createPrescriptionMapExportRecord',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per gli export prescrittivi.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'createPrescriptionMapExportRecord',
          'Persistenza cloud non disponibile: sessione Supabase non valida. L export prescrittivo non e stato salvato.'
        )
      }

      const now = new Date().toISOString()
      const { data, error } = await client
        .from('prescription_map_exports')
        .insert(mapPrescriptionMapExportRecordToDb({
          ...record,
          createdAt: now,
          updatedAt: now,
        }))
        .select()
        .single()

      if (error || !data) {
        throw this.buildCloudPersistenceError(
          'createPrescriptionMapExportRecord',
          'Persistenza cloud fallita: l export prescrittivo non e stato salvato su Supabase.',
          error ?? undefined
        )
      }

      await client
        .from('prescription_maps')
        .update({
          last_exported_at: record.exportedAt,
        })
        .eq('id', record.prescriptionMapId)

      return mapPrescriptionMapExportRecordFromDb(data)
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'createPrescriptionMapExportRecord',
        'Persistenza cloud fallita durante il salvataggio dell export prescrittivo.',
        error
      )
    }
  }

  async updatePrescriptionMapExportRecord(
    id: string,
    updates: Partial<PrescriptionMapExportRecord>
  ): Promise<PrescriptionMapExportRecord> {
    if (!this.client) {
      throw this.buildCloudPersistenceError(
        'updatePrescriptionMapExportRecord',
        'Persistenza cloud non disponibile: nessun client Supabase attivo per aggiornare l export prescrittivo.'
      )
    }

    try {
      const client = this.ensureClient()
      const { data: { user } } = await client.auth.getUser()
      if (!user) {
        throw this.buildCloudPersistenceError(
          'updatePrescriptionMapExportRecord',
          'Persistenza cloud non disponibile: sessione Supabase non valida. L export prescrittivo non e stato aggiornato.'
        )
      }

      const { data, error } = await client
        .from('prescription_map_exports')
        .update(mapPrescriptionMapExportRecordToDb({
          ...updates,
          updatedAt: new Date().toISOString(),
        }))
        .eq('id', id)
        .select()
        .single()

      if (error || !data) {
        throw this.buildCloudPersistenceError(
          'updatePrescriptionMapExportRecord',
          'Persistenza cloud fallita: l export prescrittivo non e stato aggiornato su Supabase.',
          error ?? undefined
        )
      }

      return mapPrescriptionMapExportRecordFromDb(data)
    } catch (error) {
      if (error instanceof StoragePersistenceError) {
        throw error
      }

      throw this.buildCloudPersistenceError(
        'updatePrescriptionMapExportRecord',
        'Persistenza cloud fallita durante l aggiornamento dell export prescrittivo.',
        error
      )
    }
  }

  private applyCommonOperationalLedgerProjectionFilters(query: any, filters?: OperationalLedgerProjectionFilters) {
    let nextQuery = query;
    if (filters?.gardenId) nextQuery = nextQuery.eq('garden_id', filters.gardenId);
    if (filters?.taskId) nextQuery = nextQuery.eq('task_id', filters.taskId);
    if (filters?.from) nextQuery = nextQuery.gte('created_at', filters.from);
    if (filters?.to) nextQuery = nextQuery.lte('created_at', filters.to);
    if (typeof filters?.limit === 'number') nextQuery = nextQuery.limit(filters.limit);
    return nextQuery;
  }

  private mapOperationOutcomeProjectionFromDb(db: any): AgronomicOperationOutcomeProjection {
    return {
      projectionId: db.projection_id,
      projectionSource: db.projection_source,
      userId: db.user_id,
      gardenId: db.garden_id,
      taskId: db.task_id,
      queueItemId: db.queue_item_id,
      decisionLedgerId: db.decision_ledger_id,
      decisionSource: db.decision_source,
      decisionFocus: db.decision_focus,
      plannedTaskType: db.planned_task_type,
      plannedPlantName: db.planned_plant_name,
      plannedDate: db.planned_date,
      taskCompleted: db.task_completed,
      taskCompletedAt: db.task_completed_at,
      outcomeCompletedAt: db.outcome_completed_at,
      outcomeTaskType: db.outcome_task_type,
      outcomePlantName: db.outcome_plant_name,
      operationSuccess: db.operation_success,
      evidenceStatus: db.evidence_status,
      executionVerified: db.execution_verified,
      measuredOutcomeRecorded: db.measured_outcome_recorded,
      executionEvidenceKind: db.execution_evidence_kind,
      executionEvidenceLogId: db.execution_evidence_log_id,
      measurementEvidenceKind: db.measurement_evidence_kind,
      measurementEvidenceRecordId: db.measurement_evidence_record_id,
      agronomicOutcomeStatus: db.agronomic_outcome_status,
      zoneId: db.zone_id,
      fieldRowId: db.field_row_id,
      treeId: db.tree_id,
      plantId: db.plant_id,
      operationSourceTable: db.operation_source_table,
      operationSourceId: db.operation_source_id,
      operationKind: db.operation_kind,
      operationCategory: db.operation_category,
      operationDate: db.operation_date,
      operationTimestamp: db.operation_timestamp,
      operationQuantity: db.operation_quantity === null || db.operation_quantity === undefined ? null : Number(db.operation_quantity),
      operationUnit: db.operation_unit,
      operationProductName: db.operation_product_name,
      hasMeasuredResult: db.has_measured_result,
      resultClass: db.result_class,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  async getAgronomicOperationOutcomeProjection(
    filters?: OperationalLedgerProjectionFilters
  ): Promise<AgronomicOperationOutcomeProjection[]> {
    const client = this.ensureClient();
    let query = client
      .from('agronomic_operation_outcome_projection')
      .select('*')
      .order('created_at', { ascending: false });

    query = this.applyCommonOperationalLedgerProjectionFilters(query, filters);
    if (filters?.projectionSource) query = query.eq('projection_source', filters.projectionSource);
    if (filters?.sourceTable) query = query.eq('operation_source_table', filters.sourceTable);

    const { data, error } = await query;
    if (error) {
      throw this.buildCloudReadError(
        'getAgronomicOperationOutcomeProjection',
        'Impossibile leggere la proiezione operation/outcome agronomica.',
        error
      );
    }

    return (data || []).map((row) => this.mapOperationOutcomeProjectionFromDb(row));
  }

  private mapOperationSignalProjectionFromDb(db: any): AgronomicOperationSignalProjection {
    return {
      projectionId: db.projection_id,
      sourceTable: db.source_table,
      sourceRecordId: db.source_record_id,
      userId: db.user_id,
      gardenId: db.garden_id,
      taskId: db.task_id,
      parentOperationId: db.parent_operation_id,
      parentOperationTable: db.parent_operation_table,
      signalRole: db.signal_role,
      operationKind: db.operation_kind,
      operationCategory: db.operation_category,
      signalDate: db.signal_date,
      signalAt: db.signal_at,
      zoneId: db.zone_id,
      fieldRowId: db.field_row_id,
      treeId: db.tree_id,
      plantId: db.plant_id,
      quantity: db.quantity === null || db.quantity === undefined ? null : Number(db.quantity),
      unit: db.unit,
      productName: db.product_name,
      actorType: db.actor_type,
      sourceType: db.source_type,
      deviceId: db.device_id,
      decision: db.decision,
      commandStatus: db.command_status,
      qualityScore: db.quality_score === null || db.quality_score === undefined ? null : Number(db.quality_score),
      marketableYieldKg: db.marketable_yield_kg === null || db.marketable_yield_kg === undefined ? null : Number(db.marketable_yield_kg),
      rejectedYieldKg: db.rejected_yield_kg === null || db.rejected_yield_kg === undefined ? null : Number(db.rejected_yield_kg),
      brix: db.brix === null || db.brix === undefined ? null : Number(db.brix),
      resultClass: db.result_class,
      notes: db.notes,
      metadata: db.metadata || null,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  async getAgronomicOperationSignalProjection(
    filters?: OperationalLedgerProjectionFilters
  ): Promise<AgronomicOperationSignalProjection[]> {
    const client = this.ensureClient();
    let query = client
      .from('agronomic_operation_signal_projection')
      .select('*')
      .order('signal_at', { ascending: false });

    query = this.applyCommonOperationalLedgerProjectionFilters(query, filters);
    if (filters?.sourceTable) query = query.eq('source_table', filters.sourceTable);

    const { data, error } = await query;
    if (error) {
      throw this.buildCloudReadError(
        'getAgronomicOperationSignalProjection',
        'Impossibile leggere la proiezione dei segnali operativi agronomici.',
        error
      );
    }

    return (data || []).map((row) => this.mapOperationSignalProjectionFromDb(row));
  }

  private mapPrecisionExecutionProjectionFromDb(db: any): AgronomicPrecisionExecutionProjection {
    return {
      projectionId: db.projection_id,
      executionRecordId: db.execution_record_id,
      prescriptionMapId: db.prescription_map_id,
      prescriptionZoneId: db.prescription_zone_id,
      gardenId: db.garden_id,
      userId: db.user_id,
      prescriptionMapName: db.prescription_map_name,
      prescriptionMapType: db.prescription_map_type,
      applicationDate: db.application_date,
      productName: db.product_name,
      productType: db.product_type,
      plannedRate: db.planned_rate === null || db.planned_rate === undefined ? null : Number(db.planned_rate),
      actualRate: db.actual_rate === null || db.actual_rate === undefined ? null : Number(db.actual_rate),
      unit: db.unit,
      plannedAreaSqm: db.planned_area_sqm === null || db.planned_area_sqm === undefined ? null : Number(db.planned_area_sqm),
      areaAppliedSqm: db.area_applied_sqm === null || db.area_applied_sqm === undefined ? null : Number(db.area_applied_sqm),
      totalProductUsed: db.total_product_used === null || db.total_product_used === undefined ? null : Number(db.total_product_used),
      applicationAccuracy: db.application_accuracy === null || db.application_accuracy === undefined ? null : Number(db.application_accuracy),
      applicationQuality: db.application_quality === null || db.application_quality === undefined ? null : Number(db.application_quality),
      totalCost: db.total_cost === null || db.total_cost === undefined ? null : Number(db.total_cost),
      executionStatus: db.execution_status,
      sourceOperationType: db.source_operation_type,
      sourceOperationId: db.source_operation_id,
      prescriptionExportId: db.prescription_export_id,
      smartDeviceId: db.smart_device_id,
      exportFormat: db.export_format,
      exportFieldStatus: db.export_field_status,
      varianceClass: db.variance_class,
      rateDeviationPercent: db.rate_deviation_percent === null || db.rate_deviation_percent === undefined ? null : Number(db.rate_deviation_percent),
      areaCoveragePercent: db.area_coverage_percent === null || db.area_coverage_percent === undefined ? null : Number(db.area_coverage_percent),
      executionMetadata: db.execution_metadata || null,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  async getAgronomicPrecisionExecutionProjection(
    filters?: OperationalLedgerProjectionFilters & {
      prescriptionMapId?: string;
      executionStatus?: string;
    }
  ): Promise<AgronomicPrecisionExecutionProjection[]> {
    const client = this.ensureClient();
    let query = client
      .from('agronomic_precision_execution_projection')
      .select('*')
      .order('application_date', { ascending: false });

    if (filters?.gardenId) query = query.eq('garden_id', filters.gardenId);
    if (filters?.prescriptionMapId) query = query.eq('prescription_map_id', filters.prescriptionMapId);
    if (filters?.executionStatus) query = query.eq('execution_status', filters.executionStatus);
    if (filters?.from) query = query.gte('application_date', filters.from);
    if (filters?.to) query = query.lte('application_date', filters.to);
    if (typeof filters?.limit === 'number') query = query.limit(filters.limit);

    const { data, error } = await query;
    if (error) {
      throw this.buildCloudReadError(
        'getAgronomicPrecisionExecutionProjection',
        'Impossibile leggere la proiezione delle esecuzioni precision.',
        error
      );
    }

    return (data || []).map((row) => this.mapPrecisionExecutionProjectionFromDb(row));
  }

  // Seed Inventory
  async getSeedPackets(gardenId?: string): Promise<SeedPacket[]> {
    const client = this.ensureClient();
    let query = client.from('seed_inventory').select('*');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return this.mapSeedPacketsFromDB(data || []);
  }

  async getSeedPacket(id: string): Promise<SeedPacket | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('seed_inventory')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapSeedPacketFromDB(data);
  }

  async createSeedPacket(packet: Omit<SeedPacket, 'id'>): Promise<SeedPacket> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const dbPacket = this.mapSeedPacketToDB(packet);
    const { data, error } = await client
      .from('seed_inventory')
      .insert({ ...dbPacket, user_id: user.id })
      .select()
      .single();

    if (error) throw error;
    return this.mapSeedPacketFromDB(data);
  }

  async updateSeedPacket(id: string, updates: Partial<SeedPacket>): Promise<SeedPacket> {
    const client = this.ensureClient();
    const dbUpdates = this.mapSeedPacketToDB(updates as SeedPacket);
    const { data, error } = await client
      .from('seed_inventory')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapSeedPacketFromDB(data);
  }

  async deleteSeedPacket(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('seed_inventory')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Harvest Logs
  async getHarvestLogs(gardenId?: string): Promise<HarvestLogData[]> {
    const client = this.ensureClient();
    let query = client.from('harvest_logs').select('*');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query.order('harvest_date', { ascending: false });
    if (error) throw error;
    return this.mapHarvestLogsFromDB(data || []);
  }

  async createHarvestLog(log: Omit<HarvestLogData, 'id'>): Promise<HarvestLogData> {
    const client = this.ensureClient();
    const dbLog = this.mapHarvestLogToDB(log);
    const { data, error } = await client
      .from('harvest_logs')
      .insert(dbLog)
      .select()
      .single();

    if (error) throw error;
    const createdLog = this.mapHarvestLogFromDB(data);

    // Invia notifica per raccolto registrato
    try {
      const { data: { user } } = await client.auth.getUser();
      if (user?.email) {
        const { data: garden } = await client
          .from('gardens')
          .select('user_id')
          .eq('id', createdLog.gardenId)
          .single();

        if (garden) {
          await sendNotification({
            userId: garden.user_id,
            userEmail: user.email,
            type: 'harvest_logged',
            subject: `🌾 Raccolto registrato: ${createdLog.plantName}`,
            templateData: {
              harvestId: createdLog.id,
              plantName: createdLog.plantName,
              quantity: createdLog.quantity,
              unit: createdLog.unit,
              harvestDate: createdLog.date,
            },
          }, client).catch(err => {
            console.error('Error sending harvest notification:', err);
          });
        }
      }
    } catch (err) {
      // Non bloccare operazione se notifica fallisce
      console.error('Error sending notification:', err);
    }

    return createdLog;
  }

  async updateHarvestLog(id: string, updates: Partial<HarvestLogData>): Promise<HarvestLogData> {
    const client = this.ensureClient();
    const dbUpdates = this.mapHarvestLogToDB(updates as HarvestLogData);
    const { data, error } = await client
      .from('harvest_logs')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapHarvestLogFromDB(data);
  }

  async deleteHarvestLog(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('harvest_logs')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Pro Features
  async uploadPhoto(file: File, taskId: string, gardenId: string): Promise<string> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const fileExt = file.name.split('.').pop();
    const fileName = `${user.id}/${gardenId}/${taskId}/${Date.now()}.${fileExt}`;

    const { data, error } = await client.storage
      .from('plant-photos')
      .upload(fileName, file);

    if (error) throw error;

    const { data: { publicUrl } } = client.storage
      .from('plant-photos')
      .getPublicUrl(data.path);

    return publicUrl;
  }

  async getPhotoLogs(taskId: string): Promise<PlantPhotoLog[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('photo_logs')
      .select('*')
      .eq('task_id', taskId)
      .order('photo_date', { ascending: true });

    if (error) throw error;
    return this.mapPhotoLogsFromDB(data || []);
  }

  async createPhotoLog(log: Omit<PlantPhotoLog, 'id' | 'createdAt'>): Promise<PlantPhotoLog> {
    const client = this.ensureClient();
    const dbLog = this.mapPhotoLogToDB(log);
    const { data, error } = await client
      .from('photo_logs')
      .insert(dbLog)
      .select()
      .single();

    if (error) throw error;
    return this.mapPhotoLogFromDB(data);
  }

  // Mapper functions (DB <-> TypeScript)
  private normalizeCoordinates(value: any): Garden['coordinates'] | undefined {
    return normalizeGeoCoordinates(value);
  }

  private mapGardenFromDB(db: any): Garden {
    return {
      id: db.id,
      archivedAt: db.archived_at ?? undefined,
      name: db.name,
      coordinates:
        this.normalizeCoordinates(db.coordinates) ??
        this.normalizeCoordinates({
          latitude: db.latitude,
          longitude: db.longitude,
        }),
      sizeSqMeters: Number(db.size_sq_meters),
      sizeUnit: db.size_unit,
      soilType: db.soil_type,
      soilPh: db.soil_ph ? Number(db.soil_ph) : undefined,
      obstacles: db.garden_obstacles?.map((row: { id: string; azimuth: number; height_meters: number; distance_meters: number; width_degrees: number; type: string }) => ({
        id: row.id, azimuth: Number(row.azimuth), height: Number(row.height_meters),
        distance: Number(row.distance_meters), widthDegrees: Number(row.width_degrees), type: row.type,
      })),
      visualSunInput: db.visual_sun_input ?? undefined,
      photoNorthOffset: db.photo_north_offset == null ? undefined : Number(db.photo_north_offset),
      primaryCrop: db.primary_crop ?? undefined,
      altitudeMeters: db.altitude_meters,
      delayFactorDays: db.delay_factor_days,
      sunExposure: db.sun_exposure,
      dailySunHours: db.daily_sun_hours,
      aspectDirection: db.aspect_direction,
      windProtection: db.wind_protection,
      hasCompostBin: db.has_compost_bin,
      isRaisedBed: db.is_raised_bed,
      gardenType: db.garden_type,
      greenhouseConfig: db.greenhouse_config,
      indoorConfig: db.indoor_config,
      hydroponicConfig: db.hydroponic_config,
      aquaponicConfig: db.aquaponic_config,
      aeroponicConfig: db.aeroponic_config,
      structureConfig: db.structure_config || undefined,
      vacationMode: db.vacation_mode,
      orchardConfig: db.orchard_config || undefined,
      oliveGroveConfig: db.olive_grove_config || undefined,
      vineyardConfig: db.vineyard_config || undefined,
      createdAt: db.created_at,
    };
  }

  private mapGardenToDB(garden: Partial<Garden>): any {
    const db: any = {};
    if (garden.name !== undefined) db.name = garden.name;
    if (garden.coordinates !== undefined) {
      db.coordinates =
        this.normalizeCoordinates(garden.coordinates) ?? garden.coordinates;
    }
    if (garden.sizeSqMeters !== undefined) db.size_sq_meters = garden.sizeSqMeters;
    if (garden.sizeUnit !== undefined) db.size_unit = garden.sizeUnit;
    if (garden.soilType !== undefined) db.soil_type = garden.soilType;
    if (garden.soilPh !== undefined) db.soil_ph = garden.soilPh;
    if ('visualSunInput' in garden) db.visual_sun_input = garden.visualSunInput ?? null;
    if ('photoNorthOffset' in garden) db.photo_north_offset = garden.photoNorthOffset ?? null;
    const added = garden.obstacles?.filter(item => !item.id) ?? [];
    if (added.length || garden.removedObstacleIds?.length) {
      db.obstacle_changes = { added, removed: garden.removedObstacleIds ?? [] };
    }
    if (garden.structureConfig !== undefined) db.structure_config = garden.structureConfig;
    if (garden.primaryCrop !== undefined) db.primary_crop = garden.primaryCrop;
    if (garden.altitudeMeters !== undefined) db.altitude_meters = Math.round(Number(garden.altitudeMeters));
    if (garden.delayFactorDays !== undefined) db.delay_factor_days = Math.round(Number(garden.delayFactorDays));
    if (garden.sunExposure !== undefined) db.sun_exposure = garden.sunExposure;
    if (garden.dailySunHours !== undefined) db.daily_sun_hours = Math.round(Number(garden.dailySunHours));
    if (garden.aspectDirection !== undefined) db.aspect_direction = garden.aspectDirection;
    if (garden.windProtection !== undefined) db.wind_protection = garden.windProtection;
    if (garden.hasCompostBin !== undefined) db.has_compost_bin = garden.hasCompostBin;
    if (garden.isRaisedBed !== undefined) db.is_raised_bed = garden.isRaisedBed;
    if (garden.gardenType !== undefined) db.garden_type = garden.gardenType;
    if (garden.greenhouseConfig !== undefined) db.greenhouse_config = garden.greenhouseConfig;
    if (garden.indoorConfig !== undefined) db.indoor_config = garden.indoorConfig;
    if (garden.hydroponicConfig !== undefined) db.hydroponic_config = garden.hydroponicConfig;
    if (garden.aquaponicConfig !== undefined) db.aquaponic_config = garden.aquaponicConfig;
    if (garden.aeroponicConfig !== undefined) db.aeroponic_config = garden.aeroponicConfig;
    if (garden.vacationMode !== undefined) db.vacation_mode = garden.vacationMode;
    if (garden.orchardConfig !== undefined) db.orchard_config = garden.orchardConfig;
    if (garden.oliveGroveConfig !== undefined) db.olive_grove_config = garden.oliveGroveConfig;
    if (garden.vineyardConfig !== undefined) db.vineyard_config = garden.vineyardConfig;
    return db;
  }

  private mapGardensFromDB(dbArray: any[]): Garden[] {
    return dbArray.map(db => this.mapGardenFromDB(db));
  }

  private mapTaskFromDB(db: any): GardenTask {
    const task: Partial<GardenTask> = {
      plannerTitle: db.metadata?.plannerOperation ? db.title : undefined,
      plannerOperation: db.metadata?.plannerOperation,
      rowId: db.field_row_id ?? db.bed_row_id ?? undefined,
      id: db.id,
      gardenId: db.garden_id,
      plantName: db.plant_name,
      variety: db.variety,
      plantingMethod: db.planting_method,
      locationType: db.location_type,
      initialQuantity: db.initial_quantity,
      currentQuantity: db.current_quantity,
      taskType: db.task_type,
      stage: db.stage,
      lifecycleState: db.lifecycle_state,
      season: db.season,
      date: db.date,
      expectedTransplantDate: db.expected_transplant_date,
      moonPhase: db.moon_phase,
      completed: db.completed,
      operationalStatus: db.operational_status,
      statusReason: db.status_reason,
      statusChangedAt: db.status_changed_at,
      customPlanId: db.custom_plan_id,
      notes: db.notes,
      nextDueDate: db.next_due_date,
      treatmentProductId: db.treatment_product_id,
      gridPosition: db.grid_position,
      gridRotation: db.grid_rotation,
      userResponses: db.user_responses,
      sowingDetails: db.sowing_details,
      recordedBrix: db.recorded_brix ? Number(db.recorded_brix) : undefined,
      harvestReadyAnalysis: db.harvest_ready_analysis,
      harvestHistory: db.harvest_history,
      finalHarvest: db.final_harvest,
      strawberryData: db.strawberry_data,
      fruitTreeData: db.fruit_tree_data,
      aromaticData: db.aromatic_data,
      oliveData: db.olive_data,
      vineData: db.vine_data,
      images: db.images,
      lastPhotoDate: db.last_photo_date,
      // Sistema Archetipi
      archetypeId: db.archetype_id,
      rootZoneDepthCm: db.root_zone_depth_cm,
      irrigationSetup: db.irrigation_setup,
      // Tracking origine pianta
      seedPacketId: db.seed_packet_id,
      seedlingBatchId: db.seedling_batch_id,
      saplingBatchId: db.sapling_batch_id,
      bedId: db.bed_id,
      // Precision Agriculture
      zoneId: db.zone_id,
      // Tracking suggerimenti
      suggestedDate: db.suggested_date,
      actualCompletedDate: db.actual_completed_date,
      isSuggested: db.is_suggested,
      suggestedBy: db.suggested_by,
      // Scheduling fields
      scheduledDate: db.scheduled_date,
      schedulingType: db.scheduling_type,
      recurrencePattern: db.recurrence_pattern,
      // Specialized Crop Data (mancanti)
      exoticFruitData: db.exotic_fruit_data,
      mechanicalWorkData: db.mechanical_work_data,
      treePruningData: db.tree_pruning_data,
      hydroponicData: db.hydroponic_data,
      aquaponicData: db.aquaponic_data,
      aeroponicData: db.aeroponic_data,
    };
    return task as GardenTask;
  }

  private normalizeTaskType(taskType: string): string {
    const normalized = taskType.trim();
    const map: Record<string, string> = {
      Fertilization: 'Fertilize',
      Pruning: 'Prune',
    };
    return map[normalized] || normalized;
  }

  private mapTaskToDB(task: Partial<GardenTask>): any {
    const db: any = {};
    if (task.gardenId !== undefined) db.garden_id = task.gardenId;
    if (task.plantName !== undefined) db.plant_name = task.plantName;
    if (task.variety !== undefined) db.variety = task.variety;
    if (task.plantingMethod !== undefined) db.planting_method = task.plantingMethod;
    if (task.locationType !== undefined) db.location_type = task.locationType;
    if (task.initialQuantity !== undefined) db.initial_quantity = task.initialQuantity;
    if (task.currentQuantity !== undefined) db.current_quantity = task.currentQuantity;
    if (task.taskType !== undefined) db.task_type = this.normalizeTaskType(task.taskType);
    if (task.stage !== undefined) db.stage = task.stage;
    if (task.lifecycleState !== undefined) db.lifecycle_state = task.lifecycleState;
    if (task.season !== undefined) db.season = task.season;
    if (task.date !== undefined) db.date = task.date;
    if (task.expectedTransplantDate !== undefined) db.expected_transplant_date = task.expectedTransplantDate;
    if (task.moonPhase !== undefined) db.moon_phase = task.moonPhase;
    if (task.completed !== undefined) db.completed = task.completed;
    if (task.operationalStatus !== undefined) db.operational_status = task.operationalStatus;
    if (task.statusReason !== undefined) db.status_reason = task.statusReason;
    if (task.statusChangedAt !== undefined) db.status_changed_at = task.statusChangedAt;
    if (task.customPlanId !== undefined) db.custom_plan_id = task.customPlanId;
    if (task.notes !== undefined) db.notes = task.notes;
    if (task.nextDueDate !== undefined) db.next_due_date = task.nextDueDate;
    if (task.treatmentProductId !== undefined) db.treatment_product_id = task.treatmentProductId;
    if (task.gridPosition !== undefined) db.grid_position = task.gridPosition;
    if (task.gridRotation !== undefined) db.grid_rotation = task.gridRotation;
    if (task.userResponses !== undefined) db.user_responses = task.userResponses;
    if (task.sowingDetails !== undefined) db.sowing_details = task.sowingDetails;
    if (task.recordedBrix !== undefined) db.recorded_brix = task.recordedBrix;
    if (task.harvestReadyAnalysis !== undefined) db.harvest_ready_analysis = task.harvestReadyAnalysis;
    if (task.harvestHistory !== undefined) db.harvest_history = task.harvestHistory;
    if (task.finalHarvest !== undefined) db.final_harvest = task.finalHarvest;
    if (task.strawberryData !== undefined) db.strawberry_data = task.strawberryData;
    if (task.fruitTreeData !== undefined) db.fruit_tree_data = task.fruitTreeData;
    if (task.aromaticData !== undefined) db.aromatic_data = task.aromaticData;
    if (task.oliveData !== undefined) db.olive_data = task.oliveData;
    if (task.vineData !== undefined) db.vine_data = task.vineData;
    if (task.images !== undefined) db.images = task.images;
    if (task.lastPhotoDate !== undefined) db.last_photo_date = task.lastPhotoDate;
    // Sistema Archetipi
    if (task.archetypeId !== undefined) db.archetype_id = task.archetypeId;
    if (task.rootZoneDepthCm !== undefined) db.root_zone_depth_cm = task.rootZoneDepthCm;
    if (task.irrigationSetup !== undefined) db.irrigation_setup = task.irrigationSetup;
    // Tracking origine pianta
    if (task.seedPacketId !== undefined) db.seed_packet_id = task.seedPacketId;
    if (task.seedlingBatchId !== undefined) db.seedling_batch_id = task.seedlingBatchId;
    if (task.saplingBatchId !== undefined) db.sapling_batch_id = task.saplingBatchId;
    if (task.bedId !== undefined) db.bed_id = task.bedId;
    // Precision Agriculture
    if (task.zoneId !== undefined) db.zone_id = task.zoneId;
    // Tracking suggerimenti
    if (task.suggestedDate !== undefined) db.suggested_date = task.suggestedDate;
    if (task.actualCompletedDate !== undefined) db.actual_completed_date = task.actualCompletedDate;
    if (task.isSuggested !== undefined) db.is_suggested = task.isSuggested;
    if (task.suggestedBy !== undefined) db.suggested_by = task.suggestedBy;
    // Scheduling fields
    if (task.scheduledDate !== undefined) db.scheduled_date = task.scheduledDate;
    if (task.schedulingType !== undefined) db.scheduling_type = task.schedulingType;
    if (task.recurrencePattern !== undefined) db.recurrence_pattern = task.recurrencePattern;
    // Specialized Crop Data
    if (task.exoticFruitData !== undefined) db.exotic_fruit_data = task.exoticFruitData;
    if (task.mechanicalWorkData !== undefined) db.mechanical_work_data = task.mechanicalWorkData;
    if (task.treePruningData !== undefined) db.tree_pruning_data = task.treePruningData;
    if (task.hydroponicData !== undefined) db.hydroponic_data = task.hydroponicData;
    if (task.aquaponicData !== undefined) db.aquaponic_data = task.aquaponicData;
    if (task.aeroponicData !== undefined) db.aeroponic_data = task.aeroponicData;
    return db;
  }

  private mapTasksFromDB(dbArray: any[]): GardenTask[] {
    return dbArray.map(db => this.mapTaskFromDB(db));
  }

  private mapSeedPacketFromDB(db: any): SeedPacket {
    return {
      id: db.id,
      varietyId: db.variety_id,
      varietyName: db.variety_name,
      speciesName: db.species_name,
      purchaseDate: db.purchase_date,
      expiryYear: db.expiry_year,
      isOpen: db.is_open,
      quantityRemaining: db.quantity_remaining,
      initialQuantity: db.initial_quantity !== null && db.initial_quantity !== undefined ? db.initial_quantity : undefined,
      currentQuantity: db.current_quantity !== null && db.current_quantity !== undefined ? db.current_quantity : undefined,
      // Nuovi campi per quantità flessibili
      quantityDisplay: db.quantity_display || undefined,
      quantityMin: db.quantity_min !== null && db.quantity_min !== undefined ? db.quantity_min : undefined,
      quantityMax: db.quantity_max !== null && db.quantity_max !== undefined ? db.quantity_max : undefined,
      quantityExact: db.quantity_exact !== null && db.quantity_exact !== undefined ? db.quantity_exact : undefined,
      notes: db.notes,
      gardenId: db.garden_id,
    };
  }

  private mapSeedPacketToDB(packet: Partial<SeedPacket>): any {
    const db: any = {};
    if (packet.varietyId !== undefined) db.variety_id = packet.varietyId;
    if (packet.varietyName !== undefined) db.variety_name = packet.varietyName;
    if (packet.speciesName !== undefined) db.species_name = packet.speciesName;
    if (packet.purchaseDate !== undefined) db.purchase_date = packet.purchaseDate;
    if (packet.expiryYear !== undefined) db.expiry_year = packet.expiryYear;
    if (packet.isOpen !== undefined) db.is_open = packet.isOpen;
    if (packet.quantityRemaining !== undefined) db.quantity_remaining = packet.quantityRemaining;
    if (packet.initialQuantity !== undefined) db.initial_quantity = packet.initialQuantity;
    if (packet.currentQuantity !== undefined) db.current_quantity = packet.currentQuantity;
    // Nuovi campi per quantità flessibili
    if (packet.quantityDisplay !== undefined) db.quantity_display = packet.quantityDisplay;
    if (packet.quantityMin !== undefined) db.quantity_min = packet.quantityMin;
    if (packet.quantityMax !== undefined) db.quantity_max = packet.quantityMax;
    if (packet.quantityExact !== undefined) db.quantity_exact = packet.quantityExact;
    if (packet.notes !== undefined) db.notes = packet.notes;
    if (packet.gardenId !== undefined) db.garden_id = packet.gardenId;
    return db;
  }

  private mapSeedPacketsFromDB(dbArray: any[]): SeedPacket[] {
    return dbArray.map(db => this.mapSeedPacketFromDB(db));
  }

  private mapHarvestLogFromDB(db: any): HarvestLogData {
    return {
      id: db.id,
      plantName: db.plant_name,
      gardenId: db.garden_id,
      taskId: db.task_id,
      fieldRowId: db.field_row_id || undefined,
      plantId: db.plant_id || undefined,
      quantity: Number(db.quantity),
      unit: db.unit,
      rating: db.rating,
      date: db.harvest_date,
      photo: db.photo,
      brix: db.brix ? Number(db.brix) : undefined,
      notes: db.notes,
      suggestedRecipes: db.suggested_recipes,
      strawberryHarvest: db.strawberry_harvest,
      fruitTreeHarvest: db.fruit_tree_harvest,
      aromaticHarvest: db.aromatic_harvest,
      oliveHarvest: db.olive_harvest,
      vineHarvest: db.vine_harvest,
      // Hydroponic/Aquaponic/Aeroponic data
      hydroponicPosition: db.hydroponic_position,
      hydroponicParameters: db.hydroponic_parameters,
      aquaponicPosition: db.aquaponic_position,
      aquaponicParameters: db.aquaponic_parameters,
      aeroponicPosition: db.aeroponic_position,
      aeroponicParameters: db.aeroponic_parameters,
    };
  }

  private mapHarvestLogToDB(log: Partial<HarvestLogData>): any {
    const db: any = {};
    if (log.plantName !== undefined) db.plant_name = log.plantName;
    if (log.gardenId !== undefined) db.garden_id = log.gardenId;
    if (log.taskId !== undefined) db.task_id = log.taskId;
    if (log.fieldRowId !== undefined) db.field_row_id = log.fieldRowId;
    if (log.plantId !== undefined) db.plant_id = log.plantId;
    if (log.quantity !== undefined) db.quantity = log.quantity;
    if (log.unit !== undefined) db.unit = log.unit;
    if (log.rating !== undefined) db.rating = log.rating;
    if (log.date !== undefined) db.harvest_date = log.date;
    if (log.photo !== undefined) db.photo = log.photo;
    if (log.brix !== undefined) db.brix = log.brix;
    if (log.notes !== undefined) db.notes = log.notes;
    if (log.suggestedRecipes !== undefined) db.suggested_recipes = log.suggestedRecipes;
    if (log.strawberryHarvest !== undefined) db.strawberry_harvest = log.strawberryHarvest;
    if (log.fruitTreeHarvest !== undefined) db.fruit_tree_harvest = log.fruitTreeHarvest;
    if (log.aromaticHarvest !== undefined) db.aromatic_harvest = log.aromaticHarvest;
    if (log.oliveHarvest !== undefined) db.olive_harvest = log.oliveHarvest;
    if (log.vineHarvest !== undefined) db.vine_harvest = log.vineHarvest;
    // Hydroponic/Aquaponic/Aeroponic data
    if (log.hydroponicPosition !== undefined) db.hydroponic_position = log.hydroponicPosition;
    if (log.hydroponicParameters !== undefined) db.hydroponic_parameters = log.hydroponicParameters;
    if (log.aquaponicPosition !== undefined) db.aquaponic_position = log.aquaponicPosition;
    if (log.aquaponicParameters !== undefined) db.aquaponic_parameters = log.aquaponicParameters;
    if (log.aeroponicPosition !== undefined) db.aeroponic_position = log.aeroponicPosition;
    if (log.aeroponicParameters !== undefined) db.aeroponic_parameters = log.aeroponicParameters;
    return db;
  }

  private mapHarvestLogsFromDB(dbArray: any[]): HarvestLogData[] {
    return dbArray.map(db => this.mapHarvestLogFromDB(db));
  }

  private mapFertilizerApplicationLogFromDB(db: any): FertilizerApplicationLogDB {
    return {
      id: db.id,
      gardenId: db.garden_id,
      taskId: db.task_id || null,
      bedId: db.bed_id || null,
      bedRowId: db.bed_row_id || null,
      zoneId: db.zone_id || null,
      fieldRowId: db.field_row_id || null,
      fertilizerProductId: db.fertilizer_product_id,
      fertilizerProductName: db.fertilizer_name,
      fertilizerType: db.fertilizer_type || null,
      npk: [db.nitrogen_n, db.phosphorus_p, db.potassium_k].some(v => v != null) ? { n: db.nitrogen_n, p: db.phosphorus_p, k: db.potassium_k } : null,
      applicationDate: db.application_date,
      areaSqm: db.area_applied ? Number(db.area_applied) : null,
      dosageAmount: Number(db.dosage),
      dosageUnit: db.dosage_unit,
      method: db.application_method,
      growthPhase: db.growth_phase || null,
      weatherConditions: db.weather_conditions || null,
      nextApplicationDate: db.next_application_date || null,
      frequencyDays: db.frequency_days ? Number(db.frequency_days) : null,
      notes: db.notes || null,
      createdAt: db.created_at
    };
  }

  private mapFertilizerApplicationLogToDB(log: Partial<FertilizerApplicationLogDB>): any {
    const db: any = {};
    if (log.gardenId !== undefined) db.garden_id = log.gardenId;
    if (log.taskId !== undefined) db.task_id = log.taskId;
    if (log.bedId !== undefined) db.bed_id = log.bedId;
    if (log.bedRowId !== undefined) db.bed_row_id = log.bedRowId;
    if (log.zoneId !== undefined) db.zone_id = log.zoneId;
    if (log.fieldRowId !== undefined) db.field_row_id = log.fieldRowId;
    if (log.fertilizerProductId !== undefined) db.fertilizer_product_id = log.fertilizerProductId;
    if (log.fertilizerProductName !== undefined) db.fertilizer_name = log.fertilizerProductName;
    if (log.fertilizerType !== undefined) db.fertilizer_type = log.fertilizerType;
    if (log.npk !== undefined) {
      db.nitrogen_n = log.npk?.n ?? null;
      db.phosphorus_p = log.npk?.p ?? null;
      db.potassium_k = log.npk?.k ?? null;
    }
    if (log.applicationDate !== undefined) db.application_date = log.applicationDate;
    if (log.areaSqm !== undefined) db.area_applied = log.areaSqm;
    if (log.dosageAmount !== undefined) db.dosage = log.dosageAmount;
    if (log.dosageUnit !== undefined) db.dosage_unit = log.dosageUnit;
    if (log.method !== undefined) db.application_method = log.method;
    if (log.growthPhase !== undefined) db.growth_phase = log.growthPhase;
    if (log.weatherConditions !== undefined) db.weather_conditions = log.weatherConditions;
    if (log.nextApplicationDate !== undefined) db.next_application_date = log.nextApplicationDate;
    if (log.frequencyDays !== undefined) db.frequency_days = log.frequencyDays;
    if (log.notes !== undefined) db.notes = log.notes;
    return db;
  }

  private mapFertilizerApplicationLogsFromDB(dbArray: any[]): FertilizerApplicationLogDB[] {
    return dbArray.map(db => this.mapFertilizerApplicationLogFromDB(db));
  }

  private mapPhotoLogFromDB(db: any): PlantPhotoLog {
    return {
      id: db.id,
      taskId: db.task_id,
      gardenId: db.garden_id,
      photoUrl: db.photo_url,
      photoDate: db.photo_date,
      daysFromPlanting: db.days_from_planting,
      analysisResult: db.analysis_result,
      notes: db.notes,
      createdAt: db.created_at,
    };
  }

  private mapPhotoLogToDB(log: Partial<PlantPhotoLog>): any {
    const db: any = {};
    if (log.taskId !== undefined) db.task_id = log.taskId;
    if (log.gardenId !== undefined) db.garden_id = log.gardenId;
    if (log.photoUrl !== undefined) db.photo_url = log.photoUrl;
    if (log.photoDate !== undefined) db.photo_date = log.photoDate;
    if (log.daysFromPlanting !== undefined) db.days_from_planting = log.daysFromPlanting;
    if (log.analysisResult !== undefined) db.analysis_result = log.analysisResult;
    if (log.notes !== undefined) db.notes = log.notes;
    return db;
  }

  private mapPhotoLogsFromDB(dbArray: any[]): PlantPhotoLog[] {
    return dbArray.map(db => this.mapPhotoLogFromDB(db));
  }

  // Custom Plans
  async createCustomPlan(plan: Omit<CustomPlan, 'id' | 'createdAt' | 'updatedAt'>): Promise<CustomPlan> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const dbPlan = {
      user_id: user.id,
      garden_id: plan.gardenId || null,
      name: plan.name,
      description: plan.description || null,
      base_master_sheet_id: plan.baseMasterSheetId,
      overrides: plan.overrides,
      custom_notes: plan.customNotes || [],
      custom_methods: plan.customMethods || [],
      additional_parameters: plan.additionalParameters || {},
      is_public: plan.isPublic || false,
    };

    const { data, error } = await client
      .from('custom_plans')
      .insert(dbPlan)
      .select()
      .single();

    if (error) throw error;
    return this.mapCustomPlanFromDB(data);
  }

  async getCustomPlan(id: string): Promise<CustomPlan | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('custom_plans')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapCustomPlanFromDB(data);
  }

  async getUserCustomPlans(userId: string, gardenId?: string): Promise<CustomPlan[]> {
    const client = this.ensureClient();
    let query = client
      .from('custom_plans')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (gardenId) {
      query = query.or(`garden_id.is.null,garden_id.eq.${gardenId}`);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapCustomPlanFromDB(db));
  }

  async updateCustomPlan(id: string, updates: Partial<CustomPlan>): Promise<CustomPlan> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.overrides !== undefined) dbUpdates.overrides = updates.overrides;
    if (updates.customNotes !== undefined) dbUpdates.custom_notes = updates.customNotes;
    if (updates.customMethods !== undefined) dbUpdates.custom_methods = updates.customMethods;
    if (updates.additionalParameters !== undefined) dbUpdates.additional_parameters = updates.additionalParameters;
    if (updates.isPublic !== undefined) dbUpdates.is_public = updates.isPublic;

    const { data, error } = await client
      .from('custom_plans')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapCustomPlanFromDB(data);
  }

  async deleteCustomPlan(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('custom_plans')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  private mapCustomPlanFromDB(db: any): CustomPlan {
    // This is a simplified mapping - CustomPlan extends PlantMasterSheet
    // In a real implementation, we'd need to fetch the base master sheet and merge
    return {
      id: db.id,
      baseMasterSheetId: db.base_master_sheet_id,
      userId: db.user_id,
      gardenId: db.garden_id,
      name: db.name,
      description: db.description,
      overrides: db.overrides || {},
      customNotes: db.custom_notes || [],
      customMethods: db.custom_methods || [],
      additionalParameters: db.additional_parameters || {},
      isPublic: db.is_public || false,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
      // Base PlantMasterSheet fields would be merged from base master sheet
      // For now, return minimal structure
    } as CustomPlan;
  }

  // Agronomists
  async createAgronomist(agronomist: Omit<Agronomist, 'id' | 'createdAt' | 'updatedAt'>): Promise<Agronomist> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const dbAgronomist = {
      user_id: user.id,
      name: agronomist.name,
      email: agronomist.email || null,
      phone: agronomist.phone || null,
      specialization: agronomist.specialization || [],
      notes: agronomist.notes || null,
      preferred_contact_method: agronomist.preferredContactMethod,
      consultation_frequency: agronomist.consultationFrequency || null,
    };

    const { data, error } = await client
      .from('agronomists')
      .insert(dbAgronomist)
      .select()
      .single();

    if (error) throw error;
    return this.mapAgronomistFromDB(data);
  }

  async getAgronomists(userId: string): Promise<Agronomist[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('agronomists')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(db => this.mapAgronomistFromDB(db));
  }

  async updateAgronomist(id: string, updates: Partial<Agronomist>): Promise<Agronomist> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.email !== undefined) dbUpdates.email = updates.email;
    if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
    if (updates.specialization !== undefined) dbUpdates.specialization = updates.specialization;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes;
    if (updates.preferredContactMethod !== undefined) dbUpdates.preferred_contact_method = updates.preferredContactMethod;
    if (updates.consultationFrequency !== undefined) dbUpdates.consultation_frequency = updates.consultationFrequency;

    const { data, error } = await client
      .from('agronomists')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapAgronomistFromDB(data);
  }

  async deleteAgronomist(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('agronomists')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  private mapAgronomistFromDB(db: any): Agronomist {
    return {
      id: db.id,
      userId: db.user_id,
      name: db.name,
      email: db.email,
      phone: db.phone,
      specialization: db.specialization || [],
      notes: db.notes,
      preferredContactMethod: db.preferred_contact_method,
      consultationFrequency: db.consultation_frequency,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  // Consultations
  async createConsultation(consultation: Omit<AgronomistConsultation, 'id' | 'createdAt'>): Promise<AgronomistConsultation> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const dbConsultation = {
      agronomist_id: consultation.agronomistId,
      user_id: user.id,
      garden_id: consultation.gardenId || null,
      task_id: consultation.taskId || null,
      date: consultation.date,
      consultation_type: consultation.consultationType,
      topic: consultation.topic,
      advice: consultation.advice,
      notes: consultation.notes || null,
      attachments: consultation.attachments || [],
    };

    const { data, error } = await client
      .from('agronomist_consultations')
      .insert(dbConsultation)
      .select()
      .single();

    if (error) throw error;
    return this.mapConsultationFromDB(data);
  }

  async getConsultations(userId: string, agronomistId?: string): Promise<AgronomistConsultation[]> {
    const client = this.ensureClient();
    let query = client
      .from('agronomist_consultations')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (agronomistId) {
      query = query.eq('agronomist_id', agronomistId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapConsultationFromDB(db));
  }

  private mapConsultationFromDB(db: any): AgronomistConsultation {
    return {
      id: db.id,
      agronomistId: db.agronomist_id,
      userId: db.user_id,
      gardenId: db.garden_id,
      taskId: db.task_id,
      date: db.date,
      consultationType: db.consultation_type,
      topic: db.topic,
      advice: db.advice || [],
      notes: db.notes,
      attachments: db.attachments || [],
      createdAt: db.created_at,
    };
  }

  // Advice
  async createAdvice(advice: Omit<AgronomistAdvice, 'id' | 'createdAt'>): Promise<AgronomistAdvice> {
    const client = this.ensureClient();
    const dbAdvice = {
      consultation_id: advice.consultationId,
      task_id: advice.taskId || null,
      advice_text: advice.adviceText,
      category: advice.category,
      priority: advice.priority,
      apply_date: advice.applyDate || null,
      apply_season: advice.applySeason || [],
      applied: advice.applied || false,
      applied_date: advice.appliedDate || null,
      result: advice.result || null,
    };

    const { data, error } = await client
      .from('agronomist_advice')
      .insert(dbAdvice)
      .select()
      .single();

    if (error) throw error;
    return this.mapAdviceFromDB(data);
  }

  async getAgronomistAdvice(taskId: string): Promise<AgronomistAdvice[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('agronomist_advice')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(db => this.mapAdviceFromDB(db));
  }

  async updateAdvice(id: string, updates: Partial<AgronomistAdvice>): Promise<AgronomistAdvice> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.adviceText !== undefined) dbUpdates.advice_text = updates.adviceText;
    if (updates.category !== undefined) dbUpdates.category = updates.category;
    if (updates.priority !== undefined) dbUpdates.priority = updates.priority;
    if (updates.applyDate !== undefined) dbUpdates.apply_date = updates.applyDate;
    if (updates.applySeason !== undefined) dbUpdates.apply_season = updates.applySeason;
    if (updates.applied !== undefined) dbUpdates.applied = updates.applied;
    if (updates.appliedDate !== undefined) dbUpdates.applied_date = updates.appliedDate;
    if (updates.result !== undefined) dbUpdates.result = updates.result;

    const { data, error } = await client
      .from('agronomist_advice')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapAdviceFromDB(data);
  }

  private mapAdviceFromDB(db: any): AgronomistAdvice {
    return {
      id: db.id,
      consultationId: db.consultation_id,
      taskId: db.task_id,
      adviceText: db.advice_text,
      category: db.category,
      priority: db.priority,
      applyDate: db.apply_date,
      applySeason: db.apply_season || [],
      applied: db.applied || false,
      appliedDate: db.applied_date,
      result: db.result,
      createdAt: db.created_at,
    };
  }

  // Garden Accessories
  async getAccessories(gardenId?: string): Promise<GardenAccessory[]> {
    const client = this.ensureClient();
    let query = client.from('garden_accessories').select('*');
    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(db => this.mapAccessoryFromDB(db));
  }

  async getAccessory(id: string): Promise<GardenAccessory | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_accessories')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapAccessoryFromDB(data);
  }

  async createAccessory(accessory: Omit<GardenAccessory, 'id' | 'createdAt' | 'updatedAt'>): Promise<GardenAccessory> {
    const client = this.ensureClient();
    const dbData: any = {
      garden_id: accessory.gardenId,
      name: accessory.name,
      category: accessory.category,
      material: accessory.material,
      quantity: accessory.quantity,
      length_cm: accessory.length,
      height_cm: accessory.height,
      width_cm: accessory.width,
      diameter_cm: accessory.diameter,
      mesh_size_mm: accessory.meshSize,
      used_for: accessory.usedFor,
      installation_date: accessory.installationDate,
      expected_lifespan_years: accessory.expectedLifespan,
      last_maintenance: accessory.lastMaintenance,
      needs_replacement: accessory.needsReplacement || false,
      position: accessory.position,
    };
    if (accessory.supportType) dbData.support_type = accessory.supportType;
    if (accessory.nettingType) dbData.netting_type = accessory.nettingType;
    if (accessory.wireType) dbData.wire_type = accessory.wireType;

    const { data, error } = await client
      .from('garden_accessories')
      .insert(dbData)
      .select()
      .single();
    if (error) throw error;
    return this.mapAccessoryFromDB(data);
  }

  async updateAccessory(id: string, updates: Partial<GardenAccessory>): Promise<GardenAccessory> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.category !== undefined) dbUpdates.category = updates.category;
    if (updates.supportType !== undefined) dbUpdates.support_type = updates.supportType;
    if (updates.nettingType !== undefined) dbUpdates.netting_type = updates.nettingType;
    if (updates.wireType !== undefined) dbUpdates.wire_type = updates.wireType;
    if (updates.material !== undefined) dbUpdates.material = updates.material;
    if (updates.quantity !== undefined) dbUpdates.quantity = updates.quantity;
    if (updates.length !== undefined) dbUpdates.length_cm = updates.length;
    if (updates.height !== undefined) dbUpdates.height_cm = updates.height;
    if (updates.width !== undefined) dbUpdates.width_cm = updates.width;
    if (updates.diameter !== undefined) dbUpdates.diameter_cm = updates.diameter;
    if (updates.meshSize !== undefined) dbUpdates.mesh_size_mm = updates.meshSize;
    if (updates.usedFor !== undefined) dbUpdates.used_for = updates.usedFor;
    if (updates.installationDate !== undefined) dbUpdates.installation_date = updates.installationDate;
    if (updates.expectedLifespan !== undefined) dbUpdates.expected_lifespan_years = updates.expectedLifespan;
    if (updates.lastMaintenance !== undefined) dbUpdates.last_maintenance = updates.lastMaintenance;
    if (updates.needsReplacement !== undefined) dbUpdates.needs_replacement = updates.needsReplacement;
    if (updates.position !== undefined) dbUpdates.position = updates.position;

    const { data, error } = await client
      .from('garden_accessories')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return this.mapAccessoryFromDB(data);
  }

  async deleteAccessory(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('garden_accessories')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  private mapAccessoryFromDB(db: any): GardenAccessory {
    return {
      id: db.id,
      gardenId: db.garden_id,
      name: db.name,
      category: db.category,
      supportType: db.support_type,
      nettingType: db.netting_type,
      wireType: db.wire_type,
      material: db.material,
      quantity: db.quantity,
      length: db.length_cm,
      height: db.height_cm,
      width: db.width_cm,
      diameter: db.diameter_cm,
      meshSize: db.mesh_size_mm,
      usedFor: db.used_for || [],
      installationDate: db.installation_date,
      expectedLifespan: db.expected_lifespan_years,
      lastMaintenance: db.last_maintenance,
      needsReplacement: db.needs_replacement || false,
      position: db.position,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  // Hydroponic Readings
  async getHydroponicReadings(gardenId: string, limit?: number): Promise<HydroponicReading[]> {
    const client = this.ensureClient();
    let query = client
      .from('hydroponic_readings')
      .select('*')
      .eq('garden_id', gardenId)
      .order('reading_date', { ascending: false });
    if (limit) {
      query = query.limit(limit);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapHydroponicReadingFromDB(db));
  }

  async createHydroponicReading(reading: Omit<HydroponicReading, 'id' | 'createdAt'>): Promise<HydroponicReading> {
    const client = this.ensureClient();
    const dbData: any = {
      garden_id: reading.gardenId,
      reading_date: reading.readingDate,
      ph: reading.ph,
      ec: reading.ec,
      water_temperature: reading.waterTemperature,
      reservoir_volume: reading.reservoirVolume,
      notes: reading.notes,
    };
    const { data, error } = await client
      .from('hydroponic_readings')
      .insert(dbData)
      .select()
      .single();
    if (error) throw error;
    return this.mapHydroponicReadingFromDB(data);
  }

  private mapHydroponicReadingFromDB(db: any): HydroponicReading {
    return {
      id: db.id,
      gardenId: db.garden_id,
      readingDate: db.reading_date,
      ph: db.ph,
      ec: db.ec,
      waterTemperature: db.water_temperature,
      reservoirVolume: db.reservoir_volume,
      notes: db.notes,
      createdAt: db.created_at,
    };
  }

  // Aquaponic Readings
  async getAquaponicReadings(gardenId: string, limit?: number): Promise<AquaponicReading[]> {
    const client = this.ensureClient();
    let query = client
      .from('aquaponic_readings')
      .select('*')
      .eq('garden_id', gardenId)
      .order('reading_date', { ascending: false });
    if (limit) {
      query = query.limit(limit);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapAquaponicReadingFromDB(db));
  }

  async createAquaponicReading(reading: Omit<AquaponicReading, 'id' | 'createdAt'>): Promise<AquaponicReading> {
    const client = this.ensureClient();
    const dbData: any = {
      garden_id: reading.gardenId,
      reading_date: reading.readingDate,
      ph: reading.ph,
      ammonia: reading.ammonia,
      nitrite: reading.nitrite,
      nitrate: reading.nitrate,
      water_temperature: reading.waterTemperature,
      dissolved_oxygen: reading.dissolvedOxygen,
      notes: reading.notes,
    };
    const { data, error } = await client
      .from('aquaponic_readings')
      .insert(dbData)
      .select()
      .single();
    if (error) throw error;
    return this.mapAquaponicReadingFromDB(data);
  }

  private mapAquaponicReadingFromDB(db: any): AquaponicReading {
    return {
      id: db.id,
      gardenId: db.garden_id,
      readingDate: db.reading_date,
      ph: db.ph,
      ammonia: db.ammonia,
      nitrite: db.nitrite,
      nitrate: db.nitrate,
      waterTemperature: db.water_temperature,
      dissolvedOxygen: db.dissolved_oxygen,
      notes: db.notes,
      createdAt: db.created_at,
    };
  }

  // Garden Beds
  async getGardenBeds(gardenId: string): Promise<GardenBed[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_beds')
      .select('*')
      .eq('garden_id', gardenId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(db => this.mapGardenBedFromDB(db));
  }

  async getGardenBed(id: string): Promise<GardenBed | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_beds')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapGardenBedFromDB(data);
  }

  async createGardenBed(bed: Omit<GardenBed, 'id' | 'createdAt' | 'updatedAt'>): Promise<GardenBed> {
    const client = this.ensureClient();

    // Calcola area automaticamente
    let areaSqMeters = bed.areaSqMeters;
    if (!areaSqMeters) {
      if (bed.shape === 'Rectangle' && bed.lengthCm && bed.widthCm) {
        areaSqMeters = (bed.lengthCm * bed.widthCm) / 10000;
      } else if (bed.shape === 'Circle' && bed.diameterCm) {
        areaSqMeters = (Math.PI * Math.pow(bed.diameterCm / 2, 2)) / 10000;
      }
    }

    const dbData: any = {
      garden_id: bed.gardenId,
      name: bed.name,
      bed_type: bed.bedType,
      shape: bed.shape,
      length_cm: bed.lengthCm,
      width_cm: bed.widthCm,
      diameter_cm: bed.diameterCm,
      size_sq_meters: areaSqMeters,
      position: bed.position,
      soil_type: bed.soilType,
      ...(bed.sunExposure !== undefined && { sun_exposure: bed.sunExposure }),
      daily_sun_hours: bed.dailySunHours ? Math.round(Number(bed.dailySunHours)) : undefined,
      structure_id: bed.structureId,
      structure_type: bed.structureType,
      is_covered: bed.isCovered || false,
      covering_structure_id: bed.coveringStructureId,
      notes: bed.notes,
    };

    const { data, error } = await client
      .from('garden_beds')
      .insert(dbData)
      .select()
      .single();
    if (error) throw error;
    return this.mapGardenBedFromDB(data);
  }

  async updateGardenBed(id: string, updates: Partial<GardenBed>): Promise<GardenBed> {
    const client = this.ensureClient();

    // Ricalcola area se dimensioni sono cambiate
    let areaSqMeters = updates.areaSqMeters;
    if (updates.lengthCm !== undefined || updates.widthCm !== undefined || updates.diameterCm !== undefined) {
      const currentBed = await this.getGardenBed(id);
      if (currentBed) {
        const shape = updates.shape || currentBed.shape;
        const lengthCm = updates.lengthCm ?? currentBed.lengthCm;
        const widthCm = updates.widthCm ?? currentBed.widthCm;
        const diameterCm = updates.diameterCm ?? currentBed.diameterCm;

        if (shape === 'Rectangle' && lengthCm && widthCm) {
          areaSqMeters = (lengthCm * widthCm) / 10000;
        } else if (shape === 'Circle' && diameterCm) {
          areaSqMeters = (Math.PI * Math.pow(diameterCm / 2, 2)) / 10000;
        }
      }
    }

    const dbData: any = {};
    if (updates.name !== undefined) dbData.name = updates.name;
    if (updates.bedType !== undefined) dbData.bed_type = updates.bedType;
    if (updates.shape !== undefined) dbData.shape = updates.shape;
    if (updates.lengthCm !== undefined) dbData.length_cm = updates.lengthCm;
    if (updates.widthCm !== undefined) dbData.width_cm = updates.widthCm;
    if (updates.diameterCm !== undefined) dbData.diameter_cm = updates.diameterCm;
    if (areaSqMeters !== undefined) dbData.size_sq_meters = areaSqMeters;
    if (updates.position !== undefined) dbData.position = updates.position;
    if (updates.soilType !== undefined) dbData.soil_type = updates.soilType;
    if (updates.sunExposure !== undefined) dbData.sun_exposure = updates.sunExposure;
    if (updates.dailySunHours !== undefined) dbData.daily_sun_hours = Math.round(Number(updates.dailySunHours));
    if (updates.structureId !== undefined) dbData.structure_id = updates.structureId;
    if (updates.structureType !== undefined) dbData.structure_type = updates.structureType;
    if (updates.isCovered !== undefined) dbData.is_covered = updates.isCovered;
    if (updates.coveringStructureId !== undefined) dbData.covering_structure_id = updates.coveringStructureId;
    if (updates.notes !== undefined) dbData.notes = updates.notes;

    const { data, error } = await client
      .from('garden_beds')
      .update(dbData)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return this.mapGardenBedFromDB(data);
  }

  async deleteGardenBed(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('garden_beds')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  // Sync method (optional in interface)
  async sync(): Promise<void> {
    // Per Supabase, la sincronizzazione è automatica (tutte le operazioni CRUD sono già sincronizzate)
    // Questo metodo può essere usato per forzare refresh o aggiornare timestamp
    const client = this.ensureClient();

    try {
      // Verifica connessione facendo una query leggera
      await client.from('gardens').select('id').limit(1);
    } catch (error) {
      // Se c'è un errore, lo rilanciamo per permettere gestione errori nel chiamante
      throw error;
    }
  }

  private mapGardenBedFromDB(db: any): GardenBed {
    return {
      id: db.id,
      gardenId: db.garden_id,
      name: db.name,
      bedType: db.bed_type,
      shape: db.shape,
      lengthCm: db.length_cm,
      widthCm: db.width_cm,
      diameterCm: db.diameter_cm,
      areaSqMeters: db.size_sq_meters,
      position: db.position,
      soilType: db.soil_type,
      sunExposure: db.sun_exposure || undefined,
      dailySunHours: db.daily_sun_hours,
      structureId: db.structure_id,
      structureType: db.structure_type,
      isCovered: db.is_covered || false,
      coveringStructureId: db.covering_structure_id,
      notes: db.notes,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
    };
  }

  // Seedling Batches
  async getSeedlingBatches(gardenId?: string): Promise<SeedlingBatch[]> {
    const client = this.ensureClient();
    let query = client.from('seedling_batches').select('*');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(db => this.mapSeedlingBatchFromDB(db));
  }

  async getSeedlingBatch(id: string): Promise<SeedlingBatch | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('seedling_batches')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapSeedlingBatchFromDB(data);
  }

  private mapSeedlingBatchFromDB(db: any): SeedlingBatch {
    return {
      id: db.id,
      plantName: db.plant_name,
      variety: db.variety,
      sowingDate: db.sowing_date,
      quantity: db.quantity,
      initialQuantity: db.initial_quantity !== null && db.initial_quantity !== undefined ? db.initial_quantity : undefined,
      location: db.location,
      phase: db.phase,
      currentQuantity: db.current_quantity !== null && db.current_quantity !== undefined ? db.current_quantity : undefined,
      expectedTransplantDate: db.expected_transplant_date,
      notes: db.notes,
      photoLog: db.photo_log || [],
      gardenId: db.garden_id,
      source: db.source,
      purchaseDate: db.purchase_date,
      nurseryName: db.nursery_name,
    };
  }

  private mapSeedlingBatchToDB(batch: Partial<SeedlingBatch>): any {
    const db: any = {};
    if (batch.plantName !== undefined) db.plant_name = batch.plantName;
    if (batch.variety !== undefined) db.variety = batch.variety;
    if (batch.sowingDate !== undefined) db.sowing_date = batch.sowingDate;
    if (batch.quantity !== undefined) db.quantity = batch.quantity;
    if (batch.initialQuantity !== undefined) db.initial_quantity = batch.initialQuantity;
    if (batch.location !== undefined) db.location = batch.location;
    if (batch.phase !== undefined) db.phase = batch.phase;
    if (batch.currentQuantity !== undefined) db.current_quantity = batch.currentQuantity;
    if (batch.expectedTransplantDate !== undefined) db.expected_transplant_date = batch.expectedTransplantDate;
    if (batch.notes !== undefined) db.notes = batch.notes;
    if (batch.photoLog !== undefined) db.photo_log = batch.photoLog;
    if (batch.gardenId !== undefined) db.garden_id = batch.gardenId;
    if (batch.source !== undefined) db.source = batch.source;
    if (batch.purchaseDate !== undefined) db.purchase_date = batch.purchaseDate;
    if (batch.nurseryName !== undefined) db.nursery_name = batch.nurseryName;
    return db;
  }

  async createSeedlingBatch(batch: Omit<SeedlingBatch, 'id'>): Promise<SeedlingBatch> {
    const client = this.ensureClient();
    const dbBatch = this.mapSeedlingBatchToDB(batch);
    const { data, error } = await client
      .from('seedling_batches')
      .insert(dbBatch)
      .select()
      .single();

    if (error) throw error;
    return this.mapSeedlingBatchFromDB(data);
  }

  async updateSeedlingBatch(id: string, updates: Partial<SeedlingBatch>): Promise<SeedlingBatch> {
    const client = this.ensureClient();
    const dbUpdates = this.mapSeedlingBatchToDB(updates);
    const { data, error } = await client
      .from('seedling_batches')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapSeedlingBatchFromDB(data);
  }

  async deleteSeedlingBatch(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('seedling_batches')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Sapling Batches
  private mapSaplingBatchFromDB(db: any): SaplingBatch {
    return {
      id: db.id,
      plantName: db.plant_name,
      variety: db.variety,
      source: db.source || 'nursery',
      totalQuantity: db.total_quantity ?? db.initial_quantity ?? db.quantity ?? 0,
      remainingQuantity: db.remaining_quantity ?? db.current_quantity ?? db.quantity ?? 0,
      saplingType: db.sapling_type,
      purchaseDate: db.purchase_date,
      plantingDate: db.planting_date,
      quantity: db.quantity,
      initialQuantity: db.initial_quantity !== null && db.initial_quantity !== undefined ? db.initial_quantity : undefined,
      location: db.location,
      phase: db.phase,
      currentQuantity: db.current_quantity !== null && db.current_quantity !== undefined ? db.current_quantity : undefined,
      expectedEstablishmentDate: db.expected_establishment_date,
      rootstock: db.rootstock,
      spacing: db.spacing,
      notes: db.notes,
      photoLog: db.photo_log || [],
      gardenId: db.garden_id,
      specializedCropId: db.specialized_crop_id,
      saplings: Array.isArray(db.saplings) ? db.saplings : [],
    };
  }

  private mapSaplingBatchToDB(batch: Partial<SaplingBatch>): any {
    const db: any = {};
    if (batch.plantName !== undefined) db.plant_name = batch.plantName;
    if (batch.variety !== undefined) db.variety = batch.variety;
    if (batch.saplingType !== undefined) db.sapling_type = batch.saplingType;
    if (batch.purchaseDate !== undefined) db.purchase_date = batch.purchaseDate;
    if (batch.plantingDate !== undefined) db.planting_date = batch.plantingDate;
    if (batch.quantity !== undefined) db.quantity = batch.quantity;
    if (batch.initialQuantity !== undefined) db.initial_quantity = batch.initialQuantity;
    if (batch.location !== undefined) db.location = batch.location;
    if (batch.phase !== undefined) db.phase = batch.phase;
    if (batch.currentQuantity !== undefined) db.current_quantity = batch.currentQuantity;
    if (batch.expectedEstablishmentDate !== undefined) db.expected_establishment_date = batch.expectedEstablishmentDate;
    if (batch.rootstock !== undefined) db.rootstock = batch.rootstock;
    if (batch.spacing !== undefined) db.spacing = batch.spacing;
    if (batch.notes !== undefined) db.notes = batch.notes;
    if (batch.photoLog !== undefined) db.photo_log = batch.photoLog;
    if (batch.gardenId !== undefined) db.garden_id = batch.gardenId;
    if (batch.specializedCropId !== undefined) db.specialized_crop_id = batch.specializedCropId;
    return db;
  }

  async getSaplingBatches(gardenId?: string): Promise<SaplingBatch[]> {
    const client = this.ensureClient();
    let query = client.from('sapling_batches').select('*');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(db => this.mapSaplingBatchFromDB(db));
  }

  async getSaplingBatch(id: string): Promise<SaplingBatch | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('sapling_batches')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapSaplingBatchFromDB(data);
  }

  async createSaplingBatch(batch: Omit<SaplingBatch, 'id'>): Promise<SaplingBatch> {
    const client = this.ensureClient();
    const dbBatch = this.mapSaplingBatchToDB(batch);
    const { data, error } = await client
      .from('sapling_batches')
      .insert(dbBatch)
      .select()
      .single();

    if (error) throw error;
    return this.mapSaplingBatchFromDB(data);
  }

  async updateSaplingBatch(id: string, updates: Partial<SaplingBatch>): Promise<SaplingBatch> {
    const client = this.ensureClient();
    const dbUpdates = this.mapSaplingBatchToDB(updates);
    const { data, error } = await client
      .from('sapling_batches')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapSaplingBatchFromDB(data);
  }

  async deleteSaplingBatch(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('sapling_batches')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Mechanical Work
  async getMechanicalWorks(gardenId?: string, options?: { dateFrom?: string; dateTo?: string }): Promise<MechanicalWorkRecord[]> {
    const client = this.ensureClient();
    let query = client
      .from('mechanical_work_register')
      .select('*')
      .order('work_date', { ascending: false });

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }
    if (options?.dateFrom) {
      query = query.gte('work_date', options.dateFrom);
    }
    if (options?.dateTo) {
      query = query.lte('work_date', options.dateTo);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapMechanicalWorkFromDB(db));
  }

  async getMechanicalWork(id: string): Promise<MechanicalWorkRecord | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('mechanical_work_register')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapMechanicalWorkFromDB(data);
  }

  async createMechanicalWork(work: Omit<MechanicalWorkRecord, 'id' | 'user_id' | 'created_at'>): Promise<MechanicalWorkRecord> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await client
      .from('mechanical_work_register')
      .insert({
        user_id: user.id,
        garden_id: work.garden_id || null,
        task_id: work.task_id || null,
        bed_id: work.bed_id || null,
        bed_row_id: work.bed_row_id || null,
        zone_id: work.zone_id || null,
        field_row_id: work.field_row_id || null,
        work_type: work.work_type,
        work_date: work.work_date,
        area_m2: work.area_m2,
        duration_minutes: work.duration_minutes ?? null,
        depth_cm: work.depth_cm ?? null,
        equipment_type: work.equipment_type || null,
        equipment_attachment: work.equipment_attachment || null,
        work_metadata: work.work_metadata || null,
        weather_conditions: work.weather_conditions || null,
        operator_name: work.operator_name || null,
        notes: work.notes || null,
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapMechanicalWorkFromDB(data);
  }

  async updateMechanicalWork(id: string, updates: Partial<MechanicalWorkRecord>): Promise<MechanicalWorkRecord> {
    const client = this.ensureClient();
    const dbData: any = {};

    if (updates.garden_id !== undefined) dbData.garden_id = updates.garden_id || null;
    if (updates.task_id !== undefined) dbData.task_id = updates.task_id || null;
    if (updates.bed_id !== undefined) dbData.bed_id = updates.bed_id || null;
    if (updates.bed_row_id !== undefined) dbData.bed_row_id = updates.bed_row_id || null;
    if (updates.zone_id !== undefined) dbData.zone_id = updates.zone_id || null;
    if (updates.field_row_id !== undefined) dbData.field_row_id = updates.field_row_id || null;
    if (updates.work_type !== undefined) dbData.work_type = updates.work_type;
    if (updates.work_date !== undefined) dbData.work_date = updates.work_date;
    if (updates.area_m2 !== undefined) dbData.area_m2 = updates.area_m2;
    if ('duration_minutes' in updates) dbData.duration_minutes = updates.duration_minutes ?? null;
    if ('depth_cm' in updates) dbData.depth_cm = updates.depth_cm ?? null;
    if (updates.equipment_type !== undefined) dbData.equipment_type = updates.equipment_type || null;
    if (updates.equipment_attachment !== undefined) dbData.equipment_attachment = updates.equipment_attachment || null;
    if (updates.work_metadata !== undefined) dbData.work_metadata = updates.work_metadata || null;
    if (updates.weather_conditions !== undefined) dbData.weather_conditions = updates.weather_conditions || null;
    if (updates.operator_name !== undefined) dbData.operator_name = updates.operator_name || null;
    if (updates.notes !== undefined) dbData.notes = updates.notes || null;

    const { data, error } = await client
      .from('mechanical_work_register')
      .update(dbData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapMechanicalWorkFromDB(data);
  }

  async deleteMechanicalWork(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('mechanical_work_register')
      .delete()
      .eq('id', id).select('id').single();

    if (error) throw error;
  }

  // Fertilizer Inventory
  async getFertilizerInventory(gardenId: string): Promise<FertilizerInventoryItemDB[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('fertilizer_inventory')
      .select('*')
      .eq('garden_id', gardenId)
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id, garden_id: row.garden_id, product_id: row.product_id,
      product_name: row.fertilizer_name, product_type: row.fertilizer_type === 'chemical' ? 'mineral' : row.fertilizer_type,
      category: row.category || row.fertilizer_type, npk: row.npk || { n: row.nitrogen_n, p: row.phosphorus_p, k: row.potassium_k },
      quantity: row.quantity, unit: row.quantity_unit,
      expiry_date: row.expiry_date, cost_per_unit: row.unit_cost, supplier: row.manufacturer, notes: row.notes,
      created_at: row.created_at, updated_at: row.updated_at,
    })) as FertilizerInventoryItemDB[];
  }

  async getFertilizerInventoryItem(id: string): Promise<FertilizerInventoryItemDB | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('fertilizer_inventory')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return (await this.getFertilizerInventory(data.garden_id)).find(item => item.id === id) || null;
  }

  async createFertilizerInventoryItem(
    item: Omit<FertilizerInventoryItemDB, 'id' | 'created_at' | 'updated_at'>
  ): Promise<FertilizerInventoryItemDB> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('Authenticated user required for fertilizer inventory');
    const payload: any = {
      user_id: user.id, garden_id: item.garden_id, product_id: item.product_id,
      fertilizer_name: item.product_name,
      fertilizer_type: item.product_type === 'mineral' ? 'mineral' : item.product_type === 'organic' ? 'organic' : 'mixed',
      category: item.category, npk: item.npk,
      nitrogen_n: item.npk?.n, phosphorus_p: item.npk?.p, potassium_k: item.npk?.k,
      quantity: item.quantity, quantity_unit: item.unit, expiry_date: item.expiry_date,
      unit_cost: item.cost_per_unit, manufacturer: item.supplier, notes: item.notes,
    };
    const { data, error } = await client
      .from('fertilizer_inventory')
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return (await this.getFertilizerInventoryItem(data.id)) as FertilizerInventoryItemDB;
  }

  async updateFertilizerInventoryItem(
    id: string,
    updates: Partial<FertilizerInventoryItemDB>
  ): Promise<FertilizerInventoryItemDB> {
    const client = this.ensureClient();
    const payload: any = {};
    if (updates.product_id !== undefined) payload.product_id = updates.product_id;
    if (updates.product_name !== undefined) payload.fertilizer_name = updates.product_name;
    if (updates.product_type !== undefined) payload.fertilizer_type = updates.product_type === 'mineral' ? 'mineral' : updates.product_type === 'organic' ? 'organic' : 'mixed';
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.npk !== undefined) { payload.npk = updates.npk; payload.nitrogen_n = updates.npk?.n; payload.phosphorus_p = updates.npk?.p; payload.potassium_k = updates.npk?.k; }
    if (updates.quantity !== undefined) payload.quantity = updates.quantity;
    if (updates.unit !== undefined) payload.quantity_unit = updates.unit;
    if (updates.expiry_date !== undefined) payload.expiry_date = updates.expiry_date;
    if (updates.cost_per_unit !== undefined) payload.unit_cost = updates.cost_per_unit;
    if (updates.supplier !== undefined) payload.manufacturer = updates.supplier;
    if (updates.notes !== undefined) payload.notes = updates.notes;
    const { data, error } = await client
      .from('fertilizer_inventory')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return (await this.getFertilizerInventoryItem(data.id)) as FertilizerInventoryItemDB;
  }

  async deleteFertilizerInventoryItem(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.from('fertilizer_inventory').delete().eq('id', id);
    if (error) throw error;
  }

  // Phyto Inventory
  async getPhytoInventory(gardenId: string): Promise<PhytoInventoryItemDB[]> {
    const client = this.ensureClient();
    const rows: PhytoInventoryItemDB[] = [];
    // Le pagine ordinate per identificativo restano stabili se cambia il saldo di un lotto.
    const pageSize = 100;
    for (;;) {
      const { data, error } = await client.from('phyto_inventory').select('*')
        .eq('garden_id', gardenId).order('id').range(rows.length, rows.length + pageSize - 1);
      if (error) throw error;
      rows.push(...(data ?? []) as PhytoInventoryItemDB[]);
      if ((data?.length ?? 0) < pageSize) break;
    }
    return rows.sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  }

  async getPhytoInventoryItem(id: string): Promise<PhytoInventoryItemDB | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('phyto_inventory')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return (data || null) as any;
  }

  async createPhytoInventoryItem(
    item: Omit<PhytoInventoryItemDB, 'id' | 'created_at' | 'updated_at'>
  ): Promise<PhytoInventoryItemDB> {
    const client = this.ensureClient();
    const payload: any = { ...item };
    const { data, error } = await client
      .from('phyto_inventory')
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return data as any;
  }

  async updatePhytoInventoryItem(id: string, updates: Partial<PhytoInventoryItemDB>): Promise<PhytoInventoryItemDB> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('phyto_inventory')
      .update(updates as any)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as any;
  }

  async deletePhytoInventoryItem(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.from('phyto_inventory').delete().eq('id', id);
    if (error) throw error;
  }

  // Compost Logs
  async getCompostLogs(gardenId: string): Promise<CompostLogDB[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('compost_logs')
      .select('*')
      .eq('garden_id', gardenId)
      .order('start_date', { ascending: false });
    if (error) throw error;
    return (data || []) as any;
  }

  async getCompostLog(id: string): Promise<CompostLogDB | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('compost_logs')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return (data || null) as any;
  }

  async createCompostLog(log: Omit<CompostLogDB, 'id' | 'created_at' | 'updated_at'>): Promise<CompostLogDB> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('compost_logs')
      .insert(log as any)
      .select()
      .single();
    if (error) throw error;
    return data as any;
  }

  async updateCompostLog(id: string, updates: Partial<CompostLogDB>): Promise<CompostLogDB> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('compost_logs')
      .update(updates as any)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as any;
  }

  async deleteCompostLog(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.from('compost_logs').delete().eq('id', id);
    if (error) throw error;
  }

  // Fertilizer Application Logs
  async getFertilizerApplicationLogs(
    gardenId: string,
    options?: { taskId?: string; bedId?: string; from?: string; to?: string }
  ): Promise<FertilizerApplicationLogDB[]> {
    const client = this.ensureClient();
    let query = client
      .from('fertilizer_application_logs')
      .select('*')
      .eq('garden_id', gardenId);

    if (options?.taskId) query = query.eq('task_id', options.taskId);
    if (options?.bedId) query = query.eq('bed_id', options.bedId);
    if (options?.from) query = query.gte('application_date', options.from);
    if (options?.to) query = query.lte('application_date', options.to);

    const { data, error } = await query.order('application_date', { ascending: false });
    if (error) throw error;
    return this.mapFertilizerApplicationLogsFromDB(data || []);
  }

  async getFertilizerApplicationLog(id: string): Promise<FertilizerApplicationLogDB | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('fertilizer_application_logs')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? this.mapFertilizerApplicationLogFromDB(data) : null;
  }

  async createFertilizerApplicationLog(
    log: Omit<FertilizerApplicationLogDB, 'id' | 'createdAt'>
  ): Promise<FertilizerApplicationLogDB> {
    const client = this.ensureClient();
    const dbLog = this.mapFertilizerApplicationLogToDB(log);
    if (log.plannerExecutionId) dbLog.planner_execution_id = log.plannerExecutionId;
    const { data, error } = await client
      .from('fertilizer_application_logs')
      .insert(dbLog)
      .select()
      .single();
    if (error?.code === '23505' && log.plannerExecutionId) {
      const existing = await client.from('fertilizer_application_logs').select('*')
        .eq('garden_id', log.gardenId).eq('planner_execution_id', log.plannerExecutionId).maybeSingle();
      if (existing.data) return this.mapFertilizerApplicationLogFromDB(existing.data);
    }
    if (error) throw error;
    return this.mapFertilizerApplicationLogFromDB(data);
  }

  async updateFertilizerApplicationLog(
    id: string,
    updates: Partial<FertilizerApplicationLogDB>
  ): Promise<FertilizerApplicationLogDB> {
    const client = this.ensureClient();
    const dbUpdates = this.mapFertilizerApplicationLogToDB(updates);
    const { data, error } = await client
      .from('fertilizer_application_logs')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return this.mapFertilizerApplicationLogFromDB(data);
  }

  async deleteFertilizerApplicationLog(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client.from('fertilizer_application_logs').delete().eq('id', id);
    if (error) throw error;
  }

  private mapMechanicalWorkFromDB(db: any): MechanicalWorkRecord {
    return {
      id: db.id,
      user_id: db.user_id,
      garden_id: db.garden_id,
      task_id: db.task_id || undefined,
      bed_id: db.bed_id || undefined,
      bed_row_id: db.bed_row_id || undefined,
      zone_id: db.zone_id || undefined,
      field_row_id: db.field_row_id || undefined,
      work_type: db.work_type,
      work_date: db.work_date,
      area_m2: parseFloat(db.area_m2),
      duration_minutes: db.duration_minutes ?? undefined,
      depth_cm: db.depth_cm != null ? parseFloat(db.depth_cm) : undefined,
      equipment_type: db.equipment_type,
      equipment_attachment: db.equipment_attachment,
      work_metadata: db.work_metadata,
      weather_conditions: db.weather_conditions,
      operator_name: db.operator_name,
      notes: db.notes,
      created_at: db.created_at,
    };
  }

  // Farm registry
  async getFarmProfiles(): Promise<FarmProfile[]> {
    const { data, error } = await this.ensureClient().from('farm_profiles').select('*').order('legal_name');
    if (error) throw error;
    return data ?? [];
  }

  async upsertFarmProfile(input: FarmProfileInput): Promise<FarmProfile> {
    const { id, cuaa, legal_name, vat_number, address, municipality, province, istat_code,
      organic_operator_code, certification_body, production_sectors, logo_png, company_history,
      notes, website, facebook, twitter, youtube, google_plus } = input;
    const values = { legal_name, vat_number, address, municipality, province, istat_code,
      organic_operator_code, certification_body, production_sectors, logo_png, company_history,
      notes, website, facebook, twitter, youtube, google_plus,
      ...(input.notebook_identity === undefined ? {} : { notebook_identity: input.notebook_identity }) };
    const table = this.ensureClient().from('farm_profiles');
    const query = id ? table.update(values).eq('id', id).eq('cuaa', cuaa) : table.insert({ ...values, cuaa });
    const { data, error } = await query.select().single();
    if (error) throw error;
    return data;
  }

  async getFarmParcels(gardenId: string): Promise<FarmParcel[]> {
    const client = this.ensureClient();
    const result: FarmParcel[] = [];
    // CSV imports may exceed the server's default response size.
    while (true) {
      const { data, error, count } = await client.from('farm_parcels').select('*', { count: 'exact' })
        .eq('garden_id', gardenId).order('name').order('id').range(result.length, result.length + 499);
      if (error) throw error;
      if (!data?.length) return result;
      result.push(...data);
      if (count !== null && result.length >= count) return result;
    }
  }

  async upsertFarmParcel(input: FarmParcelInput): Promise<FarmParcel> {
    const { id, garden_id, farm_id, source, name, pcg_reference, cadastral_municipality, sheet, parcel, subparcel,
      area_ha, field_row_id, zone_id } = input;
    const values = { name, pcg_reference, cadastral_municipality, sheet, parcel, subparcel, area_ha, field_row_id, zone_id,
      belfiore_code: input.belfiore_code, census_section: input.census_section };
    const table = this.ensureClient().from('farm_parcels');
    const query = id ? table.update(values).eq('id', id).eq('garden_id', garden_id).eq('farm_id', farm_id)
      : table.insert({ ...values, garden_id, farm_id, source });
    const { data, error } = await query.select().single();
    if (error) throw error;
    return data;
  }

  async importFarmParcels(parcels: FarmParcelInput[]): Promise<void> {
    if (!parcels.length) return;
    const { error } = await this.ensureClient().from('farm_parcels').insert(parcels);
    if (error) throw error;
  }

  // Treatments
  async getTreatments(gardenId?: string, options?: { dateFrom?: string; dateTo?: string }): Promise<TreatmentRecordDB[]> {
    const client = this.ensureClient();
    let query = client
      .from('treatment_register')
      .select('*', { count: 'exact' })
      .is('voided_at', null)
      .order('treatment_date', { ascending: false }).order('id');

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }
    if (options?.dateFrom) {
      query = query.gte('treatment_date', options.dateFrom);
    }
    if (options?.dateTo) {
      query = query.lte('treatment_date', options.dateTo);
    }

    const data = await nutritionPages((start, end) => query.range(start, end));
    return data.map(db => this.mapTreatmentFromDB(db));
  }

  async getTreatment(id: string): Promise<TreatmentRecordDB | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('treatment_register')
      .select('*')
      .is('voided_at', null)
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapTreatmentFromDB(data);
  }

  async createTreatment(treatment: Omit<TreatmentRecordDB, 'id' | 'user_id' | 'created_at'>): Promise<TreatmentRecordDB> {
    if (treatment.planner_execution_id) {
      const missing = missingTreatmentFields(treatment, true);
      if (missing.length) throw new Error('Completa i dati obbligatori del trattamento · ' + missing.join(', '));
    }

    validateTreatmentWater(treatment.water_volume_hl_per_ha, treatment.total_water_hl, treatment.water_application_mode);
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await client
      .from('treatment_register')
      .insert({
        user_id: user.id,
        planner_execution_id: treatment.planner_execution_id,
        production_unit_ids: treatment.production_unit_ids,
        water_application_mode: treatment.water_application_mode ?? undefined,
        water_volume_hl_per_ha: treatment.water_volume_hl_per_ha ?? undefined,
        total_water_hl: treatment.total_water_hl ?? undefined,
        garden_id: treatment.garden_id || null,
        task_id: treatment.task_id || null,
        bed_id: (treatment as any).bed_id || null,
        bed_row_id: (treatment as any).bed_row_id || null,
        zone_id: (treatment as any).zone_id || null,
        field_row_id: (treatment as any).field_row_id || null,
        crop_name: treatment.crop_name,
        treatment_date: treatment.treatment_date,
        application_time: treatment.application_time || null,
        product_name: treatment.product_name,
        active_ingredient: treatment.active_ingredient || null,
        eppo_code: treatment.eppo_code || null,
        target_pest: treatment.target_pest || null,
        operator_id: treatment.operator_id || null,
        dosage: treatment.dosage || null,
        dosage_unit: treatment.dosage_unit || null,
        area_identification_method: treatment.area_identification_method ?? null,
        surface_type: treatment.surface_type ?? null,
        use_type: treatment.use_type ?? null,
        structure_ref: treatment.structure_ref ?? null,
        structure_volume_m3: treatment.structure_volume_m3 ?? null,
        structure_surface_m2: treatment.structure_surface_m2 ?? null,
        seed_quantity: treatment.seed_quantity ?? null,
        seed_quantity_unit: treatment.seed_quantity_unit ?? null,
        seed_lot_code: treatment.seed_lot_code ?? null,
        area_treated: treatment.area_treated || null,
        method: treatment.method || null,
        reason: treatment.reason || null,
        treatment_type: treatment.treatment_type || null,
        certification_compliance: treatment.certification_compliance || [],
        organic_approved: treatment.organic_approved ?? null,
        registration_number: treatment.registration_number || null,
        product_lot_code: treatment.product_lot_code || null,
        pre_harvest_interval_days: treatment.pre_harvest_interval_days ?? null,
        effectiveness_score: treatment.effectiveness_score ?? null,
        outcome_recorded_at: treatment.outcome_recorded_at || null,
        outcome_notes: treatment.outcome_notes || null,
        weather_conditions: treatment.weather_conditions || null,
        operator_name: treatment.operator_name || null,
        notes: treatment.notes || null,
      })
      .select()
      .single();

    if (error) {
      checkTreatmentWaterSchema(error);
      checkTreatmentUnitSchema(error);
    }
    if (error?.code === '23505' && treatment.planner_execution_id && treatment.garden_id) {
      const existing = await client.from('treatment_register').select('*')
        .eq('garden_id', treatment.garden_id).eq('planner_execution_id', treatment.planner_execution_id).maybeSingle();
      if (existing.data) return this.mapTreatmentFromDB(existing.data);
    }
    if (error) throw error;
    return this.mapTreatmentFromDB(data);
  }

  async updateTreatment(id: string, updates: Partial<TreatmentRecordDB>): Promise<TreatmentRecordDB> {
    validateTreatmentWater(updates.water_volume_hl_per_ha, updates.total_water_hl, updates.water_application_mode);
    const client = this.ensureClient();
    const dbData: any = {};

    if (updates.water_application_mode !== undefined) dbData.water_application_mode = updates.water_application_mode;
    if (updates.water_volume_hl_per_ha !== undefined) dbData.water_volume_hl_per_ha = updates.water_volume_hl_per_ha;
    if (updates.total_water_hl !== undefined) dbData.total_water_hl = updates.total_water_hl;
    if (updates.garden_id !== undefined) dbData.garden_id = updates.garden_id || null;
    if (updates.task_id !== undefined) dbData.task_id = updates.task_id || null;
    if ((updates as any).bed_id !== undefined) dbData.bed_id = (updates as any).bed_id || null;
    if ((updates as any).bed_row_id !== undefined) dbData.bed_row_id = (updates as any).bed_row_id || null;
    if ((updates as any).zone_id !== undefined) dbData.zone_id = (updates as any).zone_id || null;
    if ((updates as any).field_row_id !== undefined) dbData.field_row_id = (updates as any).field_row_id || null;
    if (updates.crop_name !== undefined) dbData.crop_name = updates.crop_name;
    if (updates.treatment_date !== undefined) dbData.treatment_date = updates.treatment_date;
    if (updates.product_name !== undefined) dbData.product_name = updates.product_name;
    if (updates.active_ingredient !== undefined) dbData.active_ingredient = updates.active_ingredient || null;
    if (updates.dosage !== undefined) dbData.dosage = updates.dosage || null;
    if (updates.dosage_unit !== undefined) dbData.dosage_unit = updates.dosage_unit || null;
    if (updates.area_treated !== undefined) dbData.area_treated = updates.area_treated || null;
    if (updates.method !== undefined) dbData.method = updates.method || null;
    if (updates.reason !== undefined) dbData.reason = updates.reason || null;
    if (updates.treatment_type !== undefined) dbData.treatment_type = updates.treatment_type || null;
    if (updates.certification_compliance !== undefined) dbData.certification_compliance = updates.certification_compliance || [];
    if (updates.organic_approved !== undefined) dbData.organic_approved = updates.organic_approved;
    if (updates.registration_number !== undefined) dbData.registration_number = updates.registration_number || null;
    if (updates.product_lot_code !== undefined) dbData.product_lot_code = updates.product_lot_code || null;
    if (updates.pre_harvest_interval_days !== undefined) dbData.pre_harvest_interval_days = updates.pre_harvest_interval_days ?? null;
    if (updates.effectiveness_score !== undefined) dbData.effectiveness_score = updates.effectiveness_score;
    if (updates.outcome_recorded_at !== undefined) dbData.outcome_recorded_at = updates.outcome_recorded_at || null;
    if (updates.outcome_notes !== undefined) dbData.outcome_notes = updates.outcome_notes || null;
    if (updates.weather_conditions !== undefined) dbData.weather_conditions = updates.weather_conditions || null;
    if (updates.operator_name !== undefined) dbData.operator_name = updates.operator_name || null;
    if (updates.notes !== undefined) dbData.notes = updates.notes || null;

    const { data, error } = await client
      .from('treatment_register')
      .update(dbData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      checkTreatmentWaterSchema(error);
      throw error;
    }
    return this.mapTreatmentFromDB(data);
  }

  async deleteTreatment(): Promise<void> {
    throw new Error('Per annullare una registrazione specifica il motivo nel Quaderno di campagna.');
  }

  private mapTreatmentFromDB(db: any): TreatmentRecordDB {
    return {
      id: db.id,
      user_id: db.user_id,
      garden_id: db.garden_id,
      task_id: db.task_id || undefined,
      bed_id: db.bed_id || undefined,
      bed_row_id: db.bed_row_id || undefined,
      zone_id: db.zone_id || undefined,
      field_row_id: db.field_row_id || undefined,
      parcel_id: db.parcel_id ?? undefined,
      parcel_label: db.parcel_label ?? undefined,
      water_application_mode: db.water_application_mode ?? undefined,
      water_volume_hl_per_ha: db.water_volume_hl_per_ha ?? undefined,
      revision_no: db.revision_no,
      total_water_hl: db.total_water_hl ?? undefined,
      production_unit_ids: db.production_unit_ids ?? undefined,
      production_unit_labels: db.production_unit_labels ?? undefined,
      crop_name: db.crop_name,
      treatment_date: db.treatment_date,
      application_time: db.application_time || undefined,
      eppo_code: db.eppo_code ?? undefined,
      bbch_stage: db.bbch_stage ?? undefined,
      equipment_id: db.equipment_id ?? undefined,
      equipment_name: db.equipment_name ?? undefined,
      equipment_serial: db.equipment_serial ?? undefined,
      license_number: db.license_number ?? undefined,
      license_expiry: db.license_expiry ?? undefined,
      register_warnings: db.register_warnings ?? undefined,
      inventory_used: db.inventory_used ?? undefined,
      inventory_unit: db.inventory_unit ?? undefined,
      mixture_liters: db.mixture_liters ?? undefined,
      target_pest: db.target_pest || undefined,
      operator_id: db.operator_id || undefined,
      product_name: db.product_name,
      active_ingredient: db.active_ingredient,
      dosage: db.dosage ? parseFloat(db.dosage) : undefined,
      dosage_unit: db.dosage_unit,
      area_identification_method: db.area_identification_method ?? undefined,
      surface_type: db.surface_type ?? undefined,
      use_type: db.use_type ?? undefined,
      structure_ref: db.structure_ref ?? undefined,
      structure_volume_m3: db.structure_volume_m3 ?? undefined,
      structure_surface_m2: db.structure_surface_m2 ?? undefined,
      seed_quantity: db.seed_quantity ?? undefined,
      seed_quantity_unit: db.seed_quantity_unit ?? undefined,
      seed_lot_code: db.seed_lot_code ?? undefined,
      area_treated: db.area_treated ? parseFloat(db.area_treated) : undefined,
      method: db.method,
      reason: db.reason,
      treatment_type: db.treatment_type,
      certification_compliance: db.certification_compliance || [],
      organic_approved: db.organic_approved,
      registration_number: db.registration_number,
      product_lot_code: db.product_lot_code,
      pre_harvest_interval_days: db.pre_harvest_interval_days,
      effectiveness_score: db.effectiveness_score,
      outcome_recorded_at: db.outcome_recorded_at,
      outcome_notes: db.outcome_notes,
      weather_conditions: db.weather_conditions,
      operator_name: db.operator_name,
      notes: db.notes,
      created_at: db.created_at,
    };
  }

  // Custom Crops
  async getCustomCrops(gardenId?: string): Promise<CustomCrop[]> {
    const client = this.ensureClient();
    let query = client
      .from('custom_crops')
      .select('*')
      .order('created_at', { ascending: false });

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(db => this.mapCustomCropFromDB(db));
  }

  async getCustomCrop(id: string): Promise<CustomCrop | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('custom_crops')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapCustomCropFromDB(data);
  }

  async createCustomCrop(crop: Omit<CustomCrop, 'id' | 'user_id' | 'created_at' | 'updated_at'>): Promise<CustomCrop> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await client
      .from('custom_crops')
      .insert({
        user_id: user.id,
        garden_id: crop.garden_id || null,
        common_name: crop.common_name,
        scientific_name: crop.scientific_name || null,
        family: crop.family || null,
        initial_data: crop.initial_data || {},
        learned_patterns: crop.learned_patterns || {
          plantingTiming: { successfulDates: [], failedDates: [], confidence: 0 },
          harvestTiming: { successfulDates: [], confidence: 0 },
          successfulWorks: [],
          successfulTreatments: [],
          recurringProblems: []
        },
        stats: crop.stats || {
          totalPlantings: 0,
          totalHarvests: 0,
          successRate: 0
        }
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapCustomCropFromDB(data);
  }

  async updateCustomCrop(id: string, updates: Partial<CustomCrop>): Promise<CustomCrop> {
    const client = this.ensureClient();
    const dbData: any = {};

    if (updates.garden_id !== undefined) dbData.garden_id = updates.garden_id || null;
    if (updates.common_name !== undefined) dbData.common_name = updates.common_name;
    if (updates.scientific_name !== undefined) dbData.scientific_name = updates.scientific_name || null;
    if (updates.family !== undefined) dbData.family = updates.family || null;
    if (updates.initial_data !== undefined) dbData.initial_data = updates.initial_data;
    if (updates.learned_patterns !== undefined) dbData.learned_patterns = updates.learned_patterns;
    if (updates.stats !== undefined) dbData.stats = updates.stats;

    const { data, error } = await client
      .from('custom_crops')
      .update(dbData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapCustomCropFromDB(data);
  }

  async deleteCustomCrop(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('custom_crops')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  private mapCustomCropFromDB(db: any): CustomCrop {
    return {
      id: db.id,
      user_id: db.user_id,
      garden_id: db.garden_id,
      common_name: db.common_name,
      scientific_name: db.scientific_name,
      family: db.family,
      initial_data: db.initial_data,
      learned_patterns: db.learned_patterns || {
        plantingTiming: { successfulDates: [], failedDates: [], confidence: 0 },
        harvestTiming: { successfulDates: [], confidence: 0 },
        successfulWorks: [],
        successfulTreatments: [],
        recurringProblems: []
      },
      stats: db.stats || {
        totalPlantings: 0,
        totalHarvests: 0,
        successRate: 0
      },
      created_at: db.created_at,
      updated_at: db.updated_at,
    };
  }

  // Learning Events
  async recordLearningEvent(event: Omit<CropLearningEvent, 'id' | 'created_at'>): Promise<CropLearningEvent> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) throw new Error('User not authenticated');

    const { data, error } = await client
      .from('crop_learning_events')
      .insert({
        custom_crop_id: event.custom_crop_id || null,
        user_id: user.id,
        garden_id: event.garden_id || null,
        event_type: event.event_type,
        event_data: event.event_data,
        outcome: event.outcome || null
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapLearningEventFromDB(data);
  }

  async getLearningEvents(cropId: string): Promise<CropLearningEvent[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('crop_learning_events')
      .select('*')
      .eq('custom_crop_id', cropId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(db => this.mapLearningEventFromDB(db));
  }

  private mapLearningEventFromDB(db: any): CropLearningEvent {
    return {
      id: db.id,
      custom_crop_id: db.custom_crop_id,
      user_id: db.user_id,
      garden_id: db.garden_id,
      event_type: db.event_type,
      event_data: db.event_data,
      outcome: db.outcome,
      created_at: db.created_at,
    };
  }

  // Sistema Archetipi
  async getArchetypes(): Promise<CropArchetype[]> {
    // Archetipi sono dati statici, non vengono dal database
    const { archetypes } = await import('../../data/archetypes');
    return archetypes;
  }

  async getArchetype(id: ArchetypeId): Promise<CropArchetype | null> {
    const { getArchetypeById } = await import('../../data/archetypes');
    return getArchetypeById(id) || null;
  }

  async getProfile(archetypeId: ArchetypeId): Promise<CropProfile | null> {
    const { getProfileByArchetypeId } = await import('../../data/archetypeProfiles');
    return getProfileByArchetypeId(archetypeId) || null;
  }

  // Aliases
  async searchAlias(query: string, region?: string, province?: string): Promise<CropAlias | null> {
    const client = this.ensureClient();
    const { normalizeText } = await import('../../utils/textNormalizer');
    const normalizedQuery = normalizeText(query);

    // Cerca prima su alias_text (case-insensitive)
    let queryBuilder = client
      .from('crop_aliases')
      .select('*')
      .ilike('alias_text', query.trim());

    if (region) {
      queryBuilder = queryBuilder.eq('region', region);
    }
    if (province) {
      queryBuilder = queryBuilder.eq('province', province);
    }

    let { data, error } = await queryBuilder.order('confidence', { ascending: false }).limit(1);

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      return null;
    }
    if (error) throw error;
    if (data && data.length > 0) {
      return this.mapAliasFromDB(data[0]);
    }

    // Se non trovato, cerca su normalized_alias
    queryBuilder = client
      .from('crop_aliases')
      .select('*')
      .eq('normalized_alias', normalizedQuery);

    if (region) {
      queryBuilder = queryBuilder.eq('region', region);
    }
    if (province) {
      queryBuilder = queryBuilder.eq('province', province);
    }

    ({ data, error } = await queryBuilder.order('confidence', { ascending: false }).limit(1));

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      return null;
    }
    if (error) throw error;
    if (!data || data.length === 0) return null;

    return this.mapAliasFromDB(data[0]);
  }

  async createAlias(alias: Omit<CropAlias, 'id' | 'createdAt' | 'updatedAt' | 'usageCount'>): Promise<CropAlias> {
    const client = this.ensureClient();
    const { data: { user } } = await client.auth.getUser();
    const { normalizeText } = await import('../../utils/textNormalizer');

    // Auto-popola normalized_alias
    const normalizedAlias = normalizeText(alias.aliasText);

    const { data, error } = await client
      .from('crop_aliases')
      .insert({
        alias_text: alias.aliasText,
        normalized_alias: normalizedAlias,
        archetype_id: alias.archetypeId,
        region: alias.region || null,
        province: alias.province || null,
        confidence: alias.confidence || 1.0,
        created_by: alias.createdBy || user?.id || null,
        usage_count: 1
      })
      .select()
      .single();

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      throw new Error('Table crop_aliases not found. Please apply migration 03_plant_taxonomy.sql');
    }
    if (error) throw error;
    return this.mapAliasFromDB(data);
  }

  async updateAliasConfidence(aliasId: string, confidence: number): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('crop_aliases')
      .update({ confidence: Math.max(0, Math.min(1, confidence)) })
      .eq('id', aliasId);

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      throw new Error('Table crop_aliases not found. Please apply migration 03_plant_taxonomy.sql');
    }
    if (error) throw error;
  }

  async getAlias(aliasId: string): Promise<CropAlias | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('crop_aliases')
      .select('*')
      .eq('id', aliasId)
      .single();

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      return null;
    }
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return this.mapAliasFromDB(data);
  }

  async updateAlias(aliasId: string, updates: Partial<CropAlias>): Promise<CropAlias> {
    const client = this.ensureClient();
    const dbUpdates: any = {};

    if (updates.aliasText !== undefined) {
      dbUpdates.alias_text = updates.aliasText;
      // Aggiorna anche normalized_alias se aliasText cambia
      const { normalizeText } = await import('../../utils/textNormalizer');
      dbUpdates.normalized_alias = normalizeText(updates.aliasText);
    }
    if (updates.archetypeId !== undefined) dbUpdates.archetype_id = updates.archetypeId;
    if (updates.region !== undefined) dbUpdates.region = updates.region;
    if (updates.province !== undefined) dbUpdates.province = updates.province;
    if (updates.confidence !== undefined) dbUpdates.confidence = updates.confidence;
    if (updates.usageCount !== undefined) dbUpdates.usage_count = updates.usageCount;

    const { data, error } = await client
      .from('crop_aliases')
      .update(dbUpdates)
      .eq('id', aliasId)
      .select()
      .single();

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      throw new Error('Table crop_aliases not found. Please apply migration 03_plant_taxonomy.sql');
    }
    if (error) throw error;
    return this.mapAliasFromDB(data);
  }

  async getAliasesByArchetype(archetypeId: ArchetypeId): Promise<CropAlias[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('crop_aliases')
      .select('*')
      .eq('archetype_id', archetypeId)
      .order('usage_count', { ascending: false });

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      return [];
    }
    if (error) throw error;
    return (data || []).map(db => this.mapAliasFromDB(db));
  }

  async getAllAliases(): Promise<CropAlias[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('crop_aliases')
      .select('*')
      .order('usage_count', { ascending: false });

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table crop_aliases not found - migration 03_plant_taxonomy.sql may not be applied');
      return [];
    }
    if (error) throw error;
    return (data || []).map(db => this.mapAliasFromDB(db));
  }

  // Official Crops
  async getOfficialCrop(name: string): Promise<OfficialCrop | null> {
    const client = this.ensureClient();

    // Cerca prima su name (case-insensitive)
    let { data, error } = await client
      .from('official_crops')
      .select('*')
      .ilike('name', name)
      .limit(1)
      .single();

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table official_crops not found - migration 03_plant_taxonomy.sql may not be applied');
      return null;
    }
    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    if (data) {
      return this.mapOfficialCropFromDB(data);
    }

    // Se non trovato, cerca su normalized_name
    const { normalizeText } = await import('../../utils/textNormalizer');
    const normalizedName = normalizeText(name);

    ({ data, error } = await client
      .from('official_crops')
      .select('*')
      .eq('normalized_name', normalizedName)
      .limit(1)
      .single());

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table official_crops not found - migration 03_plant_taxonomy.sql may not be applied');
      return null;
    }
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }

    return data ? this.mapOfficialCropFromDB(data) : null;
  }

  async searchOfficialCrops(query: string): Promise<OfficialCrop[]> {
    const client = this.ensureClient();

    // Se query vuota, restituisci tutti i crops (limitato a 200 per performance fuzzy search)
    if (!query || query.trim().length === 0) {
      const { data, error } = await client
        .from('official_crops')
        .select('*')
        .order('name', { ascending: true })
        .limit(200);

      // PGRST205 = table not found (migration not applied)
      if (error && error.code === 'PGRST205') {
        console.warn('Table official_crops not found - migration 03_plant_taxonomy.sql may not be applied');
        return [];
      }
      if (error) throw error;
      return (data || []).map(db => this.mapOfficialCropFromDB(db));
    }

    // Cerca su name e normalized_name
    const { normalizeText } = await import('../../utils/textNormalizer');
    const normalizedQuery = normalizeText(query);

    const { data, error } = await client
      .from('official_crops')
      .select('*')
      .or(`name.ilike.%${query}%,normalized_name.eq.${normalizedQuery}`)
      .limit(50);

    // PGRST205 = table not found (migration not applied)
    if (error && error.code === 'PGRST205') {
      console.warn('Table official_crops not found - migration 03_plant_taxonomy.sql may not be applied');
      return [];
    }
    if (error) throw error;
    return (data || []).map(db => this.mapOfficialCropFromDB(db));
  }

  private mapAliasFromDB(db: any): CropAlias {
    return {
      id: db.id,
      aliasText: db.alias_text,
      archetypeId: db.archetype_id,
      region: db.region,
      province: db.province,
      confidence: Number(db.confidence),
      createdBy: db.created_by,
      usageCount: db.usage_count || 1,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapOfficialCropFromDB(db: any): OfficialCrop {
    return {
      id: db.id,
      name: db.name,
      archetypeId: db.archetype_id,
      profileOverrideId: db.profile_override_id,
      scientificName: db.scientific_name
    };
  }

  // Irrigation Systems
  async getIrrigationSystems(gardenId: string): Promise<IrrigationSystem[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_systems')
      .select('*')
      .eq('garden_id', gardenId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(db => this.mapIrrigationSystemFromDB(db));
  }

  async getIrrigationSystem(id: string): Promise<IrrigationSystem | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_systems')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapIrrigationSystemFromDB(data);
  }

  async createIrrigationSystem(system: Omit<IrrigationSystem, 'id' | 'createdAt' | 'updatedAt'>): Promise<IrrigationSystem> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_systems')
      .insert({
        garden_id: system.gardenId,
        name: system.name,
        type: system.type || 'Drip',
        water_source: system.waterSource || null,
        pressure_bar: system.pressureBar ?? null,
        has_timer: system.hasTimer ?? false,
        has_valve: system.hasValve ?? false,
        notes: system.notes || null,
        bed_ids: system.bedIds || null,
        row_ids: system.rowIds || null,
        cultivation_type: system.cultivationType || null
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationSystemFromDB(data);
  }

  async updateIrrigationSystem(id: string, updates: Partial<IrrigationSystem>): Promise<IrrigationSystem> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.type !== undefined) dbUpdates.type = updates.type;
    if (updates.waterSource !== undefined) dbUpdates.water_source = updates.waterSource || null;
    if (updates.pressureBar !== undefined) dbUpdates.pressure_bar = updates.pressureBar ?? null;
    if (updates.hasTimer !== undefined) dbUpdates.has_timer = updates.hasTimer;
    if (updates.hasValve !== undefined) dbUpdates.has_valve = updates.hasValve;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;
    if (updates.bedIds !== undefined) dbUpdates.bed_ids = updates.bedIds || null;
    if (updates.rowIds !== undefined) dbUpdates.row_ids = updates.rowIds || null;
    if (updates.cultivationType !== undefined) dbUpdates.cultivation_type = updates.cultivationType || null;

    const { data, error } = await client
      .from('irrigation_systems')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationSystemFromDB(data);
  }

  async deleteIrrigationSystem(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('irrigation_systems')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Irrigation Zones
  async getIrrigationZones(systemId: string): Promise<IrrigationZone[]>;
  async getIrrigationZones(systemId?: string, gardenId?: string): Promise<IrrigationZone[]>;
  async getIrrigationZones(systemId?: string, gardenId?: string): Promise<IrrigationZone[]> {
    const client = this.ensureClient();

    let query = client
      .from('irrigation_zones')
      .select('*');

    if (systemId) {
      query = query.eq('system_id', systemId);
    }
    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    if (!systemId && !gardenId) {
      throw new Error('getIrrigationZones requires systemId or gardenId');
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((db: any) => this.mapIrrigationZoneFromDB(db));
  }

  async getIrrigationZone(id: string): Promise<IrrigationZone | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_zones')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapIrrigationZoneFromDB(data);
  }

  async createIrrigationZone(zone: Omit<IrrigationZone, 'id' | 'createdAt' | 'updatedAt'>): Promise<IrrigationZone> {
    const client = this.ensureClient();

    let gardenId = zone.gardenId;
    if (!gardenId) {
      const { data: systemRow, error: systemError } = await client
        .from('irrigation_systems')
        .select('garden_id')
        .eq('id', zone.systemId)
        .single();
      if (systemError) throw systemError;
      gardenId = systemRow?.garden_id;
    }
    if (!gardenId) {
      throw new Error('Unable to resolve gardenId for irrigation zone');
    }

    const { data, error } = await client
      .from('irrigation_zones')
      .insert({
        system_id: zone.systemId,
        garden_id: gardenId,
        name: zone.name,
        area_sqm: zone.areaSqm ?? null,
        method: zone.method,
        flow_rate_lph: zone.flowRateLph,
        plant_types: zone.plantTypes || null,
        is_automated: zone.isAutomated ?? false,
        schedule: zone.schedule || null,
        last_watered_at: zone.lastWateredAt || null,
        valve_id: zone.valveId || null,
        bed_ids: zone.bedIds || [],
        plant_task_ids: zone.plantTaskIds || [],
        notes: zone.notes || null,
        calculated_from_components: zone.calculatedFromComponents || false
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationZoneFromDB(data);
  }

  async updateIrrigationZone(id: string, updates: Partial<IrrigationZone>): Promise<IrrigationZone> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.gardenId !== undefined) dbUpdates.garden_id = updates.gardenId || null;
    if (updates.areaSqm !== undefined) dbUpdates.area_sqm = updates.areaSqm ?? null;
    if (updates.method !== undefined) dbUpdates.method = updates.method;
    if (updates.flowRateLph !== undefined) dbUpdates.flow_rate_lph = updates.flowRateLph;
    if (updates.plantTypes !== undefined) dbUpdates.plant_types = updates.plantTypes || null;
    if (updates.isAutomated !== undefined) dbUpdates.is_automated = updates.isAutomated;
    if (updates.schedule !== undefined) dbUpdates.schedule = updates.schedule || null;
    if (updates.lastWateredAt !== undefined) dbUpdates.last_watered_at = updates.lastWateredAt || null;
    if (updates.valveId !== undefined) dbUpdates.valve_id = updates.valveId || null;
    if (updates.bedIds !== undefined) dbUpdates.bed_ids = updates.bedIds;
    if (updates.plantTaskIds !== undefined) dbUpdates.plant_task_ids = updates.plantTaskIds;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;
    if (updates.calculatedFromComponents !== undefined) dbUpdates.calculated_from_components = updates.calculatedFromComponents;

    const { data, error } = await client
      .from('irrigation_zones')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationZoneFromDB(data);
  }

  async deleteIrrigationZone(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('irrigation_zones')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Irrigation Components
  async getIrrigationComponents(zoneId: string): Promise<IrrigationComponent[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_components')
      .select('*')
      .eq('zone_id', zoneId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(db => this.mapIrrigationComponentFromDB(db));
  }

  async getIrrigationComponent(id: string): Promise<IrrigationComponent | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_components')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapIrrigationComponentFromDB(data);
  }

  async createIrrigationComponent(component: Omit<IrrigationComponent, 'id' | 'createdAt'>): Promise<IrrigationComponent> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('irrigation_components')
      .insert({
        zone_id: component.zoneId,
        type: component.type,
        length_meters: component.lengthMeters || null,
        flow_rate_per_meter_lph: component.flowRatePerMeterLph || null,
        dripper_spacing: component.dripperSpacing || null,
        dripper_flow_rate_lph: component.dripperFlowRateLph || null,
        quantity: component.quantity || null,
        flow_rate_lph: component.flowRateLph || null,
        brand: component.brand || null,
        model: component.model || null,
        notes: component.notes || null
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationComponentFromDB(data);
  }

  async updateIrrigationComponent(id: string, updates: Partial<IrrigationComponent>): Promise<IrrigationComponent> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.type !== undefined) dbUpdates.type = updates.type;
    if (updates.lengthMeters !== undefined) dbUpdates.length_meters = updates.lengthMeters || null;
    if (updates.flowRatePerMeterLph !== undefined) dbUpdates.flow_rate_per_meter_lph = updates.flowRatePerMeterLph || null;
    if (updates.dripperSpacing !== undefined) dbUpdates.dripper_spacing = updates.dripperSpacing || null;
    if (updates.dripperFlowRateLph !== undefined) dbUpdates.dripper_flow_rate_lph = updates.dripperFlowRateLph || null;
    if (updates.quantity !== undefined) dbUpdates.quantity = updates.quantity || null;
    if (updates.flowRateLph !== undefined) dbUpdates.flow_rate_lph = updates.flowRateLph || null;
    if (updates.brand !== undefined) dbUpdates.brand = updates.brand || null;
    if (updates.model !== undefined) dbUpdates.model = updates.model || null;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;

    const { data, error } = await client
      .from('irrigation_components')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapIrrigationComponentFromDB(data);
  }

  async deleteIrrigationComponent(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('irrigation_components')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Watering Logs
  async getWateringLogs(zoneId: string, startDate?: string, endDate?: string): Promise<WateringLog[]>;
  async getWateringLogs(zoneId?: string, gardenId?: string, dateRange?: { from: string; to: string }): Promise<WateringLog[]>;
  async getWateringLogs(
    zoneId?: string,
    arg2?: string,
    arg3?: string | { from: string; to: string }
  ): Promise<WateringLog[]> {
    const client = this.ensureClient();

    let query = client
      .from('watering_logs')
      .select('*');

    // Signature A: (zoneId, startDate?, endDate?)
    if (zoneId && (typeof arg3 === 'string' || arg3 === undefined)) {
      const startDate = arg2;
      const endDate = arg3;
      query = query.eq('zone_id', zoneId);

      if (startDate) query = query.gte('date', startDate);
      if (endDate) query = query.lte('date', endDate);
    } else {
      // Signature B: (zoneId?, gardenId?, dateRange?)
      const gardenId = arg2;
      const dateRange = typeof arg3 === 'object' ? arg3 : undefined;

      if (zoneId) query = query.eq('zone_id', zoneId);
      if (gardenId) query = query.eq('garden_id', gardenId);

      if (!zoneId && !gardenId) {
        throw new Error('getWateringLogs requires zoneId or gardenId');
      }

      if (dateRange?.from) query = query.gte('date', dateRange.from);
      if (dateRange?.to) query = query.lte('date', dateRange.to);
    }

    const { data, error } = await query.order('date', { ascending: false });
    if (error) throw error;
    return (data || []).map((db: any) => this.mapWateringLogFromDB(db));
  }

  async getWateringLog(id: string): Promise<WateringLog | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('watering_logs')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return this.mapWateringLogFromDB(data);
  }

  async logWatering(log: Omit<WateringLog, 'id' | 'createdAt'>): Promise<WateringLog> {
    const client = this.ensureClient();

    let gardenId = log.gardenId;
    if (!gardenId) {
      const { data: zoneRow, error: zoneError } = await client
        .from('irrigation_zones')
        .select('garden_id')
        .eq('id', log.zoneId)
        .single();
      if (zoneError) throw zoneError;
      gardenId = zoneRow?.garden_id;
    }
    if (!gardenId) {
      throw new Error('Unable to resolve gardenId for watering log');
    }

    const wateredAt = log.wateredAt || new Date().toISOString();

    const { data, error } = await client
      .from('watering_logs')
      .insert({
        zone_id: log.zoneId,
        garden_id: gardenId,
        task_id: log.taskId || null,
        bed_id: log.bedId || null,
        bed_row_id: log.rowId || null,
        field_row_id: log.fieldRowId || null,
        plant_ids: log.plantIds || null,
        plants_affected: log.plantsAffected ?? null,
        water_per_plant_liters: log.waterPerPlantLiters ?? null,
        watered_at: wateredAt,
        date: log.date,
        duration_minutes: log.durationMinutes,
        liters_applied: log.litersApplied,
        method: log.method,
        weather_condition: log.weatherCondition || null,
        soil_moisture_before: log.soilMoistureBefore ?? null,
        soil_moisture_after: log.soilMoistureAfter ?? null,
        air_temperature_c: log.airTemperatureC ?? null,
        notes: log.notes || null,
        valve_id: log.valveId || null,
        completed: log.completed
      })
      .select()
      .single();

    if (error) throw error;
    return this.mapWateringLogFromDB(data);
  }

  async createWateringLog(log: Omit<WateringLog, 'id' | 'createdAt'>): Promise<WateringLog> {
    return this.logWatering(log);
  }

  async updateWateringLog(id: string, updates: Partial<WateringLog>): Promise<WateringLog> {
    const client = this.ensureClient();
    const dbUpdates: any = {};
    if (updates.date !== undefined) dbUpdates.date = updates.date;
    if (updates.taskId !== undefined) dbUpdates.task_id = updates.taskId || null;
    if (updates.bedId !== undefined) dbUpdates.bed_id = updates.bedId || null;
    if (updates.rowId !== undefined) dbUpdates.bed_row_id = updates.rowId || null;
    if (updates.fieldRowId !== undefined) dbUpdates.field_row_id = updates.fieldRowId || null;
    if (updates.plantIds !== undefined) dbUpdates.plant_ids = updates.plantIds || null;
    if (updates.plantsAffected !== undefined) dbUpdates.plants_affected = updates.plantsAffected ?? null;
    if (updates.waterPerPlantLiters !== undefined) dbUpdates.water_per_plant_liters = updates.waterPerPlantLiters ?? null;
    if (updates.durationMinutes !== undefined) dbUpdates.duration_minutes = updates.durationMinutes;
    if (updates.litersApplied !== undefined) dbUpdates.liters_applied = updates.litersApplied;
    if (updates.method !== undefined) dbUpdates.method = updates.method;
    if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;
    if (updates.valveId !== undefined) dbUpdates.valve_id = updates.valveId || null;
    if (updates.completed !== undefined) dbUpdates.completed = updates.completed;

    const { data, error } = await client
      .from('watering_logs')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapWateringLogFromDB(data);
  }

  async deleteWateringLog(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('watering_logs')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // ============================================
  // GARDEN ZONES (Advanced Multi-Zone Management)
  // ============================================
  async getGardenZones(gardenId: string): Promise<GardenZone[]> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_zones')
      .select('*')
      .eq('garden_id', gardenId)
      .order('order_index', { ascending: true });

    if (error) throw error;
    return (data || []).map((db) => this.mapGardenZoneFromDB(db));
  }

  async getGardenZone(id: string): Promise<GardenZone | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('garden_zones')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? this.mapGardenZoneFromDB(data) : null;
  }

  async createGardenZone(zone: Omit<GardenZone, 'id' | 'createdAt' | 'updatedAt'>): Promise<GardenZone> {
    const client = this.ensureClient();
    const dbZone = this.mapGardenZoneToDB(zone);
    const { data, error } = await client
      .from('garden_zones')
      .insert(dbZone)
      .select()
      .single();

    if (error) throw error;
    return this.mapGardenZoneFromDB(data);
  }

  async updateGardenZone(id: string, updates: Partial<GardenZone>): Promise<GardenZone> {
    const client = this.ensureClient();
    const dbUpdates = this.mapGardenZoneToDB(updates as GardenZone);
    const { data, error } = await client
      .from('garden_zones')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapGardenZoneFromDB(data);
  }

  async deleteGardenZone(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('garden_zones')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // ============================================
  // FIELD ROWS (Open Field Rows)
  // ============================================
  async getFieldRows(gardenId?: string, zoneId?: string): Promise<FieldRow[]> {
    const client = this.ensureClient();
    let query = client.from('field_rows').select('*');

    if (gardenId) query = query.eq('garden_id', gardenId);
    if (zoneId) query = query.eq('zone_id', zoneId);

    const { data, error } = await query.order('row_number', { ascending: true });

    if (error) throw error;
    return (data || []).map((db) => this.mapFieldRowFromDB(db));
  }

  async getFieldRow(id: string): Promise<FieldRow | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('field_rows')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? this.mapFieldRowFromDB(data) : null;
  }

  async createFieldRow(row: Omit<FieldRow, 'id' | 'createdAt' | 'updatedAt'>): Promise<FieldRow> {
    const client = this.ensureClient();
    const dbRow = this.mapFieldRowToDB(row);
    const { data, error } = await client
      .from('field_rows')
      .insert(dbRow)
      .select()
      .single();

    if (error) throw error;
    return this.mapFieldRowFromDB(data);
  }

  async updateFieldRow(id: string, updates: Partial<FieldRow>): Promise<FieldRow> {
    const client = this.ensureClient();
    const dbUpdates = this.mapFieldRowToDB(updates as FieldRow);
    const { data, error } = await client
      .from('field_rows')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapFieldRowFromDB(data);
  }

  async deleteFieldRow(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('field_rows')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // ============================================
  // PLANTING BATCHES (Scalar Planting Tracking)
  // ============================================
  async getPlantingBatches(gardenId?: string, fieldRowId?: string): Promise<PlantingBatch[]> {
    const client = this.ensureClient();
    let query = client.from('planting_batches').select('*');

    if (gardenId) query = query.eq('garden_id', gardenId);
    if (fieldRowId) query = query.eq('field_row_id', fieldRowId);

    const { data, error } = await query.order('batch_number', { ascending: true });

    if (error) throw error;
    return (data || []).map((db) => this.mapPlantingBatchFromDB(db));
  }

  async getPlantingBatch(id: string): Promise<PlantingBatch | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('planting_batches')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? this.mapPlantingBatchFromDB(data) : null;
  }

  async createPlantingBatch(batch: Omit<PlantingBatch, 'id' | 'createdAt' | 'updatedAt'>): Promise<PlantingBatch> {
    const client = this.ensureClient();
    const dbBatch = this.mapPlantingBatchToDB(batch);
    const { data, error } = await client
      .from('planting_batches')
      .insert(dbBatch)
      .select()
      .single();

    if (error) throw error;
    return this.mapPlantingBatchFromDB(data);
  }

  async updatePlantingBatch(id: string, updates: Partial<PlantingBatch>): Promise<PlantingBatch> {
    const client = this.ensureClient();
    const dbUpdates = this.mapPlantingBatchToDB(updates as PlantingBatch);
    const { data, error } = await client
      .from('planting_batches')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapPlantingBatchFromDB(data);
  }

  async deletePlantingBatch(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('planting_batches')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Mappers
  private mapIrrigationSystemFromDB(db: any): IrrigationSystem {
    return {
      id: db.id,
      gardenId: db.garden_id,
      name: db.name,
      type: db.type || undefined,
      waterSource: db.water_source || undefined,
      pressureBar: db.pressure_bar !== null && db.pressure_bar !== undefined ? Number(db.pressure_bar) : undefined,
      hasTimer: db.has_timer ?? undefined,
      hasValve: db.has_valve ?? undefined,
      notes: db.notes || undefined,
      bedIds: db.bed_ids || undefined,
      rowIds: db.row_ids || undefined,
      zoneId: db.zone_id ?? undefined,
      isActive: db.is_active ?? undefined,
      flowRateLh: Number(db.flow_rate_lh) || undefined,
      pipeConfig: { diameterMm: Number(db.pipe_diameter_mm) || undefined },
      emitterConfig: {
        spacingCm: Number(db.emitter_spacing_cm) || undefined,
        flowRateLh: Number(db.emitter_flow_rate_lh) || undefined,
        count: Number(db.emitter_count) || undefined
      },
      cultivationType: db.cultivation_type || undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapIrrigationZoneFromDB(db: any): IrrigationZone {
    return {
      id: db.id,
      systemId: db.system_id,
      gardenId: db.garden_id || undefined,
      name: db.name,
      areaSqm: db.area_sqm !== null && db.area_sqm !== undefined ? Number(db.area_sqm) : undefined,
      method: db.method,
      flowRateLph: Number(db.flow_rate_lph),
      valveId: db.valve_id || undefined,
      bedIds: db.bed_ids || [],
      plantTaskIds: db.plant_task_ids || [],
      plantTypes: db.plant_types || undefined,
      isAutomated: db.is_automated ?? undefined,
      schedule: db.schedule || undefined,
      lastWateredAt: db.last_watered_at || undefined,
      notes: db.notes || undefined,
      calculatedFromComponents: db.calculated_from_components || false,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapIrrigationComponentFromDB(db: any): IrrigationComponent {
    return {
      id: db.id,
      zoneId: db.zone_id,
      type: db.type,
      lengthMeters: db.length_meters ? Number(db.length_meters) : undefined,
      flowRatePerMeterLph: db.flow_rate_per_meter_lph ? Number(db.flow_rate_per_meter_lph) : undefined,
      dripperSpacing: db.dripper_spacing ? Number(db.dripper_spacing) : undefined,
      dripperFlowRateLph: db.dripper_flow_rate_lph ? Number(db.dripper_flow_rate_lph) : undefined,
      quantity: db.quantity || undefined,
      flowRateLph: db.flow_rate_lph ? Number(db.flow_rate_lph) : undefined,
      brand: db.brand || undefined,
      model: db.model || undefined,
      notes: db.notes || undefined,
      createdAt: db.created_at
    };
  }

  private mapWateringLogFromDB(db: any): WateringLog {
    return {
      id: db.id,
      zoneId: db.zone_id,
      gardenId: db.garden_id || undefined,
      taskId: db.task_id || undefined,
      bedId: db.bed_id || undefined,
      rowId: db.bed_row_id || undefined, // bed_row_id maps to rowId
      fieldRowId: db.field_row_id || undefined,
      plantIds: db.plant_ids || undefined,
      plantsAffected: db.plants_affected ?? undefined,
      waterPerPlantLiters: db.water_per_plant_liters !== null && db.water_per_plant_liters !== undefined ? Number(db.water_per_plant_liters) : undefined,
      wateredAt: db.watered_at || undefined,
      date: db.date,
      durationMinutes: db.duration_minutes,
      litersApplied: Number(db.liters_applied),
      method: db.method,
      weatherCondition: db.weather_condition || undefined,
      soilMoistureBefore: db.soil_moisture_before ?? undefined,
      soilMoistureAfter: db.soil_moisture_after ?? undefined,
      airTemperatureC: db.air_temperature_c !== null && db.air_temperature_c !== undefined ? Number(db.air_temperature_c) : undefined,
      notes: db.notes || undefined,
      valveId: db.valve_id || undefined,
      completed: db.completed,
      createdAt: db.created_at
    };
  }

  // Health Alerts (Salute Proattiva)
  async getHealthAlerts(gardenId?: string): Promise<HealthAlert[]> {
    const client = this.ensureClient();
    let query = client
      .from('health_alerts')
      .select('*')
      .order('created_at', { ascending: false });

    if (gardenId) {
      query = query.eq('garden_id', gardenId);
    }

    const { data, error } = await query;

    if (error) throw error;
    return (data || []).map(this.mapHealthAlertFromDB);
  }

  async getHealthAlert(id: string): Promise<HealthAlert | null> {
    const client = this.ensureClient();
    const { data, error } = await client
      .from('health_alerts')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return this.mapHealthAlertFromDB(data);
  }

  async createHealthAlert(alert: Omit<HealthAlert, 'id' | 'createdAt' | 'updatedAt'>): Promise<HealthAlert> {
    const client = this.ensureClient();
    const dbAlert = this.mapHealthAlertToDB(alert);

    const { data, error } = await client
      .from('health_alerts')
      .insert(dbAlert)
      .select()
      .single();

    if (error) throw error;
    return this.mapHealthAlertFromDB(data);
  }

  async updateHealthAlert(id: string, updates: Partial<HealthAlert>): Promise<HealthAlert> {
    const client = this.ensureClient();
    const dbUpdates: any = {};

    if (updates.alertType !== undefined) dbUpdates.alert_type = updates.alertType;
    if (updates.severity !== undefined) dbUpdates.severity = updates.severity;
    if (updates.source !== undefined) dbUpdates.source = updates.source;
    if (updates.title !== undefined) dbUpdates.title = updates.title;
    if (updates.message !== undefined) dbUpdates.message = updates.message;
    if (updates.recommendation !== undefined) dbUpdates.recommendation = updates.recommendation || null;
    if (updates.resolved !== undefined) dbUpdates.resolved = updates.resolved;
    if (updates.resolvedAt !== undefined) dbUpdates.resolved_at = updates.resolvedAt || null;
    if (updates.metadata !== undefined) dbUpdates.metadata = updates.metadata || null;

    const { data, error } = await client
      .from('health_alerts')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return this.mapHealthAlertFromDB(data);
  }

  async deleteHealthAlert(id: string): Promise<void> {
    const client = this.ensureClient();
    const { error } = await client
      .from('health_alerts')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // Health Alert Mappers
  private mapHealthAlertFromDB(db: any): HealthAlert {
    return {
      id: db.id,
      gardenId: db.garden_id,
      plantId: db.plant_id || undefined,
      alertType: db.alert_type,
      severity: db.severity,
      source: db.source,
      title: db.title,
      message: db.message,
      recommendation: db.recommendation || undefined,
      resolved: db.resolved,
      resolvedAt: db.resolved_at || undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at,
      metadata: db.metadata || undefined
    };
  }

  private mapHealthAlertToDB(alert: Omit<HealthAlert, 'id' | 'createdAt' | 'updatedAt'>): any {
    return {
      garden_id: alert.gardenId,
      plant_id: alert.plantId || null,
      alert_type: alert.alertType,
      severity: alert.severity,
      source: alert.source,
      title: alert.title,
      message: alert.message,
      recommendation: alert.recommendation || null,
      resolved: alert.resolved,
      resolved_at: alert.resolvedAt || null,
      metadata: alert.metadata || null
    };
  }

  // Individual Plants (Plant Tracking)
  async getAllocationPlants(gardenId: string) {
    const client = this.ensureClient();
    const plants = [];
    for (const table of ['garden_plants','orchard_trees','vineyard_vines']) {
      const code = table === 'orchard_trees' ? 'tree_number' : 'vine_number';
      for (let offset=0; ; offset+=500) {
        const query = client.from(table).select(table === 'garden_plants' ? '*' :
          'id,garden_id,field_row_id,position_in_row,planting_date,health_status,' + code).eq('garden_id',gardenId);
        if (table !== 'garden_plants') query.eq('is_active',true).not('field_row_id','is',null);
        const page = await query.order('id').range(offset,offset+499);
        if (page.error) throw page.error;
        for (const row of page.data as unknown as Record<string,any>[]) {
          plants.push(table === 'garden_plants' ? {
            ...this.mapIndividualPlantFromDB(row),
            plantingDate:row.transplant_date || row.planting_date
          } : {
            plantingDate:row.planting_date,
            gardenId, id:String(row.id), plantCode:String(row[code]), positionInRow:Number(row.position_in_row),
            fieldRowId:String(row.field_row_id), status:String(row.health_status)
          });
        }
        if (page.data.length<500) break;
      }
    }
    return plants;
  }

  async getTreatmentRecipients(gardenId:string,id:string) {
    const ids:string[]=[];
    for (let offset=0; ; offset+=500) {
      const page=await this.ensureClient().from('individual_plant_operations').select('plant_id')
        .eq('garden_id',gardenId).eq('parent_operation_table','treatment_register')
        .eq('parent_operation_id',id).order('id').range(offset,offset+499);
      if (page.error) throw page.error;
      ids.push(...page.data.map(row=>String(row.plant_id)));
      if (page.data.length<500) return ids;
    }
  }

  async savePlantShares(gardenId:string, table:string, parent:string, rows:Record<string,unknown>[]) {
    const { data,error } = await this.ensureClient().rpc('save_plant_shares',{
      p_garden:gardenId, p_table:table, p_parent:parent,
      p_rows:rows.map(row=>({...row,operationContext:ensurePlantOperationLineageContext({
        gardenId,plantId:String(row.plantId),fieldRowId:row.fieldRowId as string|undefined,
        gardenRowId:row.gardenRowId as string|undefined,
        operationContext:row.operationContext as Record<string,unknown>,eventType:'operation_write'
      })}))
    });
    if (error) throw new Error(error.message);
    if (!Array.isArray(data) || data.length !== rows.length) throw Error('Quote non confermate.');
    return data as string[];
  }

  async getIndividualPlants(gardenId: string): Promise<import('@/types/individualPlant').GardenPlant[]> {
    if (!this.client) throw new Error('Supabase client not initialized');

    try {
      const { data, error } = await this.client
        .from('garden_plants')
        .select('*')
        .eq('garden_id', gardenId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(this.mapIndividualPlantFromDB);
    } catch (error) {
      console.error('Error loading individual plants:', error);
      throw new Error('Impossibile caricare le piante dall’archivio. Riprova.');
    }
  }

  async getIndividualPlant(id: string): Promise<import('@/types/individualPlant').GardenPlant | null> {
    if (!this.client) throw new Error('Supabase client not initialized');

    try {
      const { data, error } = await this.client
        .from('garden_plants')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }

      return this.mapIndividualPlantFromDB(data);
    } catch (error) {
      console.error('Error loading individual plant:', error);
      return null;
    }
  }

  async createIndividualPlant(plant: Omit<import('@/types/individualPlant').GardenPlant, 'id' | 'createdAt' | 'updatedAt'>): Promise<import('@/types/individualPlant').GardenPlant> {
    if (!this.client) throw new Error('Supabase client not initialized');

    try {
      const dbPlant = this.mapIndividualPlantToDB(plant);

      const { data, error } = await this.client
        .from('garden_plants')
        .insert(dbPlant)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Individual plant saved to Supabase:', data.plant_code);
      return this.mapIndividualPlantFromDB(data);
    } catch (error) {
      console.error('Error creating individual plant:', error);
      throw error;
    }
  }

  async updateIndividualPlant(id: string, updates: Partial<import('@/types/individualPlant').GardenPlant>): Promise<import('@/types/individualPlant').GardenPlant> {
    if (!this.client) throw new Error('Supabase client not initialized');

    try {
      const dbUpdates = this.mapIndividualPlantToDB(updates as any);
      delete dbUpdates.id; // Remove ID from updates

      const { data, error } = await this.client
        .from('garden_plants')
        .update(dbUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Individual plant updated in Supabase:', data.plant_code);
      return this.mapIndividualPlantFromDB(data);
    } catch (error) {
      console.error('Error updating individual plant:', error);
      throw error;
    }
  }

  async deleteIndividualPlant(id: string): Promise<void> {
    if (!this.client) throw new Error('Supabase client not initialized');

    try {
      const { error } = await this.client
        .from('garden_plants')
        .delete()
        .eq('id', id);

      if (error) throw error;

      console.log('✅ Individual plant deleted from Supabase:', id);
    } catch (error) {
      console.error('Error deleting individual plant:', error);
      throw error;
    }
  }

  private mapIndividualPlantFromDB(db: any): import('@/types/individualPlant').GardenPlant {
    return {
      id: db.id,
      gardenId: db.garden_id,
      
      // Campo aperto / aiuole
      fieldRowId: db.field_row_id || undefined,
      fieldRowName: db.field_row_name || undefined,
      gardenRowId: db.garden_row_id || db.row_id || undefined,
      
      // Serra (NUOVO)
      greenhouseBenchId: db.greenhouse_bench_id || undefined,
      benchRowNumber: db.bench_row_number || undefined,
      positionInBenchRow: db.position_in_bench_row || undefined,
      benchName: db.bench_name || undefined,
      
      positionInRow: db.position_in_row || undefined,
      plantCode: db.plant_code,
      plantName: db.plant_name,
      variety: db.variety || undefined,
      plantingDate: db.planting_date,
      expectedHarvestDate: db.expected_harvest_date ?? undefined,
      source: db.source ?? undefined,
      seedlingBatchId: db.seedling_batch_id ?? undefined,
      saplingBatchId: db.sapling_batch_id ?? undefined,
      seedPacketId: db.seed_packet_id ?? undefined,
      plantingContext: db.planting_context ?? undefined,
      notes: db.notes ?? undefined,
      coordinates: db.coordinates ?? undefined,
      transplantDate: db.transplant_date || undefined,
      sourceVivaio: db.source_vivaio || undefined,
      status: db.status,
      healthScore: db.health_score,
      stage: db.stage,
      
      // Parametri serra (NUOVO)
      greenhouseConditions: db.greenhouse_conditions || undefined,
      
      photos: db.photos || [],
      operations: db.operations || [],
      orchestratorEnabled: db.orchestrator_enabled || false,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapIndividualPlantToDB(plant: Partial<import('@/types/individualPlant').GardenPlant>): any {
    const db: any = {
      id: plant.id,
      garden_id: plant.gardenId,
      
      // Campo aperto / aiuole
      field_row_id: plant.fieldRowId,
      field_row_name: plant.fieldRowName,
      garden_row_id: plant.gardenRowId,
      
      // Serra (NUOVO)
      greenhouse_bench_id: plant.greenhouseBenchId,
      bench_row_number: plant.benchRowNumber,
      position_in_bench_row: plant.positionInBenchRow,
      bench_name: plant.benchName,
      
      position_in_row: plant.positionInRow,
      plant_code: plant.plantCode,
      plant_name: plant.plantName,
      variety: plant.variety,
      planting_date: plant.plantingDate,
      expected_harvest_date: plant.expectedHarvestDate,
      source: plant.source,
      seedling_batch_id: plant.seedlingBatchId,
      sapling_batch_id: plant.saplingBatchId,
      seed_packet_id: plant.seedPacketId,
      planting_context: plant.plantingContext,
      coordinates: plant.coordinates,
      notes: plant.notes,
      transplant_date: plant.transplantDate,
      source_vivaio: plant.sourceVivaio,
      status: plant.status,
      health_score: plant.healthScore,
      stage: plant.stage,
      
      // Parametri serra (NUOVO) - salva come JSONB
      greenhouse_conditions: plant.greenhouseConditions,
      
      photos: plant.photos,
      operations: plant.operations,
      orchestrator_enabled: plant.orchestratorEnabled
    };
    
    return db;
  }

  // Individual Plant Operations
  async getFieldRowOperations(fieldRowId: string, gardenId: string): Promise<PlantOperation[]> {
    try {
      const [wateringLogs, fertilizerLogs, treatmentLogs, mechanicalWorks] = await Promise.all([
        this.getWateringLogs(undefined, gardenId).catch(() => []),
        this.getFertilizerApplicationLogs(gardenId).catch(() => []),
        this.getTreatments(gardenId).catch(() => []),
        this.getMechanicalWorks(gardenId).catch(() => []),
      ]);

      const operations: PlantOperation[] = [
        ...wateringLogs
          .filter(log => log.fieldRowId === fieldRowId)
          .map((log): PlantOperation => ({
            id: `watering-${log.id}`,
            plantId: fieldRowId,
            gardenId,
            fieldRowId,
            operationType: 'watering',
            operationCategory: 'irrigation',
            date: log.wateredAt || log.date,
            operationDate: log.date,
            operationTime: log.wateredAt ? String(log.wateredAt).slice(11, 16) : undefined,
            quantity: log.litersApplied,
            waterAmount: log.litersApplied,
            unit: 'L',
            duration: log.durationMinutes,
            weatherConditions: {
              condition: log.weatherCondition,
              temperature: log.airTemperatureC,
            },
            photos: [],
            notes: log.notes,
            parentOperationId: log.id,
            parentOperationTable: 'watering_logs',
            sourceType: 'orchestrator_sync',
            actorType: 'orchestrator',
            recordedBy: 'system',
            createdAt: log.createdAt,
            updatedAt: log.createdAt,
          })),
        ...fertilizerLogs
          .filter(log => log.fieldRowId === fieldRowId)
          .map((log): PlantOperation => ({
            id: `fertilizer-${log.id}`,
            plantId: fieldRowId,
            gardenId,
            fieldRowId,
            operationType: 'fertilizing',
            operationCategory: 'nutrition',
            date: log.applicationDate,
            operationDate: log.applicationDate,
            quantity: log.dosageAmount,
            unit: log.dosageUnit,
            productName: log.fertilizerProductName,
            notes: log.notes || undefined,
            weatherConditions: log.weatherConditions || undefined,
            photos: [],
            parentOperationId: log.id,
            parentOperationTable: 'fertilizer_application_logs',
            sourceType: 'orchestrator_sync',
            actorType: 'orchestrator',
            recordedBy: 'system',
            createdAt: log.createdAt,
            updatedAt: log.createdAt,
          })),
        ...treatmentLogs
          .filter(log => log.field_row_id === fieldRowId)
          .map((log): PlantOperation => ({
            id: `treatment-${log.id}`,
            plantId: fieldRowId,
            gardenId,
            fieldRowId,
            operationType: 'treatment',
            operationCategory: 'protection',
            date: log.treatment_date,
            operationDate: log.treatment_date,
            quantity: log.dosage,
            unit: log.dosage_unit,
            productName: log.product_name,
            targetPest: log.reason,
            treatmentType: log.reason === 'preventive' ? 'preventive' : 'curative',
            weatherConditions: log.weather_conditions || undefined,
            photos: [],
            notes: log.notes,
            parentOperationId: log.id,
            parentOperationTable: 'treatment_register',
            sourceType: 'orchestrator_sync',
            actorType: 'orchestrator',
            recordedBy: 'system',
            createdAt: log.created_at,
            updatedAt: log.created_at,
          })),
        ...mechanicalWorks
          .filter(log => log.field_row_id === fieldRowId)
          .map((log): PlantOperation => ({
            id: `work-${log.id}`,
            plantId: fieldRowId,
            gardenId,
            fieldRowId,
            operationType: 'work',
            operationCategory: 'maintenance',
            date: log.work_date,
            operationDate: log.work_date,
            quantity: log.area_m2,
            unit: 'm²',
            productName: log.equipment_type || log.work_type,
            workType: log.work_type,
            weatherConditions: log.weather_conditions || undefined,
            photos: [],
            notes: log.notes,
            parentOperationId: log.id,
            parentOperationTable: 'mechanical_work_register',
            sourceType: 'orchestrator_sync',
            actorType: 'orchestrator',
            recordedBy: 'system',
            createdAt: log.created_at,
            updatedAt: log.created_at,
          })),
      ];

      return operations.sort((a, b) => new Date(b.operationDate || b.date).getTime() - new Date(a.operationDate || a.date).getTime());
    } catch (error) {
      console.error('Error fetching field row operations:', error);
      return [];
    }
  }

  async getPlantOperations(plantId: string, gardenId?: string): Promise<any[]> {
    const client = this.ensureClient();
    const data = [];
    for (let offset=0; ; offset+=500) {
      let query = client.from('individual_plant_operations').select('*').eq('plant_id',plantId);
      if (gardenId) query=query.eq('garden_id',gardenId);
      const page=await query.order('operation_date',{ascending:false}).order('id').range(offset,offset+499);
      if(page.error) throw page.error;
      data.push(...page.data);
      if(page.data.length<500) break;
    }

    const parents = [...new Set(data.filter(row => row.parent_operation_table === 'treatment_register')
      .map(row => row.parent_operation_id).filter(Boolean))];
    const active = new Map<string, number>();
    for (let i = 0; i < parents.length; i += 100) {
      const result = await client.from('treatment_register').select('garden_id,id,revision_no')
        .in('id', parents.slice(i, i + 100)).is('voided_at', null);
      if (result.error) throw result.error;
      for (const row of result.data) active.set(row.garden_id + '/' + row.id, row.revision_no);
    }
    return data.filter(row => row.parent_operation_table !== 'treatment_register' ||
      active.has(row.garden_id + '/' + row.parent_operation_id)).map(db => {
      const operationTime = db.operation_time ? String(db.operation_time).slice(0, 5) : undefined;
      const parsedNotes = this.parsePlantOperationNotes(db.notes);
      const operationContext = ensurePlantOperationLineageContext({
        gardenId: db.garden_id,
        plantId: db.plant_id,
        fieldRowId: db.recorded_field_row_id,
        gardenRowId: db.recorded_bed_row_id,
        operationContext: db.operation_context || parsedNotes.metadata?.operationContext || parsedNotes.metadata?.context,
        eventType: 'operation_read',
      });
      const outdated = db.parent_operation_table === 'treatment_register' &&
        active.get(db.garden_id + '/' + db.parent_operation_id) !== ((operationContext?.allocation as { revision?: number } | undefined)?.revision ?? 0);
      const rowScope = extractRowScopeFromOperationContext(operationContext);
      const weatherConditions = db.weather_conditions || parsedNotes.metadata?.weatherConditions || undefined;
      const geoSnapshot = db.geo_snapshot || parsedNotes.metadata?.geoSnapshot || undefined;
      const actorType = db.actor_type || parsedNotes.metadata?.actorType || undefined;
      const deviceId = db.device_id || parsedNotes.metadata?.deviceId || undefined;
      const sourceType = db.source_type || this.inferPlantOperationSourceType(db.parent_operation_table, parsedNotes.cleanNotes || db.notes);

      return {
        id: db.id,
        plantId: db.plant_id,
        gardenId: db.garden_id,
        operationType: db.operation_type,
        operationCategory: this.getOperationCategory(db.operation_type),
        date: operationTime ? `${db.operation_date}T${operationTime}:00` : db.operation_date,
        operationDate: db.operation_date,
        operationTime,
        quantity: !outdated && db.quantity != null ? Number(db.quantity) : undefined,
        unit: db.unit,
        productName: db.product_name,
        greenhouseConditions: db.greenhouse_conditions || undefined, // NUOVO
        notes: outdated ? 'Trattamento rettificato. Quota da ricalcolare.' : parsedNotes.cleanNotes,
        context: operationContext,
        operationContext,
        fieldRowId: rowScope.fieldRowId,
        gardenRowId: rowScope.gardenRowId,
        weatherConditions,
        geoSnapshot,
        parentOperationId: db.parent_operation_id || undefined,
        parentOperationTable: db.parent_operation_table || undefined,
        sourceType,
        actorType,
        deviceId,
        recordedBy: sourceType === 'iot' ? 'iot' : sourceType === 'manual' ? 'user' : 'system',
        createdAt: db.created_at,
        updatedAt: db.updated_at
      };
    });
  }

  async createPlantOperation(operation: any): Promise<any> {
    const client = this.ensureClient();
    console.log('Creating plant operation:', operation);

    const operationContext = ensurePlantOperationLineageContext({
      gardenId: operation.gardenId,
      plantId: operation.plantId,
      fieldRowId: operation.fieldRowId,
      gardenRowId: operation.gardenRowId,
      operationContext: operation.operationContext,
      context: operation.context,
      eventType: 'operation_write',
    });
    const rowScope = extractRowScopeFromOperationContext(operationContext);
    const weatherConditions = operation.weatherConditions || null;
    const geoSnapshot = operation.geoSnapshot || null;
    const actorType = operation.actorType || null;
    const deviceId = operation.deviceId || null;
    const sourceType = operation.sourceType || null;
    const hasExtendedMetadata = !!(operationContext || weatherConditions || geoSnapshot || actorType || deviceId || sourceType);
    const fallbackMetadata = hasExtendedMetadata
      ? {
          operationContext,
          weatherConditions,
          geoSnapshot,
          actorType,
          deviceId,
          sourceType
        }
      : null;

    const fallbackNotes = this.composePlantOperationNotes(operation.notes, fallbackMetadata);

    let dbOp: Record<string, any> = {
      garden_id: operation.gardenId,
      plant_id: operation.plantId,
      operation_type: operation.operationType,
      operation_date: operation.date || operation.operationDate || new Date().toISOString().split('T')[0],
      operation_time: operation.operationTime || null,
      quantity: operation.quantity,
      unit: operation.unit,
      product_name: operation.productName,
      greenhouse_conditions: operation.greenhouseConditions || null, // NUOVO
      notes: operation.notes || null,
      parent_operation_id: operation.parentOperationId,
      parent_operation_table: operation.parentOperationTable,
      operation_context: operationContext,
      weather_conditions: weatherConditions,
      geo_snapshot: geoSnapshot,
      actor_type: actorType,
      device_id: deviceId,
      source_type: sourceType,
      idempotency_key: operation.idempotencyKey || null
    };

    let data: any = null;
    let insertError: any = null;
    let fallbackNotesApplied = false;

    for (let attempt = 0; attempt < 20; attempt++) {
      const result = await client
        .from('individual_plant_operations')
        .upsert(dbOp, { onConflict: 'garden_id,plant_id,idempotency_key' })
        .select()
        .single();

      data = result.data;
      insertError = result.error;

      if (!insertError) {
        break;
      }

      if (!this.isMissingColumnError(insertError)) {
        break;
      }

      const missingColumn = this.extractMissingColumnName(insertError);
      if (!missingColumn || !(missingColumn in dbOp)) {
        break;
      }

      const contextColumns = new Set([
        'operation_context',
        'weather_conditions',
        'geo_snapshot',
        'actor_type',
        'device_id',
        'source_type',
        'greenhouse_conditions'
      ]);

      if (!fallbackNotesApplied && hasExtendedMetadata && contextColumns.has(missingColumn)) {
        dbOp.notes = fallbackNotes;
        fallbackNotesApplied = true;
      }

      const next = { ...dbOp };
      delete next[missingColumn];
      dbOp = next;
    }

    if (insertError || !data) {
      throw insertError || new Error('Unable to create plant operation');
    }

    const parsedNotes = this.parsePlantOperationNotes(data.notes);
    const operationContextFromDb = ensurePlantOperationLineageContext({
      gardenId: data.garden_id,
      plantId: data.plant_id,
      fieldRowId: rowScope.fieldRowId,
      gardenRowId: rowScope.gardenRowId,
      operationContext: data.operation_context || parsedNotes.metadata?.operationContext || parsedNotes.metadata?.context,
      eventType: 'operation_read',
    });
    const persistedRowScope = extractRowScopeFromOperationContext(operationContextFromDb);
    const weatherConditionsFromDb = data.weather_conditions || parsedNotes.metadata?.weatherConditions || undefined;
    const geoSnapshotFromDb = data.geo_snapshot || parsedNotes.metadata?.geoSnapshot || undefined;
    const actorTypeFromDb = data.actor_type || parsedNotes.metadata?.actorType || undefined;
    const deviceIdFromDb = data.device_id || parsedNotes.metadata?.deviceId || undefined;
    const sourceTypeFromDb = this.inferPlantOperationSourceType(data.parent_operation_table, parsedNotes.cleanNotes || data.notes);

    return {
      id: data.id,
      plantId: data.plant_id,
      gardenId: data.garden_id,
      operationType: data.operation_type,
      operationCategory: this.getOperationCategory(data.operation_type),
      date: data.operation_time ? `${data.operation_date}T${String(data.operation_time).slice(0, 5)}:00` : data.operation_date,
      operationDate: data.operation_date,
      operationTime: data.operation_time ? String(data.operation_time).slice(0, 5) : undefined,
      quantity: data.quantity ? Number(data.quantity) : undefined,
      unit: data.unit,
      productName: data.product_name,
      greenhouseConditions: data.greenhouse_conditions || undefined, // NUOVO
      notes: parsedNotes.cleanNotes,
      context: operationContextFromDb,
      operationContext: operationContextFromDb,
      fieldRowId: persistedRowScope.fieldRowId,
      gardenRowId: persistedRowScope.gardenRowId,
      weatherConditions: weatherConditionsFromDb,
      geoSnapshot: geoSnapshotFromDb,
      parentOperationId: data.parent_operation_id || undefined,
      parentOperationTable: data.parent_operation_table || undefined,
      sourceType: sourceTypeFromDb,
      actorType: actorTypeFromDb,
      deviceId: deviceIdFromDb,
      recordedBy: sourceTypeFromDb === 'iot' ? 'iot' : sourceTypeFromDb === 'manual' ? 'user' : 'system',
      createdAt: data.created_at,
      updatedAt: data.updated_at
    };
  }

  // Helper
  private inferPlantOperationSourceType(parentOperationTable?: string | null, notes?: string | null): 'manual' | 'iot' | 'orchestrator_auto' | 'orchestrator_sync' {
    if (parentOperationTable === 'iot_sensor') return 'iot';
    if (parentOperationTable === 'manual_orchestrator') return 'manual';
    if (parentOperationTable === 'orchestrator_auto') return 'orchestrator_auto';
    if (
      parentOperationTable === 'watering_logs' ||
      parentOperationTable === 'fertilizer_logs' ||
      parentOperationTable === 'fertilizer_application_logs' ||
      parentOperationTable === 'treatment_logs' ||
      parentOperationTable === 'treatment_register'
    ) {
      return 'orchestrator_sync';
    }
    if ((notes || '').includes('[IOT]')) return 'iot';
    if ((notes || '').includes('[MANUAL]')) return 'manual';
    return 'manual';
  }

  private getOperationCategory(type: string): string {
    const map: Record<string, string> = {
      'watering': 'irrigation',
      'fertilizing': 'nutrition',
      'treatment': 'protection',
      'pruning': 'maintenance',
      'harvest': 'maintenance',
      'transplanting': 'maintenance',
      'thinning': 'maintenance',
      'staking': 'maintenance',
      'mulching': 'maintenance'
    };
    return map[type] || 'maintenance';
  }

  private isMissingColumnError(error: any): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const message = String(error.message || '').toLowerCase();
    const details = String(error.details || '').toLowerCase();

    return (
      code === 'PGRST204' ||
      code === '42703' ||
      message.includes('column') && message.includes('does not exist') ||
      message.includes('could not find the') && message.includes('column') ||
      details.includes('column') && details.includes('does not exist')
    );
  }

  private extractMissingColumnName(error: any): string | null {
    const combined = `${error?.message || ''} ${error?.details || ''}`;
    const patterns = [
      /column ['"]?([a-zA-Z0-9_]+)['"]? does not exist/i,
      /could not find the ['"]?([a-zA-Z0-9_]+)['"]? column/i,
      /column ['"]?([a-zA-Z0-9_]+)['"]? of relation/i,
    ];

    for (const pattern of patterns) {
      const match = combined.match(pattern);
      if (match?.[1]) return match[1];
    }

    return null;
  }

  private composePlantOperationNotes(
    notes?: string | null,
    metadata?: Record<string, any> | null
  ): string | null {
    const base = (notes || '').trim();
    if (!metadata || Object.keys(metadata).length === 0) {
      return base || null;
    }

    const serialized = JSON.stringify(metadata);
    const marker = `[ORCH_CTX]${serialized}`;
    return base ? `${base}\n${marker}` : marker;
  }

  private parsePlantOperationNotes(notes?: string | null): {
    cleanNotes?: string;
    metadata?: Record<string, any>;
  } {
    const raw = notes || '';
    const marker = '[ORCH_CTX]';
    const markerIndex = raw.lastIndexOf(marker);

    if (markerIndex === -1) {
      return {
        cleanNotes: raw || undefined,
        metadata: undefined
      };
    }

    const serialized = raw.slice(markerIndex + marker.length).trim();
    const baseNotes = raw.slice(0, markerIndex).trim();

    try {
      const metadata = serialized ? JSON.parse(serialized) : undefined;
      return {
        cleanNotes: baseNotes || undefined,
        metadata
      };
    } catch (_error) {
      return {
        cleanNotes: raw || undefined,
        metadata: undefined
      };
    }
  }

  // ========================================
  // INDIVIDUAL PLANT HARVESTS
  // ========================================

  async getPlantHarvests(plantId: string): Promise<import('@/types/individualPlant').PlantHarvest[]> {
    const client = this.ensureClient();
    console.log('🔍 PLANT HARVESTS DEBUG - Getting harvests for plant:', plantId);

    try {
      const { data, error } = await client
        .from('plant_harvests')
        .select('*')
        .eq('plant_id', plantId)
        .order('harvest_date', { ascending: false });

      if (error) {
        // If table doesn't exist yet, return empty array gracefully
        if (error.code === '42P01') {
          console.warn('plant_harvests table does not exist yet');
          return [];
        }
        throw error;
      }

      return (data || []).map(this.mapPlantHarvestFromDB);
    } catch (error) {
      console.error('Error loading plant harvests:', error);
      return [];
    }
  }

  async createPlantHarvest(harvest: Omit<import('@/types/individualPlant').PlantHarvest, 'id' | 'createdAt'>): Promise<import('@/types/individualPlant').PlantHarvest> {
    const client = this.ensureClient();

    try {
      const dbHarvest = this.mapPlantHarvestToDB(harvest);

      const { data, error } = await client
        .from('plant_harvests')
        .insert(dbHarvest)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Plant harvest saved to Supabase:', data.id);
      return this.mapPlantHarvestFromDB(data);
    } catch (error) {
      console.error('Error creating plant harvest:', error);
      throw error;
    }
  }

  async updatePlantHarvest(id: string, updates: Partial<import('@/types/individualPlant').PlantHarvest>): Promise<import('@/types/individualPlant').PlantHarvest> {
    const client = this.ensureClient();

    try {
      const dbUpdates = this.mapPlantHarvestToDB(updates as any);
      delete dbUpdates.id; // Remove ID from updates

      const { data, error } = await client
        .from('plant_harvests')
        .update(dbUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Plant harvest updated in Supabase:', data.id);
      return this.mapPlantHarvestFromDB(data);
    } catch (error) {
      console.error('Error updating plant harvest:', error);
      throw error;
    }
  }

  async deletePlantHarvest(id: string): Promise<void> {
    const client = this.ensureClient();

    try {
      const { error } = await client
        .from('plant_harvests')
        .delete()
        .eq('id', id);

      if (error) throw error;

      console.log('✅ Plant harvest deleted from Supabase:', id);
    } catch (error) {
      console.error('Error deleting plant harvest:', error);
      throw error;
    }
  }

  private mapPlantHarvestFromDB(db: any): import('@/types/individualPlant').PlantHarvest {
    return {
      id: db.id,
      plantId: db.plant_id,
      gardenId: db.garden_id,
      harvestDate: db.harvest_date,
      harvestTime: db.harvest_time || undefined,
      quantityKg: Number(db.quantity_kg),
      qualityGrade: db.quality_grade || undefined,
      qualityScore: db.quality_score || undefined,
      sizeCategory: db.size_category || undefined,
      ripenessLevel: db.ripeness_level || undefined,
      destination: db.destination || undefined,
      marketValue: db.market_value ? Number(db.market_value) : undefined,
      storageMethod: db.storage_method || undefined,
      weatherConditions: db.weather_conditions || undefined,
      greenhouseConditions: db.greenhouse_conditions || undefined, // NUOVO
      photos: db.photos || [],
      notes: db.notes || undefined,
      createdAt: db.created_at
    };
  }

  private mapPlantHarvestToDB(harvest: Partial<import('@/types/individualPlant').PlantHarvest>): any {
    const db: any = {};

    if (harvest.id !== undefined) db.id = harvest.id;
    if (harvest.plantId !== undefined) db.plant_id = harvest.plantId;
    if (harvest.gardenId !== undefined) db.garden_id = harvest.gardenId;
    if (harvest.harvestDate !== undefined) db.harvest_date = harvest.harvestDate;
    if (harvest.harvestTime !== undefined) db.harvest_time = harvest.harvestTime;
    if (harvest.quantityKg !== undefined) db.quantity_kg = harvest.quantityKg;
    if (harvest.qualityGrade !== undefined) db.quality_grade = harvest.qualityGrade;
    if (harvest.qualityScore !== undefined) db.quality_score = harvest.qualityScore;
    if (harvest.sizeCategory !== undefined) db.size_category = harvest.sizeCategory;
    if (harvest.ripenessLevel !== undefined) db.ripeness_level = harvest.ripenessLevel;
    if (harvest.destination !== undefined) db.destination = harvest.destination;
    if (harvest.marketValue !== undefined) db.market_value = harvest.marketValue;
    if (harvest.storageMethod !== undefined) db.storage_method = harvest.storageMethod;
    if (harvest.weatherConditions !== undefined) db.weather_conditions = harvest.weatherConditions;
    if (harvest.greenhouseConditions !== undefined) db.greenhouse_conditions = harvest.greenhouseConditions; // NUOVO
    if (harvest.photos !== undefined) db.photos = harvest.photos;
    if (harvest.notes !== undefined) db.notes = harvest.notes;

    return db;
  }

  // ========================================
  // GREENHOUSE BENCHES (Bancali Serra)
  // ========================================

  async getGreenhouseBenches(gardenId: string): Promise<import('@/types/greenhouseBench').GreenhouseBench[]> {
    const client = this.ensureClient();
    
    try {
      const { data, error } = await client
        .from('greenhouse_benches')
        .select('*')
        .eq('garden_id', gardenId)
        .order('bench_number', { ascending: true });

      if (error) {
        // Se tabella non esiste ancora, ritorna array vuoto
        if (error.code === '42P01') {
          console.warn('greenhouse_benches table does not exist yet');
          return [];
        }
        throw error;
      }

      return (data || []).map(this.mapGreenhouseBenchFromDB);
    } catch (error) {
      console.error('Error loading greenhouse benches:', error);
      return [];
    }
  }

  async getGreenhouseBench(id: string): Promise<import('@/types/greenhouseBench').GreenhouseBench | null> {
    const client = this.ensureClient();

    try {
      const { data, error } = await client
        .from('greenhouse_benches')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }

      return this.mapGreenhouseBenchFromDB(data);
    } catch (error) {
      console.error('Error loading greenhouse bench:', error);
      return null;
    }
  }

  async createGreenhouseBench(bench: Omit<import('@/types/greenhouseBench').GreenhouseBench, 'id' | 'createdAt' | 'updatedAt'>): Promise<import('@/types/greenhouseBench').GreenhouseBench> {
    const client = this.ensureClient();

    try {
      const dbBench = this.mapGreenhouseBenchToDB(bench);

      const { data, error } = await client
        .from('greenhouse_benches')
        .insert(dbBench)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Greenhouse bench saved to Supabase:', data.name);
      return this.mapGreenhouseBenchFromDB(data);
    } catch (error) {
      console.error('Error creating greenhouse bench:', error);
      throw error;
    }
  }

  async updateGreenhouseBench(id: string, updates: Partial<import('@/types/greenhouseBench').GreenhouseBench>): Promise<import('@/types/greenhouseBench').GreenhouseBench> {
    const client = this.ensureClient();

    try {
      const dbUpdates = this.mapGreenhouseBenchToDB(updates as any);
      delete dbUpdates.id; // Remove ID from updates

      const { data, error } = await client
        .from('greenhouse_benches')
        .update(dbUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Greenhouse bench updated in Supabase:', data.name);
      return this.mapGreenhouseBenchFromDB(data);
    } catch (error) {
      console.error('Error updating greenhouse bench:', error);
      throw error;
    }
  }

  async deleteGreenhouseBench(id: string): Promise<void> {
    const client = this.ensureClient();

    try {
      const { error } = await client
        .from('greenhouse_benches')
        .delete()
        .eq('id', id);

      if (error) throw error;

      console.log('✅ Greenhouse bench deleted from Supabase:', id);
    } catch (error) {
      console.error('Error deleting greenhouse bench:', error);
      throw error;
    }
  }

  private mapGreenhouseBenchFromDB(db: any): import('@/types/greenhouseBench').GreenhouseBench {
    return {
      id: db.id,
      gardenId: db.garden_id,
      greenhouseId: db.greenhouse_id || undefined,
      benchNumber: db.bench_number,
      name: db.name,
      lengthCm: Number(db.length_cm),
      widthCm: Number(db.width_cm),
      heightCm: Number(db.height_cm),
      rowCount: db.row_count,
      plantsPerRow: db.plants_per_row,
      totalCapacity: db.total_capacity,
      currentPlants: db.current_plants || undefined,
      material: db.material || undefined,
      hasDrainage: db.has_drainage,
      drainageType: db.drainage_type || undefined,
      position: db.position || undefined,
      level: db.level || undefined,
      substrateType: db.substrate_type || undefined,
      substrateDepthCm: db.substrate_depth_cm ? Number(db.substrate_depth_cm) : undefined,
      substrateNotes: db.substrate_notes || undefined,
      hasIrrigation: db.has_irrigation || undefined,
      irrigationType: db.irrigation_type || undefined,
      emitterSpacingCm: db.emitter_spacing_cm ? Number(db.emitter_spacing_cm) : undefined,
      emitterFlowRateLph: db.emitter_flow_rate_lph ? Number(db.emitter_flow_rate_lph) : undefined,
      hasHeating: db.has_heating || undefined,
      heatingType: db.heating_type || undefined,
      isActive: db.is_active,
      notes: db.notes || undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapGreenhouseBenchToDB(bench: Partial<import('@/types/greenhouseBench').GreenhouseBench>): any {
    const db: any = {};
    
    if (bench.id !== undefined) db.id = bench.id;
    if (bench.gardenId !== undefined) db.garden_id = bench.gardenId;
    if (bench.greenhouseId !== undefined) db.greenhouse_id = bench.greenhouseId;
    if (bench.benchNumber !== undefined) db.bench_number = bench.benchNumber;
    if (bench.name !== undefined) db.name = bench.name;
    if (bench.lengthCm !== undefined) db.length_cm = bench.lengthCm;
    if (bench.widthCm !== undefined) db.width_cm = bench.widthCm;
    if (bench.heightCm !== undefined) db.height_cm = bench.heightCm;
    if (bench.rowCount !== undefined) db.row_count = bench.rowCount;
    if (bench.plantsPerRow !== undefined) db.plants_per_row = bench.plantsPerRow;
    if (bench.totalCapacity !== undefined) db.total_capacity = bench.totalCapacity;
    if (bench.currentPlants !== undefined) db.current_plants = bench.currentPlants;
    if (bench.material !== undefined) db.material = bench.material;
    if (bench.hasDrainage !== undefined) db.has_drainage = bench.hasDrainage;
    if (bench.drainageType !== undefined) db.drainage_type = bench.drainageType;
    if (bench.position !== undefined) db.position = bench.position;
    if (bench.level !== undefined) db.level = bench.level;
    if (bench.substrateType !== undefined) db.substrate_type = bench.substrateType;
    if (bench.substrateDepthCm !== undefined) db.substrate_depth_cm = bench.substrateDepthCm;
    if (bench.substrateNotes !== undefined) db.substrate_notes = bench.substrateNotes;
    if (bench.hasIrrigation !== undefined) db.has_irrigation = bench.hasIrrigation;
    if (bench.irrigationType !== undefined) db.irrigation_type = bench.irrigationType;
    if (bench.emitterSpacingCm !== undefined) db.emitter_spacing_cm = bench.emitterSpacingCm;
    if (bench.emitterFlowRateLph !== undefined) db.emitter_flow_rate_lph = bench.emitterFlowRateLph;
    if (bench.hasHeating !== undefined) db.has_heating = bench.hasHeating;
    if (bench.heatingType !== undefined) db.heating_type = bench.heatingType;
    if (bench.isActive !== undefined) db.is_active = bench.isActive;
    if (bench.notes !== undefined) db.notes = bench.notes;

    return db;
  }

  // ========================================
  // GREENHOUSE READINGS (Letture Parametri Serra)
  // ========================================

  async getGreenhouseReadings(gardenId: string, limit?: number): Promise<import('@/types/greenhouseReading').GreenhouseReading[]> {
    const client = this.ensureClient();

    try {
      let query = client
        .from('greenhouse_readings')
        .select('*')
        .eq('garden_id', gardenId)
        .order('timestamp', { ascending: false });

      if (limit) {
        query = query.limit(limit);
      }

      const { data, error } = await query;

      if (error) {
        // Se tabella non esiste ancora, ritorna array vuoto
        if (error.code === '42P01') {
          console.warn('greenhouse_readings table does not exist yet');
          return [];
        }
        throw error;
      }

      return (data || []).map(this.mapGreenhouseReadingFromDB);
    } catch (error) {
      console.error('Error loading greenhouse readings:', error);
      return [];
    }
  }

  async getGreenhouseReading(id: string): Promise<import('@/types/greenhouseReading').GreenhouseReading | null> {
    const client = this.ensureClient();

    try {
      const { data, error } = await client
        .from('greenhouse_readings')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }

      return this.mapGreenhouseReadingFromDB(data);
    } catch (error) {
      console.error('Error loading greenhouse reading:', error);
      return null;
    }
  }

  async createGreenhouseReading(reading: Omit<import('@/types/greenhouseReading').GreenhouseReading, 'id' | 'createdAt' | 'updatedAt'>): Promise<import('@/types/greenhouseReading').GreenhouseReading> {
    const client = this.ensureClient();

    try {
      const dbReading = this.mapGreenhouseReadingToDB(reading);

      const { data, error } = await client
        .from('greenhouse_readings')
        .insert(dbReading)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Greenhouse reading saved to Supabase:', data.timestamp);
      return this.mapGreenhouseReadingFromDB(data);
    } catch (error) {
      console.error('Error creating greenhouse reading:', error);
      throw error;
    }
  }

  async updateGreenhouseReading(id: string, updates: Partial<import('@/types/greenhouseReading').GreenhouseReading>): Promise<import('@/types/greenhouseReading').GreenhouseReading> {
    const client = this.ensureClient();

    try {
      const dbUpdates = this.mapGreenhouseReadingToDB(updates as any);
      delete dbUpdates.id; // Remove ID from updates

      const { data, error } = await client
        .from('greenhouse_readings')
        .update(dbUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      console.log('✅ Greenhouse reading updated in Supabase:', data.timestamp);
      return this.mapGreenhouseReadingFromDB(data);
    } catch (error) {
      console.error('Error updating greenhouse reading:', error);
      throw error;
    }
  }

  async deleteGreenhouseReading(id: string): Promise<void> {
    const client = this.ensureClient();

    try {
      const { error } = await client
        .from('greenhouse_readings')
        .delete()
        .eq('id', id);

      if (error) throw error;

      console.log('✅ Greenhouse reading deleted from Supabase:', id);
    } catch (error) {
      console.error('Error deleting greenhouse reading:', error);
      throw error;
    }
  }

  private mapGreenhouseReadingFromDB(db: any): import('@/types/greenhouseReading').GreenhouseReading {
    return {
      id: db.id,
      gardenId: db.garden_id,
      greenhouseId: db.greenhouse_id || undefined,
      readingDate: db.reading_date,
      readingTime: db.reading_time,
      timestamp: db.timestamp,
      internalTemperature: Number(db.internal_temperature),
      internalHumidity: Number(db.internal_humidity),
      co2Level: db.co2_level ? Number(db.co2_level) : undefined,
      lightIntensity: db.light_intensity ? Number(db.light_intensity) : undefined,
      externalTemperature: db.external_temperature ? Number(db.external_temperature) : undefined,
      externalHumidity: db.external_humidity ? Number(db.external_humidity) : undefined,
      temperatureDelta: db.temperature_delta ? Number(db.temperature_delta) : undefined,
      humidityDelta: db.humidity_delta ? Number(db.humidity_delta) : undefined,
      ventilationActive: db.ventilation_active,
      heatingActive: db.heating_active,
      shadingActive: db.shading_active,
      irrigationActive: db.irrigation_active || undefined,
      benchId: db.bench_id || undefined,
      position: db.position || undefined,
      heightCm: db.height_cm ? Number(db.height_cm) : undefined,
      airQuality: db.air_quality || undefined,
      notes: db.notes || undefined,
      observations: db.observations || undefined,
      createdAt: db.created_at,
      updatedAt: db.updated_at
    };
  }

  private mapGreenhouseReadingToDB(reading: Partial<import('@/types/greenhouseReading').GreenhouseReading>): any {
    const db: any = {};

    if (reading.id !== undefined) db.id = reading.id;
    if (reading.gardenId !== undefined) db.garden_id = reading.gardenId;
    if (reading.greenhouseId !== undefined) db.greenhouse_id = reading.greenhouseId;
    if (reading.readingDate !== undefined) db.reading_date = reading.readingDate;
    if (reading.readingTime !== undefined) db.reading_time = reading.readingTime;
    if (reading.timestamp !== undefined) db.timestamp = reading.timestamp;
    if (reading.internalTemperature !== undefined) db.internal_temperature = reading.internalTemperature;
    if (reading.internalHumidity !== undefined) db.internal_humidity = reading.internalHumidity;
    if (reading.co2Level !== undefined) db.co2_level = reading.co2Level;
    if (reading.lightIntensity !== undefined) db.light_intensity = reading.lightIntensity;
    if (reading.externalTemperature !== undefined) db.external_temperature = reading.externalTemperature;
    if (reading.externalHumidity !== undefined) db.external_humidity = reading.externalHumidity;
    if (reading.temperatureDelta !== undefined) db.temperature_delta = reading.temperatureDelta;
    if (reading.humidityDelta !== undefined) db.humidity_delta = reading.humidityDelta;
    if (reading.ventilationActive !== undefined) db.ventilation_active = reading.ventilationActive;
    if (reading.heatingActive !== undefined) db.heating_active = reading.heatingActive;
    if (reading.shadingActive !== undefined) db.shading_active = reading.shadingActive;
    if (reading.irrigationActive !== undefined) db.irrigation_active = reading.irrigationActive;
    if (reading.benchId !== undefined) db.bench_id = reading.benchId;
    if (reading.position !== undefined) db.position = reading.position;
    if (reading.heightCm !== undefined) db.height_cm = reading.heightCm;
    if (reading.airQuality !== undefined) db.air_quality = reading.airQuality;
    if (reading.notes !== undefined) db.notes = reading.notes;
    if (reading.observations !== undefined) db.observations = reading.observations;

    return db;
  }

  async getFieldAlerts(gardenId: string): Promise<FieldAlert[]> {
    if (!this.client) return [];
    const now = new Date().toISOString();
    const { data, error } = await this.client
      .from('field_alerts')
      .select('*')
      .eq('garden_id', gardenId)
      .gt('expires_at', now)
      .order('expires_at', { ascending: false });
    if (error) {
      throw this.buildCloudReadError(
        'getFieldAlerts',
        'Impossibile leggere gli alert di campo.',
        error
      );
    }
    return (data ?? []).map(row => ({
      id: row.id,
      gardenId: row.garden_id,
      category: row.category,
      severity: row.severity,
      message: row.message,
      computedAt: row.computed_at,
      expiresAt: row.expires_at,
      meta: row.meta ?? undefined,
    }));
  }

  async upsertFieldAlerts(gardenId: string, alerts: FieldAlert[]): Promise<void> {
    if (!this.client) return;

    if (alerts.length === 0) {
      await this.client.from('field_alerts').delete().eq('garden_id', gardenId);
      return;
    }

    const { error: insertError } = await this.client
      .from('field_alerts')
      .insert(
        alerts.map(a => ({
          garden_id: a.gardenId,
          category: a.category,
          severity: a.severity,
          message: a.message,
          computed_at: a.computedAt,
          expires_at: a.expiresAt,
          meta: a.meta ?? null,
        }))
      );

    if (insertError) {
      throw this.buildCloudPersistenceError(
        'upsertFieldAlerts',
        'Impossibile aggiornare gli alert di campo.',
        insertError
      );
    }

    // Delete old alerts only after insert succeeded
    const { error: deleteError } = await this.client
      .from('field_alerts')
      .delete()
      .eq('garden_id', gardenId)
      .lt('computed_at', alerts[0]?.computedAt ?? new Date().toISOString());

    if (deleteError) {
      console.error('Field alerts cleanup failed:', deleteError);
    }
  }

}
