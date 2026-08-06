import { Home, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { NavItem } from '../types'

const GROUP_ORDER: NonNullable<NavItem['group']>[] = [
  'Portfolio',
  'People',
  'Finance',
  'Operations',
  'Insights',
  'Administration',
]

function groupNavItems(items: NavItem[]) {
  return GROUP_ORDER.map((group) => ({ group, items: items.filter((item) => item.group === group) })).filter(
    (bucket) => bucket.items.length,
  )
}

export function Sidebar({
  isCollapsed,
  isOpen,
  items,
  onClose,
}: {
  isCollapsed: boolean
  isOpen: boolean
  items: NavItem[]
  onClose: () => void
}) {
  const groups = groupNavItems(items)

  return (
    <>
    <button
      aria-label="Close navigation"
      className={`sidebar-backdrop ${isOpen ? 'is-open' : ''}`}
      onClick={onClose}
      type="button"
    />
    <aside className={`sidebar ${isOpen ? 'is-open' : ''} ${isCollapsed ? 'is-collapsed' : ''}`} aria-label="Primary navigation">
      <div className="brand">
        <NavLink className="brand-link" to="/" onClick={onClose} title="Go to workspace">
          <div className="brand-mark">
            <Home size={20} />
          </div>
          <div className="brand-copy">
            <strong>RazzoProperty</strong>
            <span>Property ops</span>
          </div>
        </NavLink>
        {isOpen ? (
          <button aria-label="Close menu" className="icon-button sidebar-close" onClick={onClose} title="Close menu" type="button">
            <X size={19} />
          </button>
        ) : null}
      </div>

      <nav className="nav-list">
        {groups.map(({ group, items: groupItems }) => (
          <div className="nav-group" key={group}>
            <p className="nav-group-label">{group}</p>
            {groupItems.map(({ label, path, icon: Icon }) => (
              <NavLink
                className={({ isActive }) => (isActive ? 'active' : undefined)}
                to={path}
                key={label}
                onClick={onClose}
                title={isCollapsed ? label : undefined}
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
    </>
  )
}
