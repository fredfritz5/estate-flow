import { CalendarDays, ClipboardCheck, MessageSquare } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { activities } from '../../config/moduleCatalog'
import type { DashboardSummary } from '../../api'

export function TodayWork({ items }: { items?: DashboardSummary['activities'] }) {
  const workItems = items?.length
    ? items.map((item) => [item.title, item.detail, item.time] as const)
    : activities

  return (
    <div className="panel">
      <div className="panel-heading compact">
        <div>
          <h2>Today's work</h2>
          <p>Operational items queued for follow-up.</p>
        </div>
      </div>
      <div className="activity-list">
        {workItems.map(([title, place, time]) => (
          <article className="activity-item" key={`${title}-${place}`}>
            <div className="activity-icon">
              <CalendarDays size={18} />
            </div>
            <div>
              <strong>{title}</strong>
              <span>{place}</span>
            </div>
            <time>{time}</time>
          </article>
        ))}
      </div>
    </div>
  )
}

export function TeamInbox({ items }: { items?: DashboardSummary['inbox'] }) {
  const inboxItems = items?.length
    ? items
    : [
        { label: '12 unread client messages', path: '/tenants', icon: MessageSquare },
        { label: '5 approvals ready', path: '/accounting', icon: ClipboardCheck },
      ]

  return (
    <div className="panel">
      <div className="panel-heading compact">
        <div>
          <h2>Team inbox</h2>
          <p>Messages and approvals awaiting action.</p>
        </div>
      </div>
      <div className="inbox-grid">
        {inboxItems.map((item, index) => {
          const Icon = 'icon' in item && item.icon ? item.icon : index === 0 ? MessageSquare : ClipboardCheck
          return (
            <NavLink key={`${item.path}-${item.label}`} to={item.path}>
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </div>
    </div>
  )
}
