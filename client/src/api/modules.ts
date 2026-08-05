import { apiClient } from './http'
import { optionId, optionLabel } from './lookups'
import type { DataTableRow, FormValues } from '../types'

type RealModule = 'sales' | 'accounting' | 'maintenance' | 'documents' | 'reports'

const endpoints: Record<RealModule, string> = {
  sales: '/sales',
  accounting: '/accounting',
  maintenance: '/maintenance',
  documents: '/documents',
  reports: '/reports',
}

function text(values: FormValues, key: string) {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function filesFromValues(values: FormValues) {
  return Object.values(values).flatMap((value) => Array.isArray(value) ? value : [])
}

function numberValue(values: FormValues, key: string) {
  const value = Number(text(values, key))
  return Number.isFinite(value) ? value : 0
}

function dateOnly(value?: string) {
  return value?.slice(0, 10) || ''
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value || 0)}`
}

function rowFor(moduleName: RealModule, record: Record<string, unknown>): DataTableRow {
  if (moduleName === 'sales') {
    return {
      id: String(record.id),
      primary: String(record.fullName || record.name || ''),
      secondary: String(record.unitLabel || record.detail || record.source || 'No unit selected'),
      status: String(record.stage || record.status || 'New'),
      meta: record.recordType
        ? `${record.recordType} • ${money(Number(record.amount || 0))}`
        : money(Number(record.budget || 0)),
      formValues: {
        fullName: String(record.fullName || ''),
        email: String(record.email || ''),
        phone: String(record.phone || ''),
        source: String(record.source || ''),
        unitId: String(record.unitLabel || record.unitId || ''),
        budget: String(record.budget || ''),
        stage: String(record.stage || ''),
        assignedAgentId: String(record.assignedAgent || record.assignedAgentId || ''),
        notes: String(record.notes || ''),
      },
    }
  }

  if (moduleName === 'accounting') {
    return {
      id: String(record.id),
      primary: String(record.accountCode || ''),
      secondary: `${record.sourceType || 'JournalEntry'} ${record.sourceId || ''}`.trim(),
      status: Number(record.creditAmount || 0) >= Number(record.debitAmount || 0) ? 'Posted' : 'Review',
      meta: `${money(Number(record.debitAmount || 0))} / ${money(Number(record.creditAmount || 0))}`,
      formValues: {
        entryDate: dateOnly(String(record.entryDate || '')),
        accountCode: String(record.accountCode || ''),
        debitAmount: String(record.debitAmount || ''),
        creditAmount: String(record.creditAmount || ''),
        propertyId: String(record.property || record.propertyId || ''),
        sourceType: String(record.sourceType || ''),
        sourceId: String(record.sourceId || ''),
        memo: String(record.memo || ''),
      },
    }
  }

  if (moduleName === 'maintenance') {
    return {
      id: String(record.id),
      primary: String(record.category || ''),
      secondary: String(record.unit || record.unitId || ''),
      status: String(record.status || 'New'),
      meta: String(record.priority || 'Normal'),
      formValues: {
        unitId: String(record.unit || record.unitId || ''),
        raisedByUserId: String(record.raisedBy || record.raisedByUserId || ''),
        category: String(record.category || ''),
        priority: String(record.priority || ''),
        status: String(record.status || ''),
        description: String(record.description || ''),
      },
    }
  }

  if (moduleName === 'documents') {
    return {
      id: String(record.id),
      primary: String(record.fileName || ''),
      secondary: `${record.entityType || ''} ${record.entityId || ''}`.trim(),
      status: `v${record.versionNumber || 1}`,
      meta: String(record.mimeType || record.publicUrl || 'Document'),
      formValues: {
        entityType: String(record.entityType || ''),
        entityId: String(record.entityId || ''),
        documentType: 'Other',
        versionNotes: '',
      },
    }
  }

  return {
    id: String(record.id),
    primary: String(record.reportType || ''),
    secondary: `${dateOnly(String(record.periodStart || ''))} to ${dateOnly(String(record.periodEnd || ''))}`,
    status: String(record.status || 'Ready'),
    meta: String(record.summary || record.format || 'On screen'),
    formValues: {
      reportType: String(record.reportType || ''),
      propertyId: String(record.property || record.propertyId || ''),
      ownerId: String(record.owner || record.ownerId || ''),
      status: String(record.status || ''),
      periodStart: dateOnly(String(record.periodStart || '')),
      periodEnd: dateOnly(String(record.periodEnd || '')),
      format: String(record.format || 'On screen'),
    },
  }
}

function payloadFor(moduleName: RealModule, values: FormValues) {
  if (moduleName === 'sales') {
    return {
      fullName: text(values, 'fullName'),
      email: text(values, 'email'),
      phone: text(values, 'phone'),
      source: text(values, 'source'),
      unitId: optionId(text(values, 'unitId')),
      budget: numberValue(values, 'budget'),
      stage: text(values, 'stage') || 'New',
      assignedAgentId: optionId(text(values, 'assignedAgentId')),
      notes: text(values, 'notes'),
    }
  }

  if (moduleName === 'accounting') {
    return {
      entryDate: text(values, 'entryDate'),
      accountCode: optionId(text(values, 'accountCode')),
      debitAmount: numberValue(values, 'debitAmount'),
      creditAmount: numberValue(values, 'creditAmount'),
      propertyId: optionId(text(values, 'propertyId')),
      sourceType: text(values, 'sourceType'),
      sourceId: text(values, 'sourceId'),
      memo: text(values, 'memo'),
    }
  }

  if (moduleName === 'maintenance') {
    return {
      unitId: optionId(text(values, 'unitId')),
      raisedByUserId: optionId(text(values, 'raisedByUserId')),
      category: text(values, 'category'),
      priority: text(values, 'priority'),
      status: text(values, 'status'),
      description: text(values, 'description'),
    }
  }

  if (moduleName === 'documents') {
    const entityType = text(values, 'entityType')
    const entityId = optionId(text(values, 'entityId'))
    return {
      entityType,
      entityId,
      fileName: `${text(values, 'documentType') || entityType}-${optionLabel(text(values, 'entityId'))}`,
      storagePath: '',
      publicUrl: '',
    }
  }

  return {
    reportType: text(values, 'reportType'),
    propertyId: optionId(text(values, 'propertyId')),
    ownerId: optionId(text(values, 'ownerId')),
    status: text(values, 'status') || 'Ready',
    periodStart: text(values, 'periodStart'),
    periodEnd: text(values, 'periodEnd'),
    format: text(values, 'format') || 'On screen',
  }
}

export const realModules = new Set<RealModule>(['sales', 'accounting', 'maintenance', 'documents', 'reports'])

export const modulesApi = {
  list: async (moduleName: RealModule) => {
    if (moduleName === 'sales') {
      const response = await apiClient.get<{ data: Record<string, unknown>[] }>('/workflows/sales/workflow')
      return {
        data: response.data.data.map((record) => rowFor(moduleName, record)),
        total: response.data.data.length,
      }
    }
    const response = await apiClient.get<{ data: Record<string, unknown>[]; total: number }>(endpoints[moduleName])
    return {
      data: response.data.data.map((record) => rowFor(moduleName, record)),
      total: response.data.total,
    }
  },
  create: async (moduleName: RealModule, values: FormValues) => {
    if (moduleName === 'documents') {
      const files = filesFromValues(values)
      if (files.length) {
        const formData = new FormData()
        formData.append('entityType', text(values, 'entityType'))
        formData.append('entityId', optionId(text(values, 'entityId')))
        files.forEach((file) => formData.append('files', file))
        const response = await apiClient.post<{ data: Record<string, unknown>[] }>('/documents/upload', formData)
        return rowFor(moduleName, response.data.data[0])
      }
    }
    const response = await apiClient.post<Record<string, unknown>>(endpoints[moduleName], payloadFor(moduleName, values))
    if (moduleName === 'reports') {
      const generated = await apiClient.post<{ data: unknown[] }>('/workflows/reports/generate', payloadFor(moduleName, values))
      return rowFor(moduleName, {
        ...response.data,
        summary: `${generated.data.data.length} generated rows`,
      })
    }
    return rowFor(moduleName, response.data)
  },
  update: async (moduleName: RealModule, id: string | number, values: FormValues) => {
    const response = await apiClient.put<Record<string, unknown>>(`${endpoints[moduleName]}/${id}`, payloadFor(moduleName, values))
    return rowFor(moduleName, response.data)
  },
  remove: (moduleName: RealModule, id: string | number) => apiClient.delete(`${endpoints[moduleName]}/${id}`),
}

export const resolveMaintenanceRequest = async (id: string | number, resolutionNotes: string) => {
  const response = await apiClient.patch<Record<string, unknown>>(`/maintenance/${id}/resolve`, {
    resolutionNotes: resolutionNotes || undefined,
  })
  return rowFor('maintenance', response.data)
}

export type { RealModule }
