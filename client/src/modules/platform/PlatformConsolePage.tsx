import { useEffect, useState } from 'react'
import { LogOut, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { platformApi } from '../../api'
import type { PlatformOrganization } from '../../api'
import type { User } from '../../types'

function displayDate(value: string) {
  if (!value) return '-'
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

export function PlatformConsolePage({ onLogout, user }: { onLogout: () => void; user: User }) {
  const [organizations, setOrganizations] = useState<PlatformOrganization[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    platformApi.organizations()
      .then(({ data }) => {
        if (active) setOrganizations(data.data)
      })
      .catch(() => toast.error('Organizations could not be loaded.'))
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="platform-shell">
      <header className="platform-topbar">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <ShieldCheck size={20} />
          </div>
          <div>
            <strong>RazzoProperty</strong>
            <span>Razzo platform operations</span>
          </div>
        </div>
        <button className="icon-button" onClick={onLogout} title="Sign out" type="button" aria-label="Sign out">
          <LogOut size={19} />
        </button>
      </header>

      <main className="platform-workspace">
        <section className="page-header">
          <div className="page-header-content">
            <div className="page-header-icon">
              <ShieldCheck size={24} />
            </div>
            <div>
              <p className="eyebrow">Signed in as {user.name}</p>
              <h1>Organizations on the platform</h1>
              <p>Every customer workspace, at a glance.</p>
            </div>
          </div>
        </section>

        <section className="panel module-table-panel page-section">
          <div className="panel-heading">
            <div>
              <h2>All organizations</h2>
              <p>{organizations.length} organization{organizations.length === 1 ? '' : 's'} registered.</p>
            </div>
          </div>

          {isLoading ? <p className="api-status">Loading organizations...</p> : null}
          {!isLoading && !organizations.length ? <p className="api-status">No organizations yet.</p> : null}

          {!isLoading && organizations.length ? (
            <div className="platform-org-table">
              <table>
                <thead>
                  <tr>
                    <th>Organization</th>
                    <th>Workspace slug</th>
                    <th>Status</th>
                    <th>Users</th>
                    <th>Properties</th>
                    <th>Units</th>
                    <th>Tenants</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {organizations.map((organization) => (
                    <tr key={organization.id}>
                      <td><strong>{organization.name}</strong></td>
                      <td>{organization.slug}</td>
                      <td><span className={`status-pill status-${organization.status.toLowerCase()}`}>{organization.status}</span></td>
                      <td>{organization.userCount}</td>
                      <td>{organization.propertyCount}</td>
                      <td>{organization.unitCount}</td>
                      <td>{organization.tenantCount}</td>
                      <td>{displayDate(organization.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  )
}
