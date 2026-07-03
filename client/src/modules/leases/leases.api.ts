import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { LeaseDto } from '../../types/api'

export const leasesApi = createResourceClient<LeaseDto>('/leases')
export const renewLease = (leaseId: number, payload: Pick<LeaseDto, 'startDate' | 'endDate' | 'rentAmount'>) =>
  apiClient.post(`/leases/${leaseId}/renew`, payload)
export const terminateLease = (leaseId: number, payload: { terminationReason: string; moveOutDate: string }) =>
  apiClient.post(`/leases/${leaseId}/terminate`, payload)
