import { apiClient } from './http'
import type { DataTableRow, FormValues, OwnerStatement } from '../types'

type OwnerRecord = {
  id: number
  fullName: string
  email?: string
  phone?: string
  kraPin?: string
  idNumber?: string
  bankAccountNumber?: string
  managementFeeType: string
  managementFeeValue: number
  isActive: boolean
  propertyCount: number
  unitCount: number
  portfolio?: {
    id: string
    title: string
    status?: string
    location?: string
    unitCount: number
    occupiedUnits: number
    expectedMonthlyRent: number
    billedAmount: number
    collectedAmount: number
    outstandingAmount: number
    openMaintenance: number
  }[]
  statement?: OwnerStatement
}

function stringValue(values: FormValues, key: string) {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function numberValue(values: FormValues, key: string) {
  const value = Number(stringValue(values, key))
  return Number.isFinite(value) ? value : 0
}

function ownerToRow(owner: OwnerRecord): DataTableRow {
  const propertyLabel = owner.propertyCount === 1 ? 'property' : 'properties'
  const unitLabel = owner.unitCount === 1 ? 'unit' : 'units'
  const portfolioSummary = owner.portfolio?.length
    ? owner.portfolio
        .map((property) => `${property.title} (${property.unitCount} ${property.unitCount === 1 ? 'unit' : 'units'})`)
        .join(', ')
    : ''

  return {
    id: String(owner.id),
    primary: owner.fullName,
    secondary: `${owner.propertyCount} ${propertyLabel} / ${owner.unitCount} ${unitLabel}`,
    status: owner.isActive ? 'Active' : 'Inactive',
    meta: owner.statement
      ? `Outstanding KES ${new Intl.NumberFormat('en-KE').format(owner.statement.outstandingAmount)}`
      : `${owner.managementFeeType} ${owner.managementFeeValue}`,
    ownerStatement: owner.statement,
    formValues: {
      fullName: owner.fullName,
      email: owner.email || '',
      phone: owner.phone || '',
      kraPin: owner.kraPin || '',
      idNumber: owner.idNumber || '',
      portfolio: portfolioSummary,
      propertyCount: String(owner.propertyCount),
      unitCount: String(owner.unitCount),
      expectedMonthlyRent: owner.statement ? `KES ${new Intl.NumberFormat('en-KE').format(owner.statement.expectedMonthlyRent)}` : '',
      collectedAmount: owner.statement ? `KES ${new Intl.NumberFormat('en-KE').format(owner.statement.collectedAmount)}` : '',
      outstandingAmount: owner.statement ? `KES ${new Intl.NumberFormat('en-KE').format(owner.statement.outstandingAmount)}` : '',
      openMaintenance: owner.statement ? String(owner.statement.openMaintenance) : '',
      bankAccountNumber: owner.bankAccountNumber || '',
      managementFeeType: owner.managementFeeType,
      managementFeeValue: String(owner.managementFeeValue),
      isActive: owner.isActive ? 'Active' : 'Inactive',
    },
  }
}

function payloadFor(values: FormValues) {
  return {
    fullName: stringValue(values, 'fullName'),
    email: stringValue(values, 'email'),
    phone: stringValue(values, 'phone'),
    kraPin: stringValue(values, 'kraPin'),
    idNumber: stringValue(values, 'idNumber'),
    bankAccountNumber: stringValue(values, 'bankAccountNumber'),
    managementFeeType: stringValue(values, 'managementFeeType') || 'Percentage',
    managementFeeValue: numberValue(values, 'managementFeeValue'),
    isActive: stringValue(values, 'isActive') !== 'Inactive',
  }
}

export const ownersTableApi = {
  list: async () => {
    const response = await apiClient.get<{ data: OwnerRecord[]; total: number }>('/owners')
    return {
      data: response.data.data.map(ownerToRow),
      total: response.data.total,
    }
  },
  create: async (values: FormValues) => {
    const response = await apiClient.post<OwnerRecord>('/owners', payloadFor(values))
    return ownerToRow(response.data)
  },
  update: async (id: string | number, values: FormValues) => {
    const response = await apiClient.put<OwnerRecord>(`/owners/${id}`, payloadFor(values))
    return ownerToRow(response.data)
  },
  remove: (id: string | number) => apiClient.delete(`/owners/${id}`),
}
