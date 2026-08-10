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
  unitCategory?: string
  unitSubtype?: string | null
  listingType: string
  unitNumber: string
  blockWing?: string | null
  bedrooms: number
  bathrooms: number
  toilets?: number | null
  kitchens?: number | null
  balconies?: number | null
  furnishing?: string | null
  yearBuilt?: number | null
  unitOrientation?: string | null
  areaSqm?: number | null
  rentAmount: number
  salePrice: number | null
  currency: string
  securityDeposit?: number | null
  serviceCharge?: number | null
  billingFrequency?: string | null
  waterMeterNumber?: string | null
  electricityMeterNumber?: string | null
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
  currentUnitId?: number | null
  currentUnit?: string | null
  currentPropertyId?: string | null
  currentProperty?: string | null
  activeLeaseId?: number | null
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
      propertyId: `${unit.propertyId} - ${unit.property}`,
      listingType: unit.listingType || 'ForRent',
      unitType: unit.unitType,
      unitCategory: unit.unitCategory || 'Residential',
      unitSubtype: unit.unitSubtype || '',
      unitNumber: unit.unitNumber,
      blockWing: unit.blockWing || '',
      areaSqm: String(unit.areaSqm || ''),
      bedrooms: String(unit.bedrooms),
      bathrooms: String(unit.bathrooms),
      toilets: String(unit.toilets || ''),
      kitchens: String(unit.kitchens || ''),
      balconies: String(unit.balconies || ''),
      furnishing: unit.furnishing || '',
      yearBuilt: String(unit.yearBuilt || ''),
      unitOrientation: unit.unitOrientation || '',
      rentAmount: String(unit.rentAmount || ''),
      securityDeposit: String(unit.securityDeposit || ''),
      serviceCharge: String(unit.serviceCharge || ''),
      billingFrequency: unit.billingFrequency || 'Monthly',
      salePrice: String(unit.salePrice || ''),
      currency: unit.currency || 'KES',
      availabilityStatus: unit.availabilityStatus,
      waterMeterNumber: unit.waterMeterNumber || '',
      electricityMeterNumber: unit.electricityMeterNumber || '',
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
      activeLeaseId: String(tenant.activeLeaseId || ''),
      currentUnitId: String(tenant.currentUnitId || ''),
      currentPropertyId: tenant.currentPropertyId || '',
      currentProperty: tenant.currentProperty || '',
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
      tenantId: `${lease.tenantId} - ${lease.tenant}`,
      unitId: `${lease.unitId} - ${lease.unit}`,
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
      invoiceId: payment.invoiceId ? `${payment.invoiceId} - ${payment.invoiceNumber || ''}` : '',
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

// The legacy `unit_type` ENUM (Apartment/Office/Shop/House/Land) is kept alive alongside the
// new category/subtype taxonomy for 13 other files that still read it - derive a reasonable
// value from the new fields instead of asking the user to fill in both.
function legacyUnitType(unitCategory: string, unitSubtype: string) {
  const subtype = unitSubtype.toLowerCase()
  if (unitCategory === 'Commercial') {
    return /shop|retail|market|kiosk|showroom|supermarket/.test(subtype) ? 'Shop' : 'Office'
  }
  if (unitCategory === 'Mixed Use') return 'Office'
  return /house|villa|bungalow|cottage|farmhouse|mansion|townhouse/.test(subtype) ? 'House' : 'Apartment'
}

