import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { User } from '../types'
import { hasAnyPermission, hasPermission } from './permissions'

export function ProtectedRoute({
  children,
  permission,
  anyOf,
  user,
}: {
  children: ReactNode
  permission?: string
  anyOf?: string[]
  user: User
}) {
  const isAllowed = anyOf ? hasAnyPermission(user, anyOf) : hasPermission(user, permission || '')
  if (!isAllowed) {
    return <Navigate to="/" replace />
  }

  return children
}
