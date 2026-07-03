import type { User } from '../types'

export function hasPermission(user: User | null, permission: string) {
  return Boolean(user?.permissions.includes(permission))
}

export function filterByPermission<T extends { permission: string }>(user: User | null, items: T[]) {
  return items.filter((item) => hasPermission(user, item.permission))
}
