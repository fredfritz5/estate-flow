import { apiClient } from './http'
import { optionId } from './lookups'
import type { DataTableRow, FormValues } from '../types'

type RentalModule = 'units' | 'tenants' | 'leases' | 'invoices' | 'payments'

type RentalListResponse<T> = {
  data: T[]
  total: number
}

type UnitRecord = {
  id: number
  propertyId: string
  property: string
  unitType: string
  listingType: string
  unitNumber: string
  bedrooms: number
  bathrooms: number
  rentAmount: number
  salePrice: number | null
  currency: string
  availabilityStatus: string
  currentTenant: string | null
}

type TenantRecord = {
  id: number
  fullName: string
  email?: string
  phone?: string
  nationalIdNumber?: string
  kraPin?: string
  emergencyContactName?: string
  emergencyContactPhone?: string
  status: string
  currentUnit?: string | null
  currentProperty?: string | null
  outstandingBalance: number
}

type LeaseRecord = {
  id: number
  tenantId: number
  tenant: string
  unitId: number
  unit: string
  property: string
  startDate: string
  endDate: string
  rentAmount: number
  billingFrequency: string
  securityDeposit: number
  status: string
}

type InvoiceRecord = {
  id: number
  invoiceNumber: string
  leaseId: number
  unitId?: number
  tenant: string
  unit: string
  property: string
  chargeType: string
  periodStart: string
  periodEnd: string
  amountDue: number
  amountPaid: number
  dueDate: string
  status: string
}

type PaymentRecord = {
  id: number
  invoiceId?: number
  saleId?: number
  amount: number
  channel: string
  referenceNumber?: string
  status: string
  paidAt: string
  invoiceNumber?: string
  tenant?: string
}

const endpoints: Record<RentalModule, string> = {
  units: '/rentals/units',
  tenants: '/rentals/tenants',
  leases: '/rentals/leases',
  invoices: '/rentals/invoices',
  payments: '/rentals/payments',
}

const propertyIds: Record<string, string> = {
  'Riverside Heights': 'prop-riverside-heights',
  'Amani Courtyard': 'prop-amani-courtyard',
  'Mombasa Road Studios': 'prop-mombasa-road-studios',
}

const unitIds: Record<string, number> = {
  'Riverside Heights - RH-A14': 101,
  'Amani Courtyard - AC-T03': 102,
  'Mombasa Road Studios - MS-S22': 103,
}

const tenantIds: Record<string, number> = {
  'Amina Wekesa': 201,
  'Maya Shah': 202,
  'Joseph Kariuki': 203,
}

const leaseIds: Record<string, number> = {
  'LS-2048 - Maya Shah': 302,
  'LS-2051 - Amina Wekesa': 301,
  'Maya Shah': 302,
  'Amina Wekesa': 301,
}

const invoiceIds: Record<string, number> = {
  'INV-2026-0001': 401,
  'INV-2026-0002': 402,
  'INV-2026-0003': 403,
}

