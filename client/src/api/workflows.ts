import { apiClient } from './http'

export type WorkflowRecord = Record<string, string | number | boolean | null>

export const workflowsApi = {
  ownerStatements: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/owners/statements'),
  ownerPayouts: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/owners/payouts'),
  vendors: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/maintenance/vendors'),
  workOrders: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/maintenance/work-orders'),
  quotes: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/maintenance/quotes'),
  vendorBills: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/maintenance/vendor-bills'),
  vendorPayments: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/maintenance/vendor-payments'),
  createVendor: (payload: Record<string, unknown>) => apiClient.post<WorkflowRecord>('/workflows/maintenance/vendors', payload),
  updateVendor: (id: string | number, payload: Record<string, unknown>) => apiClient.put<WorkflowRecord>(`/workflows/maintenance/vendors/${id}`, payload),
  deleteVendor: (id: string | number) => apiClient.delete(`/workflows/maintenance/vendors/${id}`),
  createQuote: (payload: Record<string, unknown>) => apiClient.post<WorkflowRecord>('/workflows/maintenance/quotes', payload),
  updateQuote: (id: string | number, payload: Record<string, unknown>) => apiClient.put<WorkflowRecord>(`/workflows/maintenance/quotes/${id}`, payload),
  deleteQuote: (id: string | number) => apiClient.delete(`/workflows/maintenance/quotes/${id}`),
  createWorkOrder: (payload: Record<string, unknown>) => apiClient.post<WorkflowRecord>('/workflows/maintenance/work-orders', payload),
  updateWorkOrder: (id: string | number, payload: Record<string, unknown>) => apiClient.put<WorkflowRecord>(`/workflows/maintenance/work-orders/${id}`, payload),
  createVendorBill: (payload: Record<string, unknown>) => apiClient.post<WorkflowRecord>('/workflows/maintenance/vendor-bills', payload),
  createVendorPayment: (payload: Record<string, unknown>) => apiClient.post<WorkflowRecord>('/workflows/maintenance/vendor-payments', payload),
  salesWorkflow: () => apiClient.get<{ leads: number; reservations: number; sales: number; data: WorkflowRecord[] }>('/workflows/sales/workflow'),
  trialBalance: () => apiClient.get<{ data: WorkflowRecord[]; totalDebit: number; totalCredit: number }>('/workflows/accounting/trial-balance'),
  generateReport: (payload: Record<string, string>) => apiClient.post<{ reportType: string; periodStart: string; periodEnd: string; data: WorkflowRecord[] }>('/workflows/reports/generate', payload),
  notifications: () => apiClient.get<{ data: WorkflowRecord[]; total: number }>('/workflows/notifications'),
  collectionsStatus: () => apiClient.get<{ data: CollectionsStatusTenant[] }>('/workflows/rent-collection/status'),
  collectionSummary: (month?: string) =>
    apiClient.get<{ data: CollectionSummaryRow[] }>('/workflows/rent-collection/summary', { params: month ? { month } : undefined }),
  ownerPayoutSnapshot: () => apiClient.get<{ data: OwnerPayoutSnapshotRow[] }>('/workflows/owners/payout-snapshot'),
  billingLedger: () => apiClient.get<{ data: BillingLedgerRow[]; total: number }>('/workflows/billing/ledger'),
  sendManualNotification: (payload: { tenantId: string; channel: string; subject?: string; body: string }) =>
    apiClient.post('/workflows/notifications/send-manual', payload),
  listTriggers: () => apiClient.get<{ data: AutomationTrigger[]; total: number }>('/workflows/automation/triggers'),
  createTrigger: (payload: AutomationTriggerInput) => apiClient.post<AutomationTrigger>('/workflows/automation/triggers', payload),
  updateTrigger: (id: number, payload: AutomationTriggerInput) => apiClient.put<AutomationTrigger>(`/workflows/automation/triggers/${id}`, payload),
  deleteTrigger: (id: number) => apiClient.delete(`/workflows/automation/triggers/${id}`),
  reorderTriggers: (orderedIds: number[]) => apiClient.put<{ data: AutomationTrigger[]; total: number }>('/workflows/automation/triggers/reorder', { orderedIds }),
}

export type AutomationChannelContent = { active: boolean; body: string; subject?: string }
export type AutomationChannels = { SMS: AutomationChannelContent; Email: AutomationChannelContent }
export type AutomationAudience = { active: boolean; future: boolean; vacated: boolean }

export type AutomationTrigger = {
  id: number
  eventType: string
  label: string
  offsetDays: number
  audience: AutomationAudience
  channels: AutomationChannels
  sortOrder: number
  isActive: boolean
}

export type AutomationTriggerInput = {
  label: string
  offsetDays: number
  audience: AutomationAudience
  channels: AutomationChannels
  isActive?: boolean
}

export type BillingLedgerRow = {
  invoiceId: number
  invoiceNumber: string
  chargeType: string
  periodStart: string
  dueDate: string
  amountDue: number
  amountPaid: number
  status: string
  unitId: number
  unitNumber: string
  unitIsActive: boolean
  unitAvailabilityStatus: string
  propertyId: string
  propertyTitle: string
  propertyIsActive: boolean
  tenantName: string
}

export type CollectionsStatusCharge = {
  invoiceId: number
  invoiceNumber: string
  chargeType: string
  balance: number
  dueDate: string
  status: string
  daysUntilDue: number | null
  remindersSent: { stage: string; status: string; sentAt: string }[]
}

export type CollectionsStatusTenant = {
  tenantId: number
  tenantName: string
  propertyId: string
  propertyTitle: string
  unitId: number
  unitNumber: string
  unit: string
  expectedMonthly: number
  totalBalance: number
  charges: CollectionsStatusCharge[]
}

export type CollectionSummaryRow = {
  chargeType: string
  billedAmount: number
  collectedAmount: number
  outstandingAmount: number
  collectionRate: number
}

export type OwnerPayoutSnapshotRow = {
  ownerId: number
  owner: string
  periodStart: string
  periodEnd: string
  rentalIncome: number
  expenses: number
  managementFee: number
  payoutAmount: number
}
