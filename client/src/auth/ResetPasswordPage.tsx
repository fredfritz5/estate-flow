import { useState } from 'react'
import type { FormEvent } from 'react'
import { Home, LockKeyhole } from 'lucide-react'
import { NavLink, useParams } from 'react-router-dom'

type ResetPasswordPageProps = {
  error: string
  isLoading: boolean
  onClearError: () => void
  onResetPassword: (token: string, password: string) => Promise<void>
}

export function ResetPasswordPage({ error, isLoading, onClearError, onResetPassword }: ResetPasswordPageProps) {
  const { token } = useParams<{ token: string }>()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmMismatch, setConfirmMismatch] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onClearError()
    if (!token) return
    if (password !== confirmPassword) {
      setConfirmMismatch('Passwords do not match.')
      return
    }
    setConfirmMismatch('')
    void onResetPassword(token, password)
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <Home size={20} />
          </div>
          <div>
            <strong>RazzoProperty</strong>
            <span>Choose a new password</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Set a new password</h2>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            New password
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
            Confirm new password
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
            {isLoading ? 'Saving...' : 'Reset password'}
          </button>
        </form>

        <div className="auth-links">
          <NavLink className="text-button" to="/login">
            Back to sign in
          </NavLink>
        </div>
      </section>
    </main>
  )
}
