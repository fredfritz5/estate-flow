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
  chargeTypes?: string[]
  propertyId?: string
  rentAmount?: number | null
  billingFrequency?: string
  securityDeposit?: number | null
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
  amenities: LookupOption[]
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
  amenities: [],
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
  amenityIds: 'amenities',
}

export function formWithLookups(config: FormConfig, lookups: LookupCatalog | null) {
  return {
    ...config,
    fields: config.fields.map((field) => {
      // When a form asks for a property before its unit (maintenance today), narrow the unit
      // list to that property's units instead of showing every unit in the org flattened
      // together - a flat 40+ unit list is unusable to scan even though it's not truncated.
      if (field.name === 'unitId' && lookups && config.fields.some((candidate) => candidate.name === 'propertyId')) {
        const propertyOptionById = new Map(lookups.properties.map((property) => [property.value, property.option]))
        const optionsByDependency: Record<string, string[]> = {}
        lookups.units.forEach((unit) => {
          const propertyOption = unit.propertyId ? propertyOptionById.get(unit.propertyId) : undefined
          if (!propertyOption) return
          optionsByDependency[propertyOption] = optionsByDependency[propertyOption] || []
          optionsByDependency[propertyOption].push(unit.option)
        })
        return { ...field, dependsOn: 'propertyId', optionsByDependency }
      }

      // The charge types an invoice can bill depend on which lease (and so which property)
      // was picked - options come from that lease's own record, not a flat lookup list.
      if (field.name === 'chargeType' && lookups) {
        return {
          ...field,
          dependsOn: 'leaseId',
          optionsByDependency: Object.fromEntries(
            lookups.leases.map((lease) => [lease.option, lease.chargeTypes || ['Rent']]),
          ),
        }
      }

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
