import { apiClient } from './http'
import type { ApiQuery } from '../types/api'

export function createResourceClient<TRecord, TCreate = Partial<TRecord>>(resource: string) {
  return {
    list: (params?: ApiQuery) =>
      apiClient.get<{ data: TRecord[]; total: number }>(resource, { params }),
    get: (id: string | number) => apiClient.get<TRecord>(`${resource}/${id}`),
    create: (payload: TCreate) => apiClient.post<TRecord>(resource, payload),
    update: (id: string | number, payload: Partial<TRecord>) =>
      apiClient.put<TRecord>(`${resource}/${id}`, payload),
    remove: (id: string | number) => apiClient.delete(`${resource}/${id}`),
  }
}
