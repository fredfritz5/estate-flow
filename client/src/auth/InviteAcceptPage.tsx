import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, LockKeyhole } from 'lucide-react'
import { NavLink, useParams } from 'react-router-dom'
import { authApi } from './auth.api'
import type { InviteDetails } from './auth.api'

type InviteAcceptPageProps = {
  error: string
  isLoading: boolean
  onAcceptInvite: (token: string, password: string) => Promise<void>
  onClearError: () => void
}

export function InviteAcceptPage({ error, isLoading, onAcceptInvite, onClearError }: InviteAcceptPageProps) {
  const { token } = useParams<{ token: string }>()
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [loadError, setLoadError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmMismatch, setConfirmMismatch] = useState('')

  useEffect(() => {
    onClearError()
    if (!token) return
    authApi.getInvite(token)
      .then(({ data }) => setInvite(data))
      .catch(() => setLoadError('This invitation link is invalid or has expired. Ask whoever invited you to send a new one.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    if (password !== confirmPassword) {
      setConfirmMismatch('Passwords do not match.')
      return
    }
    setConfirmMismatch('')
    void onAcceptInvite(token, password)
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <Building2 size={20} />
          </div>
          <div>
            <strong>RazzoProperty</strong>
            <span>You&apos;ve been invited to join a workspace.</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        {loadError ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Invitation not found</h2>
                <p>{loadError}</p>
              </div>
            </div>
            <div className="auth-links">
              <NavLink className="text-button" to="/login">
                Back to sign in
              </NavLink>
            </div>
          </>
        ) : !invite ? (
          <p className="api-status">Loading your invitation...</p>
        ) : (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>You&apos;ve been invited to join</h2>
                <p>
                  <strong>{invite.organizationName}</strong> on RazzoProperty, as {invite.role}.
                </p>
              </div>
            </div>

            <form className="login-form" onSubmit={handleSubmit}>
              <label>
                Email
                <input disabled type="email" value={invite.email} />
              </label>
              <label>
                Set your password
                <input
                  autoFocus
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
              <label>
                Confirm password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
              {confirmMismatch ? <p className="form-error">{confirmMismatch}</p> : null}
              {error ? <p className="form-error">{error}</p> : null}
              <button className="primary-button" type="submit" disabled={isLoading}>
                <LockKeyhole size={18} />
                {isLoading ? 'Joining...' : 'Join workspace'}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  )
}
