import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { OwnerDto } from '../../types/api'

export const ownersApi = createResourceClient<OwnerDto>('/owners')
export const getOwnerStatements = (ownerId: number) =>
  apiClient.get(`/owners/${ownerId}/statements`)
