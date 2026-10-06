import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, LockKeyhole, UserRound } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { SignupPayload } from './auth.api'

type SignupPageProps = {
  error: string
  isLoading: boolean
  onClearError: () => void
  onSignup: (payload: SignupPayload) => Promise<void>
}

type SignupStep = 'account' | 'business'

export function SignupPage({ error, isLoading, onClearError, onSignup }: SignupPageProps) {
  const [step, setStep] = useState<SignupStep>('account')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [confirmMismatch, setConfirmMismatch] = useState('')
  const [organizationName, setOrganizationName] = useState('')

  useEffect(() => {
    onClearError()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleContinueAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmPassword) {
      setConfirmMismatch('Passwords do not match.')
      return
    }
    setConfirmMismatch('')
    setStep('business')
  }

  function handleCreateWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onSignup({
      organizationName: organizationName.trim(),
      fullName: fullName.trim(),
      email: email.trim(),
      password,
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
            <span>Start managing your properties in one place.</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">Get started</p>
          <h1>Set up your own rental portfolio workspace</h1>
          <p className="hero-copy">
            You&apos;ll become the administrator of your own fully isolated workspace — your
            properties, tenants, and finances are never visible to any other company on the platform.
          </p>
        </div>
      </section>

      <section className="login-panel">
        {step === 'account' ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Create your account</h2>
                <p>Step 1 of 2</p>
              </div>
            </div>

            <form className="login-form" onSubmit={handleContinueAccount}>
              <label>
                Full name
                <input
                  autoFocus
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
              <button className="primary-button" type="submit">
                <UserRound size={18} />
                Continue
              </button>
            </form>

            <div className="auth-links">
              <NavLink className="text-button" to="/login">
                Already have an account? Sign in
              </NavLink>
            </div>
          </>
        ) : (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Set up your workspace</h2>
                <p>Step 2 of 2</p>
              </div>
            </div>

            <form className="login-form" onSubmit={handleCreateWorkspace}>
              <label>
                Business / property management name
                <input
                  autoFocus
                  type="text"
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  placeholder="Acme Rentals Ltd"
                  required
                />
              </label>
              {error ? <p className="form-error">{error}</p> : null}
              <button className="primary-button" type="submit" disabled={isLoading}>
                <LockKeyhole size={18} />
                {isLoading ? 'Creating your workspace...' : 'Create workspace'}
              </button>
            </form>

            <div className="auth-links">
              <button className="text-button" onClick={() => setStep('account')} type="button">
                Back
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  )
}
