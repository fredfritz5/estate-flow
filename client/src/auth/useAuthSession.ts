import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { authApi } from './auth.api'
import { clearAccessToken, getAccessToken, setAccessToken } from './tokenStorage'
import type { User } from '../types'

const BYPASS_AUTH = import.meta.env.VITE_BYPASS_AUTH === 'true'

const DEV_USER: User = {
  id: 'dev-user',
  name: 'Dev Admin',
  email: 'dev@estateflow.test',
  role: 'Super Admin',
  status: 'Active',
  permissions: [
    'dashboard:read', 'property:read', 'property:create', 'property:update', 'unit:read',
    'vacancy:read',
    'tenant:read', 'owner:read', 'lease:read', 'sales:read', 'rent:read', 'payment:read',
    'accounting:read', 'maintenance:read', 'document:read', 'report:read', 'role:manage',
  ],
}

export function useAuthSession() {
  const [user, setUser] = useState<User | null>(() => (BYPASS_AUTH ? DEV_USER : null))
  const [isLoading, setIsLoading] = useState(() => Boolean(!BYPASS_AUTH && getAccessToken()))
  const [error, setError] = useState('')

  const clearSession = useCallback(() => {
    clearAccessToken()
    setUser(BYPASS_AUTH ? DEV_USER : null)
    setError('')
  }, [])

  useEffect(() => {
    if (BYPASS_AUTH || !getAccessToken()) return

    let active = true

    authApi.currentUser()
      .then(({ data }) => {
        if (active) setUser(data.user)
      })
      .catch(() => {
        if (active) {
          clearAccessToken()
          setUser(null)
          setError('Session expired. Please sign in again.')
          toast.warning('Session expired. Please sign in again.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    window.addEventListener('estateflow:session-expired', clearSession)
    return () => window.removeEventListener('estateflow:session-expired', clearSession)
  }, [clearSession])

  async function login(email: string, password: string) {
    setIsLoading(true)
    setError('')

    try {
      const { data } = await authApi.login(email, password)
      setAccessToken(data.accessToken)
      setUser(data.user)
      toast.success(`Welcome back, ${data.user.name}.`)
    } catch (loginError) {
      const message =
        axios.isAxiosError<{ message?: string }>(loginError)
          ? loginError.response?.data?.message || 'Unable to reach the API server.'
          : loginError instanceof Error
            ? loginError.message
          : 'Unable to sign in. Check that the API server is running.'
      setError(message)
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  async function logout() {
    try {
      if (!BYPASS_AUTH) await authApi.logout()
    } finally {
      clearSession()
      toast.info('Signed out successfully.')
    }
  }

  return { error, isLoading, login, logout, user }
}
