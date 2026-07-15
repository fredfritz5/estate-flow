import { NavLink } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { LayoutGrid } from 'lucide-react'
import type { NavItem, User } from '../../types'
import { useStaggerReveal } from '../../utils/motion'

export function WorkspaceHubPage({ items, user }: { items: NavItem[]; user: User }) {
  const gridRef = useStaggerReveal<HTMLElement>('.hub-tile', { trigger: 'mount', stagger: 0.04, y: 14 })

  return (
    <>
      <PageHeader
        eyebrow={user.organizationName || 'Workspace'}
        icon={LayoutGrid}
        title={`Welcome back, ${user.name}`}
        summary="Choose a sector to continue."
      />

      <section className="hub-grid" ref={gridRef}>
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
