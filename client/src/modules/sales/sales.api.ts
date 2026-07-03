import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { LeadDto, ReservationDto, SaleDto } from '../../types/api'

export const leadsApi = createResourceClient<LeadDto>('/sales')
export const reservationsApi = createResourceClient<ReservationDto>('/sales/reservations')
export const salesApi = createResourceClient<SaleDto>('/sales/transactions')
export const convertReservationToSale = (reservationId: number, payload: { amount: number; paymentPlan?: string }) =>
  apiClient.post(`/sales/reservations/${reservationId}/convert`, payload)
