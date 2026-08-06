import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router-dom'

type PlatformLoginPageProps = {
  error: string
  isLoading: boolean
  onClearError: () => void
  onPlatformLogin: (email: string, password: string) => Promise<void>
}

export function PlatformLoginPage({ error, isLoading, onClearError, onPlatformLogin }: PlatformLoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    onClearError()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onPlatformLogin(email.trim(), password.trim())
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <ShieldCheck size={20} />
          </div>
          <div>
            <strong>RazzoProperty</strong>
            <span>Razzo platform operations</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">Platform access</p>
          <h1>Razzo staff sign in</h1>
          <p className="hero-copy">
            For Razzo platform operators only. This account can see and manage every organization
            on the platform.
          </p>
        </div>
      </section>

      <section className="login-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Razzo staff sign in</h2>
            <p>For Razzo platform operators only.</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={isLoading}>
            <LockKeyhole size={18} />
            {isLoading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="auth-links">
          <NavLink className="text-button" to="/welcome">
            Back
          </NavLink>
        </div>
      </section>
    </main>
  )
}
