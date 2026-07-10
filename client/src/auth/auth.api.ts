import { apiClient } from '../api/http'
import type { AuthResponse, User } from '../types'

export type SignupPayload = {
  organizationName: string
  organizationSlug?: string
  fullName: string
  email: string
  password: string
}

export type SignupResponse = AuthResponse & {
  organizationId: number
  organizationSlug: string
}

export type OrganizationOption = {
  name: string
  slug: string
}

export const authApi = {
  login: (organizationSlug: string, email: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/login', { organizationSlug, email, password }),
  platformLogin: (email: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/platform-login', { email, password }),
  signup: (payload: SignupPayload) =>
    apiClient.post<SignupResponse>('/auth/signup', payload),
  organizations: () => apiClient.get<{ data: OrganizationOption[] }>('/auth/organizations'),
  organizationRoles: (slug: string) => apiClient.get<{ data: string[] }>(`/auth/organizations/${encodeURIComponent(slug)}/roles`),
  currentUser: () => apiClient.get<{ user: User }>('/auth/me'),
  logout: () => apiClient.post('/auth/logout'),
}
