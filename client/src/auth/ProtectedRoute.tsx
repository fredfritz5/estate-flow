import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { User } from '../types'
import { hasPermission } from './permissions'

export function ProtectedRoute({
  children,
  permission,
  user,
}: {
  children: ReactNode
  permission: string
  user: User
}) {
  if (!hasPermission(user, permission)) {
    return <Navigate to="/" replace />
  }

  return children
}
