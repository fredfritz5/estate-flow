import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { ApiQuery, TransactionDto } from '../../types/api'

export const ledgerApi = createResourceClient<TransactionDto>('/accounting')
export const journalEntriesApi = createResourceClient<TransactionDto>('/accounting/journal-entries')
export const getTrialBalance = (params: ApiQuery) =>
  apiClient.get('/workflows/accounting/trial-balance', { params })
