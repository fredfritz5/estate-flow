import { apiClient } from '../../api/http'

export type ImportRow = {
  rowNumber: number
  fields: Record<string, unknown>
  errors: { field: string; message: string }[]
  status: 'create' | 'skip' | 'error'
  skipReason?: string
  unresolvedReference?: { entityType: 'owner' | 'property' | 'unit'; refCode: string }
  suggestedMatches?: { id: string | number; label: string }[]
}

export type ImportSheetResult = {
  rows: ImportRow[]
  counts: { total: number; create: number; skip: number; error: number }
}

export type ImportAnalysis = {
  templateVersionRecognized: boolean
  missingSheets: string[]
  headerMismatch?: boolean
  oldTemplateDetected?: boolean
  ok: boolean
  sheets: Record<string, ImportSheetResult>
}

export type ImportCommitResult = {
  created: Record<string, number>
  skipped: Record<string, number>
  analysis: ImportAnalysis
}

export type ImportModuleKey = 'owners' | 'properties' | 'units' | 'tenants-leases' | 'vendors'

function downloadTemplate(path: string, filename: string) {
  return apiClient.get(path, { responseType: 'blob' }).then((response) => {
    const url = window.URL.createObjectURL(new Blob([response.data]))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  })
}

function upload<T>(path: string, file: File) {
  const formData = new FormData()
  formData.append('file', file)
  return apiClient.post<T>(path, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export const importApi = {
  downloadModuleTemplate: (moduleKey: ImportModuleKey) =>
    downloadTemplate(`/imports/${moduleKey}/template`, `RazzoProperty-${moduleKey}-Template.xlsx`),
  previewModule: (moduleKey: ImportModuleKey, file: File, contextPropertyId?: string) => {
    const query = contextPropertyId ? `?propertyId=${encodeURIComponent(contextPropertyId)}` : ''
    return upload<ImportAnalysis>(`/imports/${moduleKey}/preview${query}`, file)
  },
  confirmModule: (moduleKey: ImportModuleKey, file: File, contextPropertyId?: string) => {
    const query = contextPropertyId ? `?propertyId=${encodeURIComponent(contextPropertyId)}` : ''
    return upload<ImportCommitResult>(`/imports/${moduleKey}/confirm${query}`, file)
  },
  mapReference: (entityType: 'owner' | 'property' | 'unit', refCode: string, entityId: string | number) =>
    apiClient.post('/imports/references/map', { entityType, refCode, entityId }),
  downloadOnboardingTemplate: () => downloadTemplate('/imports/onboarding/template', 'RazzoProperty-Onboarding-Template.xlsx'),
  previewOnboarding: (file: File) => upload<ImportAnalysis>('/imports/onboarding/preview', file),
  confirmOnboarding: (file: File) => upload<ImportCommitResult>('/imports/onboarding/confirm', file),
}

export const SHEET_LABELS: Record<string, string> = {
  owners: 'Owners',
  properties: 'Properties',
  units: 'Units',
  tenantsLeases: 'Tenants & Leases',
  vendors: 'Vendors',
}

export const MODULE_SHEET_KEY: Record<ImportModuleKey, string> = {
  owners: 'owners',
  properties: 'properties',
  units: 'units',
  'tenants-leases': 'tenantsLeases',
  vendors: 'vendors',
}
