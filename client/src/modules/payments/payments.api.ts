import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { InvoiceDto, PaymentDto } from '../../types/api'

export const invoicesApi = createResourceClient<InvoiceDto>('/invoices')
export const paymentsApi = createResourceClient<PaymentDto>('/payments')
export const reversePayment = (paymentId: number, payload: { reason: string; approverId?: number }) =>
  apiClient.post(`/payments/${paymentId}/reverse`, payload)
export const reconcilePayments = (payload: { paymentIds: number[]; statementReference: string }) =>
  apiClient.post('/payments/reconcile', payload)
