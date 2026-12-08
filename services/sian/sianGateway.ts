import type { ImportedParcel } from '../../types/farmRegistry'
import type { NotebookEntry } from '../campaignNotebookService'

// Domain types only. Wire formats must come from the accredited provider.
export interface SianCampaign {
  cuaa: string
  year: number
  entries: readonly NotebookEntry[]
}

export interface SianReceipt {
  id: string
  simulated: boolean
  status: 'pending' | 'accepted' | 'rejected'
}

export interface SianGateway {
  importParcels(cuaa: string): Promise<ImportedParcel[]>
  submitNotebook(campaign: SianCampaign): Promise<{id:string}>
  getReceipt(id: string): Promise<SianReceipt | null>
}

export class SianUnavailableError extends Error {
  constructor() {
    super('Integrazione SIAN non attiva. Nessun dato trasmesso.')
    this.name = 'SianUnavailableError'
  }
}

// Fail closed in every environment. The test double lives exclusively in __tests__.
export class NotImplementedSianGateway implements SianGateway {
  async importParcels(_cuaa: string): Promise<never> { throw new SianUnavailableError() }
  async submitNotebook(_campaign: SianCampaign): Promise<never> { throw new SianUnavailableError() }
  async getReceipt(_id: string): Promise<never> { throw new SianUnavailableError() }
}