function stringValue(values: FormValues, key: string) {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function numberValue(values: FormValues, key: string) {
  const value = Number(stringValue(values, key))
  return Number.isFinite(value) ? value : 0
}

function idValue(value: string, lookup: Record<string, string | number>) {
  if (lookup[value]) return lookup[value]
  const parsed = optionId(value)
  const numeric = Number(parsed)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : parsed
}

function money(value: number | null | undefined) {
  if (!value) return 'KES 0'
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function dateOnly(value: string) {
  return value?.slice(0, 10) || ''
}

function unitToRow(unit: UnitRecord): DataTableRow {
  const listingLabel = unit.listingType === 'ForSale' ? 'For sale' : 'For rent'
  return {
    id: String(unit.id),
    primary: unit.unitNumber,
    secondary: unit.currentTenant ? `${unit.property} • ${unit.currentTenant}` : `${unit.property} • ${listingLabel}`,
    status: unit.availabilityStatus,
    meta: unit.listingType === 'ForSale' ? money(unit.salePrice) : `${money(unit.rentAmount)}/mo`,
    formValues: {
      propertyId: unit.property,
      listingType: unit.listingType || 'ForRent',
      unitType: unit.unitType,
      unitNumber: unit.unitNumber,
      bedrooms: String(unit.bedrooms),
      bathrooms: String(unit.bathrooms),
      rentAmount: String(unit.rentAmount || ''),
      salePrice: String(unit.salePrice || ''),
      currency: unit.currency || 'KES',
      availabilityStatus: unit.availabilityStatus,
    },
  }
}

function tenantToRow(tenant: TenantRecord): DataTableRow {
  return {
    id: String(tenant.id),
    primary: tenant.fullName,
    secondary: tenant.currentUnit ? `${tenant.currentProperty} ${tenant.currentUnit}` : tenant.email || 'No active unit',
    status: tenant.status,
    meta: tenant.outstandingBalance > 0 ? `${money(tenant.outstandingBalance)} outstanding` : 'No balance',
    formValues: {
      fullName: tenant.fullName,
      email: tenant.email || '',
      phone: tenant.phone || '',
      nationalIdNumber: tenant.nationalIdNumber || '',
      kraPin: tenant.kraPin || '',
      emergencyContactName: tenant.emergencyContactName || '',
      emergencyContactPhone: tenant.emergencyContactPhone || '',
      status: tenant.status,
    },
  }
}

function leaseToRow(lease: LeaseRecord): DataTableRow {
  return {
    id: String(lease.id),
    primary: `${lease.property} ${lease.unit}`,
    secondary: `${lease.tenant} • ${dateOnly(lease.startDate)} to ${dateOnly(lease.endDate)}`,
    status: lease.status,
    meta: `${money(lease.rentAmount)}/mo`,
    formValues: {
      tenantId: lease.tenant,
      unitId: `${lease.property} - ${lease.unit}`,
      startDate: dateOnly(lease.startDate),
      endDate: dateOnly(lease.endDate),
      rentAmount: String(lease.rentAmount),
      billingFrequency: lease.billingFrequency,
      securityDeposit: String(lease.securityDeposit),
      status: lease.status,
    },
  }
}

function invoiceToRow(invoice: InvoiceRecord): DataTableRow {
  const balance = Math.max(invoice.amountDue - invoice.amountPaid, 0)
  return {
    id: String(invoice.id),
    primary: invoice.invoiceNumber || `Invoice #${invoice.id}`,
    secondary: `${invoice.tenant} • ${invoice.property} ${invoice.unit} • ${invoice.chargeType || 'Rent'}`,
    status: invoice.status,
    meta: balance > 0 ? `${money(balance)} balance` : `${money(invoice.amountPaid)} paid`,
    formValues: {
      leaseId: String(invoice.leaseId),
      chargeType: invoice.chargeType || 'Rent',
      periodStart: dateOnly(invoice.periodStart),
      periodEnd: dateOnly(invoice.periodEnd),
      amountDue: String(invoice.amountDue),
      amountPaid: String(invoice.amountPaid),
      dueDate: dateOnly(invoice.dueDate),
      status: invoice.status,
    },
  }
}

function paymentToRow(payment: PaymentRecord): DataTableRow {
  return {
    id: String(payment.id),
    primary: payment.referenceNumber || `Payment #${payment.id}`,
    secondary: payment.invoiceNumber ? `${payment.invoiceNumber} • ${payment.tenant || 'Tenant'}` : payment.channel,
    status: payment.status,
    meta: money(payment.amount),
    date: dateOnly(payment.paidAt),
    formValues: {
      invoiceId: payment.invoiceNumber || String(payment.invoiceId || ''),
      saleId: String(payment.saleId || ''),
      amount: String(payment.amount),
      channel: payment.channel,
      paymentDate: dateOnly(payment.paidAt),
      referenceNumber: payment.referenceNumber || '',
      status: payment.status,
    },
  }
}

function rowMapper(moduleName: RentalModule) {
  return {
    units: unitToRow,
    tenants: tenantToRow,
    leases: leaseToRow,
    invoices: invoiceToRow,
    payments: paymentToRow,
  }[moduleName]
}

function payloadFor(moduleName: RentalModule, values: FormValues) {
  if (moduleName === 'units') {
    return {
      propertyId: idValue(stringValue(values, 'propertyId'), propertyIds),
      listingType: stringValue(values, 'listingType') || 'ForRent',
      unitType: stringValue(values, 'unitType') || 'Apartment',
      unitNumber: stringValue(values, 'unitNumber'),
      bedrooms: numberValue(values, 'bedrooms'),
      bathrooms: numberValue(values, 'bathrooms'),
      rentAmount: numberValue(values, 'rentAmount'),
      salePrice: numberValue(values, 'salePrice') || null,
      currency: stringValue(values, 'currency') || 'KES',
      availabilityStatus: stringValue(values, 'availabilityStatus') || 'Vacant',
    }
  }

  if (moduleName === 'tenants') {
    return {
      fullName: stringValue(values, 'fullName'),
      email: stringValue(values, 'email'),
      phone: stringValue(values, 'phone'),
      nationalIdNumber: stringValue(values, 'nationalIdNumber'),
      kraPin: stringValue(values, 'kraPin'),
      emergencyContactName: stringValue(values, 'emergencyContactName'),
      emergencyContactPhone: stringValue(values, 'emergencyContactPhone'),
      status: stringValue(values, 'status') || 'Prospective',
    }
  }

  if (moduleName === 'leases') {
    return {
      tenantId: idValue(stringValue(values, 'tenantId'), tenantIds),
      unitId: idValue(stringValue(values, 'unitId'), unitIds),
      startDate: stringValue(values, 'startDate'),
      endDate: stringValue(values, 'endDate'),
      rentAmount: numberValue(values, 'rentAmount'),
      billingFrequency: stringValue(values, 'billingFrequency') || 'Monthly',
      securityDeposit: numberValue(values, 'securityDeposit'),
      status: stringValue(values, 'status') || 'Active',
    }
  }

  if (moduleName === 'invoices') {
    return {
      leaseId: idValue(stringValue(values, 'leaseId'), leaseIds),
      chargeType: stringValue(values, 'chargeType') || 'Rent',
      periodStart: stringValue(values, 'periodStart'),
      periodEnd: stringValue(values, 'periodEnd'),
      amountDue: numberValue(values, 'amountDue'),
      amountPaid: numberValue(values, 'amountPaid'),
      dueDate: stringValue(values, 'dueDate'),
    }
  }

  return {
    invoiceId: stringValue(values, 'invoiceId') ? idValue(stringValue(values, 'invoiceId'), invoiceIds) : undefined,
    saleId: stringValue(values, 'saleId') ? idValue(stringValue(values, 'saleId'), {}) : undefined,
    amount: numberValue(values, 'amount'),
    channel: stringValue(values, 'channel') || 'MobileMoney',
    paidAt: stringValue(values, 'paymentDate') || undefined,
    referenceNumber: stringValue(values, 'referenceNumber'),
    status: stringValue(values, 'status') || 'Completed',
  }
}

export const rentalModules = new Set<RentalModule>(['units', 'tenants', 'leases', 'invoices', 'payments'])

export const rentalsApi = {
  list: async (moduleName: RentalModule, filters?: Record<string, string | number | undefined>) => {
    const response = await apiClient.get<RentalListResponse<unknown>>(endpoints[moduleName], { params: filters })
    const mapper = rowMapper(moduleName) as (record: unknown) => DataTableRow
    return {
      data: response.data.data.map(mapper),
      total: response.data.total,
    }
  },
  create: async (moduleName: RentalModule, values: FormValues) => {
    const response = await apiClient.post<unknown>(endpoints[moduleName], payloadFor(moduleName, values))
    const record = moduleName === 'payments'
      ? (response.data as { payment: unknown }).payment
      : response.data
    const mapper = rowMapper(moduleName) as (record: unknown) => DataTableRow
    return mapper(record)
  },
  update: async (moduleName: RentalModule, id: string | number, values: FormValues) => {
    const response = await apiClient.put<unknown>(`${endpoints[moduleName]}/${id}`, payloadFor(moduleName, values))
    const mapper = rowMapper(moduleName) as (record: unknown) => DataTableRow
    return mapper(response.data)
  },
  remove: (moduleName: RentalModule, id: string | number) => apiClient.delete(`${endpoints[moduleName]}/${id}`),
  terminateLease: (id: string | number, moveOutDate?: string) =>
    apiClient.post(`${endpoints.leases}/${id}/terminate`, moveOutDate ? { moveOutDate } : {}),
}

export type { RentalModule }
