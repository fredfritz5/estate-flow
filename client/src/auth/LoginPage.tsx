import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Building2,
  CircleDollarSign,
  Home,
  KeyRound,
  Landmark,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { authApi } from './auth.api'
import type { OrganizationOption } from './auth.api'

const roleIcons: Record<string, LucideIcon> = {
  'Super Administrator': ShieldCheck,
  'Property Manager': Building2,
  Accountant: Landmark,
  'Sales Agent': CircleDollarSign,
  'Maintenance Officer': Wrench,
  'Property Owner': KeyRound,
  Tenant: UserRound,
}

type LoginStep = 'organization' | 'role' | 'credentials'

type LoginPageProps = {
  error: string
  isLoading: boolean
  onClearError: () => void
  onLogin: (organizationSlug: string, email: string, password: string) => Promise<void>
}

export function LoginPage({ error, isLoading, onClearError, onLogin }: LoginPageProps) {
  const [step, setStep] = useState<LoginStep>('organization')
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([])
  const [isLoadingOrganizations, setIsLoadingOrganizations] = useState(true)
  const [organizationSlug, setOrganizationSlug] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [availableRoles, setAvailableRoles] = useState<string[]>([])
  const [isLoadingRoles, setIsLoadingRoles] = useState(false)
  const [role, setRole] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    onClearError()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    authApi.organizations()
      .then(({ data }) => setOrganizations(data.data))
      .catch(() => undefined)
      .finally(() => setIsLoadingOrganizations(false))
  }, [])

  function loadRoles(slug: string) {
    setIsLoadingRoles(true)
    authApi.organizationRoles(slug)
      .then(({ data }) => setAvailableRoles(data.data))
      .catch(() => setAvailableRoles([]))
      .finally(() => setIsLoadingRoles(false))
  }

  function handlePickOrganization(organization: OrganizationOption) {
    setOrganizationSlug(organization.slug)
    setOrganizationName(organization.name)
    setStep('role')
    loadRoles(organization.slug)
  }

  function handleContinueOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!organizationSlug.trim()) return
    setOrganizationName('')
    setStep('role')
    loadRoles(organizationSlug.trim())
  }

  function handleSelectRole(label: string) {
    setRole(label)
    setStep('credentials')
  }

  function handleSubmitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void onLogin(organizationSlug.trim(), email.trim(), password.trim())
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
            <span>Multi-tenant property operations</span>
          </div>
        </div>
        <div>
          <p className="eyebrow">Auth + RBAC foundation</p>
          <h1>Sign in to your property operations workspace</h1>
          <p className="hero-copy">
            Each organization&apos;s data is fully isolated. Enter your workspace, tell us who
            you&apos;re signing in as, then enter your email and password.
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
        {step === 'organization' ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Access your workspace</h2>
                <p>Choose your organization so you know exactly which workspace you&apos;re entering.</p>
              </div>
            </div>

            {isLoadingOrganizations ? <p className="api-status">Loading organizations...</p> : null}
            {!isLoadingOrganizations && !organizations.length ? (
              <p className="api-status">No organizations found. Enter your workspace slug below.</p>
            ) : null}

            {!isLoadingOrganizations && organizations.length ? (
              <div className="entry-choice-grid">
                {organizations.map((organization) => (
                  <button
                    className="entry-choice-card"
                    key={organization.slug}
                    onClick={() => handlePickOrganization(organization)}
                    type="button"
                  >
                    <span className="entry-choice-icon">
                      <Building2 size={20} />
                    </span>
                    <span>
                      <strong>{organization.name}</strong>
                      <small>{organization.slug}</small>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            <form className="login-form" onSubmit={handleContinueOrganization}>
              <label>
                Or enter your workspace slug directly
                <input
                  type="text"
                  value={organizationSlug}
                  onChange={(event) => {
                    setOrganizationSlug(event.target.value)
                    setOrganizationName('')
                  }}
                  placeholder="your-company-slug"
                  autoComplete="organization"
                />
              </label>
              <button className="primary-button" type="submit" disabled={!organizationSlug.trim()}>
                Continue
              </button>
            </form>

            <div className="auth-links">
              <NavLink className="text-button" to="/welcome">
                Back
              </NavLink>
              <NavLink className="text-button" to="/signup">
                Create an organization
              </NavLink>
            </div>
          </>
        ) : null}

        {step === 'role' ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Who are you logging in as?</h2>
                <p>Signing in to <strong>{organizationName || organizationSlug}</strong>.</p>
              </div>
            </div>

            {isLoadingRoles ? <p className="api-status">Loading roles...</p> : null}
            {!isLoadingRoles && !availableRoles.length ? (
              <p className="api-status">No accounts have been set up for this organization yet.</p>
            ) : null}

            {!isLoadingRoles && availableRoles.length ? (
              <div className="entry-choice-grid">
                {availableRoles.map((label) => {
                  const Icon = roleIcons[label] || UserRound
                  return (
                    <button
                      className="entry-choice-card"
                      key={label}
                      onClick={() => handleSelectRole(label)}
                      type="button"
                    >
                      <span className="entry-choice-icon">
                        <Icon size={20} />
                      </span>
                      <span>
                        <strong>{label}</strong>
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            <div className="auth-links">
              <button className="text-button" onClick={() => setStep('organization')} type="button">
                Back
              </button>
            </div>
          </>
        ) : null}

        {step === 'credentials' ? (
          <>
            <div className="panel-heading compact">
              <div>
                <h2>Sign in as {role}</h2>
                <p><strong>{organizationName || organizationSlug}</strong> workspace.</p>
              </div>
            </div>

            <form className="login-form" onSubmit={handleSubmitCredentials}>
              <label>
                Email
                <input
                  autoFocus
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
              <button className="text-button" onClick={() => setStep('role')} type="button">
                Back
              </button>
            </div>
          </>
        ) : null}
      </section>
    </main>
  )
}
