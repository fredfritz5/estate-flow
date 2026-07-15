import { apiClient } from './http'

export type UploadedDocument = {
  id: number
  entityType: string
  entityId: string
  fileName: string
  storagePath: string
  publicUrl: string
  mimeType: string
  sizeBytes: number
  versionNumber: number
}

export function uploadDocuments({
  entityId,
  entityType,
  files,
}: {
  entityType: string
  entityId: string | number
  files: File[]
}) {
  const formData = new FormData()
  formData.append('entityType', entityType)
  formData.append('entityId', String(entityId))
  files.forEach((file) => formData.append('files', file))

  return apiClient.post<{ data: UploadedDocument[]; total: number }>('/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
