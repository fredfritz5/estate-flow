import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, LockKeyhole } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { SignupPayload } from './auth.api'

type SignupPageProps = {
  error: string
  isLoading: boolean
  onClearError: () => void
  onSignup: (payload: SignupPayload) => Promise<void>
}

export function SignupPage({ error, isLoading, onClearError, onSignup }: SignupPageProps) {
  const [organizationName, setOrganizationName] = useState('')
  const [organizationSlug, setOrganizationSlug] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    onClearError()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onSignup({
      organizationName: organizationName.trim(),
      organizationSlug: organizationSlug.trim() || undefined,
      fullName: fullName.trim(),
      email: email.trim(),
      password: password.trim(),
    })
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
            <span>Create your organization</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">Get started</p>
          <h1>Set up your own rental portfolio workspace</h1>
          <p className="hero-copy">
            You&apos;ll become the administrator of your own fully isolated organization — your
            properties, tenants, and finances are never visible to any other company on the platform.
          </p>
        </div>
      </section>

      <section className="login-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Create your organization</h2>
            <p>This creates your workspace and signs you in immediately.</p>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            Organization name
            <input
              type="text"
              value={organizationName}
              onChange={(event) => setOrganizationName(event.target.value)}
              placeholder="Acme Rentals Ltd"
              required
            />
          </label>
          <label>
            Workspace URL (optional)
            <input
              type="text"
              value={organizationSlug}
              onChange={(event) => setOrganizationSlug(event.target.value)}
              placeholder="Leave blank to generate automatically"
            />
          </label>
          <label>
            Your full name
            <input
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              required
            />
          </label>
          <label>
            Email
            <input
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
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={isLoading}>
            <LockKeyhole size={18} />
            {isLoading ? 'Creating your workspace...' : 'Create organization'}
          </button>
        </form>

        <div className="auth-links">
          <NavLink className="text-button" to="/welcome">
            Back
          </NavLink>
          <NavLink className="text-button" to="/login">
            Already have a workspace? Sign in
          </NavLink>
        </div>
      </section>
    </main>
  )
}
