import { Home, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { NavItem } from '../types'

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
            <strong>EstateFlow</strong>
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
        {items.map(({ label, path, icon: Icon }) => (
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
      </nav>
    </aside>
    </>
  )
}
