import { apiClient } from './http'

export type PlatformOrganization = {
  id: number
  name: string
  slug: string
  status: string
  createdAt: string
  userCount: number
  propertyCount: number
  unitCount: number
  tenantCount: number
}

export const platformApi = {
  organizations: () => apiClient.get<{ data: PlatformOrganization[]; total: number }>('/platform/organizations'),
}
