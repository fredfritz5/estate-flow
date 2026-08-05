import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { PropertyRecord } from '../../types'
import type { UnitDto } from '../../types/api'

export const propertiesApi = createResourceClient<PropertyRecord>('/properties')
export const unitsApi = createResourceClient<UnitDto>('/units')
export const updateUnitAvailability = (unitId: number, availabilityStatus: string) =>
  apiClient.patch(`/units/${unitId}/availability`, { availabilityStatus })
export const decommissionProperty = (propertyId: string) =>
  apiClient.patch<PropertyRecord>(`/properties/${propertyId}/decommission`)
export const reactivateProperty = (propertyId: string) =>
  apiClient.patch<PropertyRecord>(`/properties/${propertyId}/reactivate`)
