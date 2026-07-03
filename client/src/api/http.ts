import axios from 'axios'
import type { InternalAxiosRequestConfig } from 'axios'
import { clearAccessToken, getAccessToken, setAccessToken } from '../auth/tokenStorage'

type RetryableRequest = InternalAxiosRequestConfig & { _retry?: boolean }

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

export function apiAssetUrl(path: string) {
  if (!path || path.startsWith('blob:') || /^https?:\/\//i.test(path)) return path
  const apiUrl = new URL(apiClient.defaults.baseURL || window.location.origin)
  return `${apiUrl.origin}${path.startsWith('/') ? path : `/${path}`}`
}

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken()

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config as RetryableRequest | undefined
    const skipsRefresh = /\/auth\/(login|refresh)/.test(request?.url || '')

    if (error.response?.status !== 401 || !request || request._retry || skipsRefresh) {
      return Promise.reject(error)
    }

    request._retry = true

    try {
      const response = await axios.post<{ accessToken: string }>(
        `${apiClient.defaults.baseURL}/auth/refresh`,
        undefined,
        { withCredentials: true },
      )
      setAccessToken(response.data.accessToken)
      request.headers.Authorization = `Bearer ${response.data.accessToken}`
      return apiClient(request)
    } catch (refreshError) {
      clearAccessToken()
      window.dispatchEvent(new Event('estateflow:session-expired'))
      return Promise.reject(refreshError)
    }
  },
)
