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
  const apiUrl = new URL(apiClient.defaults.baseURL || '/', window.location.origin)
  return `${apiUrl.origin}${path.startsWith('/') ? path : `/${path}`}`
}

// Surfaces the backend's actual message (e.g. "This record is still used by related
// records and cannot be deleted.") instead of a generic fallback, so users understand
// *why* an action failed rather than just that it did.
export function apiErrorMessage(error: unknown, fallback: string) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || fallback
    : fallback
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
    // Pre-auth endpoints (and the refresh endpoint itself) must never trigger a
    // refresh-and-retry - a wrong-password 401 here is a real answer, not an expired
    // session, and retrying with a stale/absent refresh cookie was masking the actual
    // "invalid email or password" error behind a confusing "refresh token required" one.
    const skipsRefresh = /\/auth\/(login|platform-login|signup|refresh)\b/.test(request?.url || '')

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
      window.dispatchEvent(new Event('razzoproperty:session-expired'))
      return Promise.reject(refreshError)
    }
  },
)
