import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { TenantDto } from '../../types/api'

export const tenantsApi = createResourceClient<TenantDto>('/tenants')
export const getTenantCommunications = (tenantId: number) =>
  apiClient.get(`/tenants/${tenantId}/communications`)
export const addTenantCommunication = (tenantId: number, payload: { channel: string; message: string }) =>
  apiClient.post(`/tenants/${tenantId}/communications`, payload)
