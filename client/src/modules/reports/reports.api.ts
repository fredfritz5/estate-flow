import { apiClient } from '../../api/http'
import type { ApiQuery } from '../../types/api'

export const reportsApi = {
  occupancy: (params: ApiQuery) => apiClient.get('/reports/occupancy', { params }),
  income: (params: ApiQuery) => apiClient.get('/reports/income', { params }),
  sales: (params: ApiQuery) => apiClient.get('/reports/sales', { params }),
  maintenance: (params: ApiQuery) => apiClient.get('/reports/maintenance', { params }),
  export: (report: string, format: 'pdf' | 'xlsx', params: ApiQuery) =>
    apiClient.get(`/reports/${report}/export`, { params: { ...params, format }, responseType: 'blob' }),
}