function payloadFor(moduleName: RentalModule, values: FormValues) {
  if (moduleName === 'units') {
    const unitCategory = stringValue(values, 'unitCategory') || 'Residential'
    const unitSubtype = stringValue(values, 'unitSubtype')
    const listingType = stringValue(values, 'listingType') || 'ForRent'
    return {
      propertyId: idValue(stringValue(values, 'propertyId'), propertyIds),
      listingType,
      unitType: legacyUnitType(unitCategory, unitSubtype),
      unitCategory,
      unitSubtype: unitSubtype || null,
      unitNumber: stringValue(values, 'unitNumber'),
      blockWing: stringValue(values, 'blockWing') || null,
      areaSqm: numberValue(values, 'areaSqm') || null,
      bedrooms: numberValue(values, 'bedrooms'),
      bathrooms: numberValue(values, 'bathrooms'),
      toilets: numberValue(values, 'toilets') || null,
      kitchens: numberValue(values, 'kitchens') || null,
      balconies: numberValue(values, 'balconies') || null,
      furnishing: stringValue(values, 'furnishing') || null,
      yearBuilt: numberValue(values, 'yearBuilt') || null,
      unitOrientation: stringValue(values, 'unitOrientation') || null,
      rentAmount: listingType !== 'ForSale' ? numberValue(values, 'rentAmount') : null,
      salePrice: listingType !== 'ForRent' ? (numberValue(values, 'salePrice') || null) : null,
      currency: stringValue(values, 'currency') || 'KES',
      securityDeposit: numberValue(values, 'securityDeposit') || null,
      serviceCharge: numberValue(values, 'serviceCharge') || null,
      billingFrequency: stringValue(values, 'billingFrequency') || 'Monthly',
      waterMeterNumber: stringValue(values, 'waterMeterNumber') || null,
      electricityMeterNumber: stringValue(values, 'electricityMeterNumber') || null,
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

// The shared "template" section of the bulk-create form uses the exact same field names as
// the normal unit form, so the same payloadFor('units', ...) conversion (number coercion,
// legacy unitType derivation, etc.) applies unchanged - unitNumber/unitSubtype just aren't
// present in the template's own values and get overwritten per-row on the server.
export const bulkCreateUnits = (templateValues: FormValues, rows: { unitNumber: string; unitSubtype: string }[]) =>
  apiClient.post<{ created: number }>('/rentals/units/bulk', {
    template: payloadFor('units', templateValues),
    rows,
  })

// Every tenant is created together with the lease that places them in a unit - one call,
// one transaction on the server, never a tenant record left dangling with no lease.
export const createTenantWithLease = async (values: FormValues) => {
  const response = await apiClient.post<unknown>('/rentals/tenants/with-lease', {
    fullName: stringValue(values, 'fullName'),
    email: stringValue(values, 'email'),
    phone: stringValue(values, 'phone'),
    nationalIdNumber: stringValue(values, 'nationalIdNumber'),
    kraPin: stringValue(values, 'kraPin'),
    emergencyContactName: stringValue(values, 'emergencyContactName'),
    emergencyContactPhone: stringValue(values, 'emergencyContactPhone'),
    unitId: optionId(stringValue(values, 'unitId')),
    startDate: stringValue(values, 'startDate'),
    endDate: stringValue(values, 'endDate'),
    rentAmount: numberValue(values, 'rentAmount'),
    billingFrequency: stringValue(values, 'billingFrequency') || 'Monthly',
    securityDeposit: numberValue(values, 'securityDeposit'),
  })
  return tenantToRow(response.data as TenantRecord)
}

export type MeterReading = {
  id: number
  unitId: number
  chargeType: string
  periodStart: string
  previousReading: number
  currentReading: number
  ratePerUnit: number
  amount: number
  recordedByUserId: string | null
  createdAt: string
}

export const getLatestMeterReading = (unitId: string | number) =>
  apiClient.get<MeterReading | null>(`/rentals/units/${unitId}/meter-readings/latest`)

export const recordMeterReading = (unitId: string | number, currentReading: number) =>
  apiClient.post<MeterReading>(`/rentals/units/${unitId}/meter-readings`, { currentReading })

export type AllocatePaymentResult = {
  allocated: number
  invoicesCovered: { id: number; chargeType: string; invoiceNumber: string }[]
  payments: { id: number; invoiceId: number }[]
}

// One lump sum, split oldest-charge-first across whatever a tenant currently owes (rent,
// water, other fees together) - staff record what was actually paid, the server figures out
// which invoices it covers instead of paying each one separately.
export const allocatePayment = (payload: { tenantId: number; amount: number; channel: string; paymentDate?: string; referenceNumber?: string }) =>
  apiClient.post<AllocatePaymentResult>('/rentals/payments/allocate', payload)

export type { RentalModule }
