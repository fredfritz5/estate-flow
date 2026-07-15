import { apiClient } from '../../api/http'

export const getDashboardSummary = () => apiClient.get('/dashboard')
