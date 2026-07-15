import { apiClient } from '../../api/http'
import { createResourceClient } from '../../api/resourceClient'
import type { NotificationDto } from '../../types/api'

export const notificationsApi = createResourceClient<NotificationDto>('/notifications')
export const retryNotification = (notificationId: number) =>
  apiClient.post(`/notifications/${notificationId}/retry`)
