import type { ImportedParcel } from '../../../types/farmRegistry'
import type { SianCampaign, SianGateway, SianReceipt } from '../../../services/sian/sianGateway'

export class MockSianGateway implements SianGateway {
  private readonly receipts = new Map<string, SianReceipt>()

  constructor(
    private readonly parcels = new Map<string, ImportedParcel[]>(),
    private readonly status: SianReceipt['status'] = 'accepted',
  ) {}

  async importParcels(cuaa: string) {
    return structuredClone(this.parcels.get(cuaa) ?? [])
  }

  async submitNotebook(_campaign: SianCampaign) {
    const id = 'simulated-' + (this.receipts.size + 1)
    this.receipts.set(id, {id, simulated:true, status:this.status})
    return {id}
  }

  async getReceipt(id: string) {
    return structuredClone(this.receipts.get(id) ?? null)
  }
}
