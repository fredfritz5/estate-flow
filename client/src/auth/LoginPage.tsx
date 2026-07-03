import { useState } from 'react'
import type { FormEvent } from 'react'
import { Home, LockKeyhole } from 'lucide-react'
import { toast } from 'sonner'

const demoAccounts = [
  ['Super Admin', 'admin@estateflow.test'],
  ['Property Manager', 'manager@estateflow.test'],
  ['Accountant', 'accountant@estateflow.test'],
  ['Sales Agent', 'sales@estateflow.test'],
  ['Maintenance', 'maintenance@estateflow.test'],
  ['Owner', 'owner@estateflow.test'],
  ['Tenant', 'tenant@estateflow.test'],
]

type LoginPageProps = {
  error: string
  isLoading: boolean
  onLogin: (email: string, password: string) => Promise<void>
}

export function LoginPage({ error, isLoading, onLogin }: LoginPageProps) {
  const [email, setEmail] = useState('admin@estateflow.test')
  const [password, setPassword] = useState('Password123!')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onLogin(email, password)
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <Home size={20} />
          </div>
          <div>
            <strong>EstateFlow</strong>
            <span>REMS access control</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">Auth + RBAC foundation</p>
          <h1>Sign in to the property operations workspace</h1>
          <p className="hero-copy">
            Demo accounts are seeded by role so each module can be protected by permissions before
            we connect the SQL Server user tables.
          </p>
        </div>
        <div className="auth-permission-card">
          <LockKeyhole size={22} />
          <div>
            <strong>Protected routes are active</strong>
            <span>JWT login, session restore, and role permissions are wired.</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Access EstateFlow</h2>
            <p>Use any demo email below with password `Password123!`.</p>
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

        <div className="demo-account-grid">
          {demoAccounts.map(([label, demoEmail]) => (
            <button
              key={demoEmail}
              type="button"
              onClick={() => {
                setEmail(demoEmail)
                setPassword('Password123!')
                toast.info(`${label} demo account selected.`)
              }}
            >
              <span>{label}</span>
              <strong>{demoEmail}</strong>
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}
