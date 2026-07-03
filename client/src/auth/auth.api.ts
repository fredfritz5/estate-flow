import { apiClient } from '../api/http'
import type { AuthResponse, User } from '../types'

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/login', { email, password }),
  currentUser: () => apiClient.get<{ user: User }>('/auth/me'),
  logout: () => apiClient.post('/auth/logout'),
}
