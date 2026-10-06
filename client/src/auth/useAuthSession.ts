import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { authApi } from './auth.api'
import type { SignupPayload, WorkspaceOption } from './auth.api'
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
  // Only set between "login matched more than one organization" and the user actually
  // picking one - never persisted, never trusted for anything beyond completing that one
  // follow-up call.
  const [pendingSelection, setPendingSelection] = useState<{ selectionToken: string; workspaces: WorkspaceOption[] } | null>(null)

  const clearSession = useCallback(() => {
    clearAccessToken()
    setUser(BYPASS_AUTH ? DEV_USER : null)
    setError('')
    setPendingSelection(null)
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

  function completeSession(data: { accessToken: string; user: User }) {
    setAccessToken(data.accessToken)
    setUser(data.user)
    setPendingSelection(null)
    toast.success(`Welcome, ${data.user.name}.`)
  }

  async function runAuthRequest(request: () => Promise<{ data: { accessToken: string; user: User } }>) {
    setIsLoading(true)
    setError('')

    try {
      const { data } = await request()
      completeSession(data)
    } catch (authError) {
      const message = authErrorMessage(authError)
      setError(message)
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  async function login(email: string, password: string) {
    setIsLoading(true)
    setError('')

    try {
      const { data } = await authApi.login(email, password)
      if (data.requiresWorkspaceSelection) {
        setPendingSelection({ selectionToken: data.selectionToken, workspaces: data.workspaces })
        setIsLoading(false)
        return
      }
      completeSession(data)
    } catch (authError) {
      const message = authErrorMessage(authError)
      setError(message)
      toast.error(message)
      setIsLoading(false)
    }
  }

  async function selectWorkspace(organizationId: number) {
    if (!pendingSelection) return
    await runAuthRequest(() => authApi.selectWorkspace(pendingSelection.selectionToken, organizationId))
  }

  function cancelWorkspaceSelection() {
    setPendingSelection(null)
  }

  async function platformLogin(email: string, password: string) {
    await runAuthRequest(() => authApi.platformLogin(email, password))
  }

  async function signup(payload: SignupPayload) {
    await runAuthRequest(() => authApi.signup(payload))
  }

  async function acceptInvite(token: string, password: string) {
    await runAuthRequest(() => authApi.acceptInvite(token, password))
  }

  async function resetPassword(token: string, password: string) {
    await runAuthRequest(() => authApi.resetPassword(token, password))
  }

  // Never throws/surfaces which outcome actually occurred - the backend always returns the
  // same generic message regardless of whether the email exists, and the UI shouldn't
  // second-guess that by reacting differently to a request failure either.
  async function forgotPassword(email: string) {
    setIsLoading(true)
    try {
      await authApi.forgotPassword(email)
    } catch {
      // intentionally silent - see comment above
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

  function clearError() {
    setError('')
  }

  return {
    acceptInvite,
    cancelWorkspaceSelection,
    clearError,
    error,
    forgotPassword,
    isLoading,
    login,
    logout,
    pendingSelection,
    platformLogin,
    resetPassword,
    selectWorkspace,
    signup,
    user,
  }
}
