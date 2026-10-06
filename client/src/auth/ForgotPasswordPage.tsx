import { useState } from 'react'
import type { FormEvent } from 'react'
import { Home, Mail } from 'lucide-react'
import { NavLink } from 'react-router-dom'

type ForgotPasswordPageProps = {
  isLoading: boolean
  onForgotPassword: (email: string) => Promise<void>
}

export function ForgotPasswordPage({ isLoading, onForgotPassword }: ForgotPasswordPageProps) {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onForgotPassword(email.trim()).then(() => setSubmitted(true))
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
            <span>Reset your password</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        {submitted ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Check your email</h2>
                <p>If an account exists for that email, we&apos;ve sent password reset instructions.</p>
              </div>
            </div>
            <div className="auth-links">
              <NavLink className="text-button" to="/login">
                Back to sign in
              </NavLink>
            </div>
          </>
        ) : (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Forgot password?</h2>
                <p>Enter your email and we&apos;ll send you a link to reset it.</p>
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
              <button className="primary-button" type="submit" disabled={isLoading}>
                <Mail size={18} />
                {isLoading ? 'Sending...' : 'Continue'}
              </button>
            </form>

            <div className="auth-links">
              <NavLink className="text-button" to="/login">
                Back to sign in
              </NavLink>
            </div>
          </>
        )}
      </section>
    </main>
  )
}
