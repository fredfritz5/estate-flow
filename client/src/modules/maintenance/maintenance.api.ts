import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { MaintenanceRequestDto, VendorDto, WorkOrderDto } from '../../types/api'

export const maintenanceRequestsApi = createResourceClient<MaintenanceRequestDto>('/maintenance')
export const workOrdersApi = createResourceClient<WorkOrderDto>('/workflows/maintenance/work-orders')
export const vendorsApi = createResourceClient<VendorDto>('/workflows/maintenance/vendors')
export const assignWorkOrder = (workOrderId: number, payload: { vendorId?: number; assignedUserId?: number }) =>
  apiClient.patch(`/workflows/maintenance/work-orders/${workOrderId}/assign`, payload)
