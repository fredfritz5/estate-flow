import { apiClient } from '../api/http'
import type { AuthResponse, User } from '../types'

export type SignupPayload = {
  organizationName: string
  fullName: string
  email: string
  password: string
}

export type SignupResponse = AuthResponse & {
  organizationId: number
  organizationSlug: string
}

export type WorkspaceOption = {
  organizationId: number
  organizationName: string
  role: string
}

export type LoginResult =
  | ({ requiresWorkspaceSelection?: false } & AuthResponse)
  | { requiresWorkspaceSelection: true; selectionToken: string; workspaces: WorkspaceOption[] }

export type InviteDetails = {
  fullName: string
  email: string
  role: string
  organizationName: string
}

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post<LoginResult>('/auth/login', { email, password }),
  selectWorkspace: (selectionToken: string, organizationId: number) =>
    apiClient.post<AuthResponse>('/auth/select-workspace', { selectionToken, organizationId }),
  platformLogin: (email: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/platform-login', { email, password }),
  signup: (payload: SignupPayload) =>
    apiClient.post<SignupResponse>('/auth/signup', payload),
  currentUser: () => apiClient.get<{ user: User }>('/auth/me'),
  logout: () => apiClient.post('/auth/logout'),
  getInvite: (token: string) => apiClient.get<InviteDetails>(`/auth/invites/${encodeURIComponent(token)}`),
  acceptInvite: (token: string, password: string) =>
    apiClient.post<AuthResponse>(`/auth/invites/${encodeURIComponent(token)}/accept`, { password }),
  forgotPassword: (email: string) => apiClient.post<{ message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) =>
    apiClient.post<AuthResponse>(`/auth/reset-password/${encodeURIComponent(token)}`, { password }),
}
