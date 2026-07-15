import { apiClient } from '../../api/http'

export type SystemSetting = {
  key: string
  group: string
  value: unknown
  valueType: string
  isSensitive: boolean
}

export type SettingsRole = {
  id: number
  name: string
  description?: string
  permissions: string[]
}

export type SettingsUser = {
  id: string
  fullName: string
  email: string
  phone?: string
  roleName: string
  status: string
  isActive: boolean
}

export type NotificationTemplate = {
  id: number
  templateKey: string
  channel: string
  subject?: string
  body: string
  isActive: boolean
}

export type IntegrationSetting = {
  id: number
  providerKey: string
  providerName: string
  category: string
  status: string
  configValues?: unknown
  isEnabled: boolean
}

export type SettingsOverview = {
  settings: SystemSetting[]
  notificationTemplates: NotificationTemplate[]
  integrations: IntegrationSetting[]
  roles: SettingsRole[]
  users: SettingsUser[]
}

export const settingsApi = {
  overview: () => apiClient.get<SettingsOverview>('/settings/overview'),
  listSystemSettings: (group?: string) =>
    apiClient.get<{ data: SystemSetting[]; total: number }>('/settings/system-settings', { params: { group } }),
  updateSystemSettings: (settings: SystemSetting[]) =>
    apiClient.put<{ data: SystemSetting[]; total: number }>('/settings/system-settings', { settings }),
  listRoles: () => apiClient.get<{ data: SettingsRole[]; total: number }>('/settings/roles'),
  listUsers: () => apiClient.get<{ data: SettingsUser[]; total: number }>('/settings/users'),
  createUser: (payload: {
    fullName: string
    email: string
    phone?: string
    roleName?: string
    roleId?: string
    temporaryPassword?: string
    isActive?: boolean
  }) => apiClient.post<SettingsUser>('/settings/users', payload),
  listNotificationTemplates: () =>
    apiClient.get<{ data: NotificationTemplate[]; total: number }>('/settings/notification-templates'),
  saveNotificationTemplate: (payload: Partial<NotificationTemplate> & { templateKey: string; channel: string; body: string }) =>
    apiClient.post<NotificationTemplate>('/settings/notification-templates', payload),
  listIntegrations: () => apiClient.get<{ data: IntegrationSetting[]; total: number }>('/settings/integrations'),
  saveIntegration: (payload: Partial<IntegrationSetting> & { providerKey: string; providerName: string }) =>
    apiClient.post<IntegrationSetting>('/settings/integrations', payload),
  sendTestSms: (phoneNumber: string) =>
    apiClient.post<{ status: string; providerReference?: string; error?: string }>(
      '/settings/integrations/africastalking/test',
      { phoneNumber },
    ),
}

export const usersApi = {
  list: settingsApi.listUsers,
  create: settingsApi.createUser,
}

export const rolesApi = {
  list: settingsApi.listRoles,
}

export const notificationTemplatesApi = {
  list: settingsApi.listNotificationTemplates,
  create: settingsApi.saveNotificationTemplate,
}
