import { useState } from 'react'
import { Bell, ChevronDown, Filter, LogOut, Menu, Search, UserRound } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { modulePages, navItems } from '../config/moduleCatalog'
import type { User } from '../types'
import { getInitials } from '../utils/formatting'

export function Topbar({
  isNavigationExpanded,
  onLogout,
  onMenuToggle,
  user,
}: {
  isNavigationExpanded: boolean
  onLogout: () => void
  onMenuToggle: () => void
  user: User
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [openMenu, setOpenMenu] = useState<'notifications' | 'profile' | null>(null)
  const currentPage = navItems.find((item) => item.path === location.pathname)?.label || 'Dashboard'
  const normalizedQuery = query.trim().toLowerCase()
  const searchResults = normalizedQuery
    ? [
        ...navItems
          .filter((item) => item.label.toLowerCase().includes(normalizedQuery))
          .map((item) => ({ icon: item.icon, label: item.label, path: item.path, helper: 'Module' })),
        ...modulePages.flatMap((page) =>
          page.rows
            .filter((row) => [row.primary, row.secondary, row.status, row.meta].some((value) => value.toLowerCase().includes(normalizedQuery)))
            .map((row) => ({ icon: page.icon, label: row.primary, path: page.path, helper: page.eyebrow })),
        ),
      ].slice(0, 8)
    : []
  const hasTableFilters = !['/', '/properties'].includes(location.pathname)

  function goTo(path: string) {
    navigate(path)
    setQuery('')
    setOpenMenu(null)
  }

  return (
    <header className="topbar">
      <button
        aria-expanded={isNavigationExpanded}
        aria-label={isNavigationExpanded ? 'Collapse navigation' : 'Expand navigation'}
        className="icon-button mobile-menu"
        onClick={onMenuToggle}
        title={isNavigationExpanded ? 'Collapse navigation' : 'Expand navigation'}
        type="button"
      >
        <Menu size={20} />
      </button>
      <div className="global-search">
        <label className="search-box" aria-label="Search application modules">
          <Search size={18} />
          <input
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && searchResults[0]) goTo(searchResults[0].path)
              if (event.key === 'Enter' && normalizedQuery && !searchResults[0]) toast.info('No matching records found.')
              if (event.key === 'Escape') setQuery('')
            }}
            placeholder={`Search ${currentPage.toLowerCase()}`}
            value={query}
          />
        </label>
        {searchResults.length ? (
          <div className="topbar-popover search-results">
            {searchResults.map(({ helper, icon: Icon, label, path }, index) => (
              <button key={`${path}-${label}-${index}`} onClick={() => goTo(path)} type="button">
                <Icon size={17} />
                <span><strong>{label}</strong><small>{helper}</small></span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="topbar-actions">
        <button
          className="icon-button"
          disabled={!hasTableFilters}
          onClick={() => {
            const input = document.querySelector<HTMLInputElement>('.table-search input')
            if (input) {
              input.focus()
              toast.info('Table search is focused.')
            } else {
              toast.warning('This page has no table filters.')
            }
          }}
          title="Focus table filters"
          type="button"
          aria-label="Focus table filters"
        >
          <Filter size={19} />
        </button>
        <div className="topbar-menu">
          <button
            className="icon-button notification-button"
            onClick={() => setOpenMenu((current) => current === 'notifications' ? null : 'notifications')}
            type="button"
            aria-label="Notifications"
          >
            <Bell size={19} />
            <span>3</span>
          </button>
          {openMenu === 'notifications' ? (
            <div className="topbar-popover notification-popover">
              <strong>Notifications</strong>
              <button onClick={() => { toast.info('Opening lease renewals.'); goTo('/leases') }} type="button">3 leases expire within 45 days</button>
              <button onClick={() => { toast.info('Opening payment reconciliation.'); goTo('/payments') }} type="button">14 payments need reconciliation</button>
              <button onClick={() => { toast.warning('Opening maintenance SLA risks.'); goTo('/maintenance') }} type="button">4 work orders risk missing SLA</button>
            </div>
          ) : null}
        </div>
        <div className="topbar-menu">
          <button
            className="profile-button"
            onClick={() => setOpenMenu((current) => current === 'profile' ? null : 'profile')}
            type="button"
          >
            <span>{getInitials(user.name)}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
            <ChevronDown size={16} />
          </button>
          {openMenu === 'profile' ? (
            <div className="topbar-popover profile-popover">
              <UserRound size={20} />
              <div><strong>{user.name}</strong><span>{user.email}</span></div>
              <button onClick={onLogout} type="button"><LogOut size={16} /> Sign out</button>
            </div>
          ) : null}
        </div>
        <button className="icon-button desktop-logout" type="button" aria-label="Sign out" onClick={onLogout} title="Sign out">
          <LogOut size={19} />
        </button>
      </div>
    </header>
  )
}
