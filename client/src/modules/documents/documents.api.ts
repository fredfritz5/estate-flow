import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { DocumentDto } from '../../types/api'

export const documentsApi = createResourceClient<DocumentDto, FormData>('/documents')
export const getDocumentVersions = (documentId: number) =>
  apiClient.get(`/documents/${documentId}/versions`)
