import { apiClient } from './http'
import type { FormConfig } from '../types'

export type LookupOption = {
  value: string
  label: string
  option: string
  amountDue?: number
  amountPaid?: number
  balance?: number
  costAmount?: number
}

export type LookupCatalog = {
  owners: LookupOption[]
  properties: LookupOption[]
  units: LookupOption[]
  vacantUnits: LookupOption[]
  tenants: LookupOption[]
  leases: LookupOption[]
  invoices: LookupOption[]
  users: LookupOption[]
  roles: LookupOption[]
  vendors: LookupOption[]
  maintenanceRequests: LookupOption[]
  workOrders: LookupOption[]
  vendorBills: LookupOption[]
  quotes: LookupOption[]
}

const emptyLookups: LookupCatalog = {
  owners: [],
  properties: [],
  units: [],
  vacantUnits: [],
  tenants: [],
  leases: [],
  invoices: [],
  users: [],
  roles: [],
  vendors: [],
  maintenanceRequests: [],
  workOrders: [],
  vendorBills: [],
  quotes: [],
}

export const lookupsApi = {
  list: () => apiClient.get<LookupCatalog>('/lookups'),
}

export function lookupOptions(lookups: LookupCatalog | null, key: keyof LookupCatalog) {
  return (lookups || emptyLookups)[key].map((item) => item.option)
}

export function optionId(value: string) {
  const separator = value.indexOf(' - ')
  return separator > -1 ? value.slice(0, separator) : value
}

export function optionLabel(value: string) {
  const separator = value.indexOf(' - ')
  const label = separator > -1 ? value.slice(separator + 3) : value
  return label.replace(/\s+\([^)]+\)$/, '')
}

const fieldLookupMap: Record<string, keyof LookupCatalog> = {
  ownerId: 'owners',
  propertyId: 'properties',
  prospectiveUnitId: 'units',
  unitId: 'units',
  tenantId: 'tenants',
  leaseId: 'leases',
  invoiceId: 'invoices',
  raisedByUserId: 'users',
  assignedAgentId: 'users',
  recordedByUserId: 'users',
  roleId: 'roles',
  vendorId: 'vendors',
  maintenanceRequestId: 'maintenanceRequests',
  workOrderId: 'workOrders',
  vendorBillId: 'vendorBills',
  quoteId: 'quotes',
  assignedUserId: 'users',
  completedByUserId: 'users',
  inspectedByUserId: 'users',
}

export function formWithLookups(config: FormConfig, lookups: LookupCatalog | null) {
  return {
    ...config,
    fields: config.fields.map((field) => {
      const lookupKey = field.name === 'unitId' && /vacant/i.test(field.label)
        ? 'vacantUnits'
        : fieldLookupMap[field.name]
      return lookupKey
        ? {
            ...field,
            options: lookupOptions(lookups, lookupKey),
            ...((field.name === 'invoiceId' || field.name === 'vendorBillId') && lookups
              ? {
                  prefillTarget: 'amount',
                  prefillValues: Object.fromEntries(
                    (field.name === 'invoiceId' ? lookups.invoices : lookups.vendorBills)
                      .map((item) => [item.option, String(item.balance ?? '')]),
                  ),
                }
              : {}),
            ...(field.name === 'workOrderId' && lookups
              ? {
                  prefillTarget: config.fields.some((candidate) => candidate.name === 'costAmount') ? 'costAmount' : 'amount',
                  prefillValues: Object.fromEntries(
                    lookups.workOrders.map((workOrder) => [workOrder.option, String(workOrder.costAmount || '')]),
                  ),
                }
              : {}),
          }
        : field
    }),
  }
}
