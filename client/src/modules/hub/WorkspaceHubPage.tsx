import { NavLink } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { LayoutGrid } from 'lucide-react'
import type { NavItem, User } from '../../types'

export function WorkspaceHubPage({ items, user }: { items: NavItem[]; user: User }) {
  return (
    <>
      <PageHeader
        eyebrow={user.organizationName || 'Workspace'}
        icon={LayoutGrid}
        title={`Welcome back, ${user.name}`}
        summary="Choose a sector to continue."
      />

      <section className="hub-grid page-section">
        {items.map(({ label, path, icon: Icon, description }) => (
          <NavLink className="hub-tile" to={path} key={path}>
            <span className="hub-tile-icon">
              <Icon size={22} />
            </span>
            <span>
              <strong>{label}</strong>
              {description ? <small>{description}</small> : null}
            </span>
          </NavLink>
        ))}
      </section>
    </>
  )
}
