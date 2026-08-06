import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { authApi } from './auth.api'
import type { SignupPayload } from './auth.api'
import { clearAccessToken, getAccessToken, setAccessToken } from './tokenStorage'
import type { User } from '../types'

const BYPASS_AUTH = import.meta.env.VITE_BYPASS_AUTH === 'true'

const DEV_USER: User = {
  id: 'dev-user',
  name: 'Dev Admin',
  email: 'dev@razzoproperty.test',
  role: 'Super Admin',
  status: 'Active',
  organizationId: 1,
  organizationName: 'Razzo Africa Limited',
  isPlatformAdmin: false,
  permissions: [
    'dashboard:read', 'property:read', 'property:create', 'property:update', 'unit:read',
    'vacancy:read',
    'tenant:read', 'owner:read', 'owner:manage', 'lease:read', 'sales:read', 'rent:read', 'payment:read',
    'accounting:read', 'maintenance:read', 'document:read', 'report:read', 'role:manage',
  ],
}

function authErrorMessage(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || 'Unable to reach the API server.'
    : error instanceof Error
      ? error.message
      : 'Unable to sign in. Check that the API server is running.'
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
    window.addEventListener('razzoproperty:session-expired', clearSession)
    return () => window.removeEventListener('razzoproperty:session-expired', clearSession)
  }, [clearSession])

  async function runAuthRequest(request: () => Promise<{ data: { accessToken: string; user: User } }>) {
    setIsLoading(true)
    setError('')

    try {
      const { data } = await request()
      setAccessToken(data.accessToken)
      setUser(data.user)
      toast.success(`Welcome, ${data.user.name}.`)
    } catch (authError) {
      const message = authErrorMessage(authError)
      setError(message)
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  async function login(organizationSlug: string, email: string, password: string) {
    await runAuthRequest(() => authApi.login(organizationSlug, email, password))
  }

  async function platformLogin(email: string, password: string) {
    await runAuthRequest(() => authApi.platformLogin(email, password))
  }

  async function signup(payload: SignupPayload) {
    await runAuthRequest(() => authApi.signup(payload))
  }

  async function logout() {
    try {
      if (!BYPASS_AUTH) await authApi.logout()
    } finally {
      clearSession()
      toast.info('Signed out successfully.')
    }
  }

  function clearError() {
    setError('')
  }

  return { clearError, error, isLoading, login, logout, platformLogin, signup, user }
}
