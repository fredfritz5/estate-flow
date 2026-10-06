import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Home, LockKeyhole, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { WorkspaceOption } from './auth.api'

type LoginPageProps = {
  error: string
  isLoading: boolean
  onCancelWorkspaceSelection: () => void
  onClearError: () => void
  onLogin: (email: string, password: string) => Promise<void>
  onSelectWorkspace: (organizationId: number) => Promise<void>
  pendingSelection: { selectionToken: string; workspaces: WorkspaceOption[] } | null
}

export function LoginPage({
  error,
  isLoading,
  onCancelWorkspaceSelection,
  onClearError,
  onLogin,
  onSelectWorkspace,
  pendingSelection,
}: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    onClearError()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onLogin(email.trim(), password)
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
            <span>Manage your properties, tenants and operations in one place.</span>
          </div>
        </div>
        <div className="auth-permission-card">
          <ShieldCheck size={22} />
          <div>
            <strong>Your data stays private</strong>
            <span>Every organization on RazzoProperty is fully isolated from every other.</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        {pendingSelection ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Choose a workspace</h2>
                <p>This email is used on more than one RazzoProperty workspace.</p>
              </div>
            </div>

            <div className="entry-choice-grid">
              {pendingSelection.workspaces.map((workspace) => (
                <button
                  className="entry-choice-card"
                  disabled={isLoading}
                  key={workspace.organizationId}
                  onClick={() => void onSelectWorkspace(workspace.organizationId)}
                  type="button"
                >
                  <span className="entry-choice-icon">
                    <Building2 size={20} />
                  </span>
                  <span>
                    <strong>{workspace.organizationName}</strong>
                    <small>{workspace.role}</small>
                  </span>
                </button>
              ))}
            </div>

            {error ? <p className="form-error">{error}</p> : null}

            <div className="auth-links">
              <button className="text-button" onClick={onCancelWorkspaceSelection} type="button">
                Back
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Welcome back</h2>
                <p>Sign in with your email and password.</p>
              </div>
            </div>

            <form className="login-form" onSubmit={handleSubmit}>
              <label>
                Email address
                <input
                  autoFocus
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
              {error ? <p className="form-error">{error}</p> : null}
              <button className="primary-button" type="submit" disabled={isLoading}>
                <LockKeyhole size={18} />
                {isLoading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="auth-links">
              <NavLink className="text-button" to="/forgot-password">
                Forgot password?
              </NavLink>
              <NavLink className="text-button" to="/signup">
                Don&apos;t have an account? Create account
              </NavLink>
            </div>
          </>
        )}
      </section>
    </main>
  )
}
