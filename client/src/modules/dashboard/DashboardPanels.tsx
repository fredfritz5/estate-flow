import { CalendarDays, ClipboardCheck, MessageSquare } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { DashboardSummary } from '../../api'

export function TodayWork({ items }: { items?: DashboardSummary['activities'] }) {
  return (
    <div className="panel">
      <div className="panel-heading compact">
        <div>
          <h2>Today's work</h2>
          <p>Operational items queued for follow-up.</p>
        </div>
      </div>
      {items?.length ? (
        <div className="activity-list">
          {items.map((item) => (
            <article className="activity-item" key={`${item.title}-${item.detail}`}>
              <div className="activity-icon">
                <CalendarDays size={18} />
              </div>
              <div>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
              <time>{item.time}</time>
            </article>
          ))}
        </div>
      ) : (
        <p className="api-status">No activity yet.</p>
      )}
    </div>
  )
}

export function TeamInbox({ items }: { items?: DashboardSummary['inbox'] }) {
  return (
    <div className="panel">
      <div className="panel-heading compact">
        <div>
          <h2>Team inbox</h2>
          <p>Messages and approvals awaiting action.</p>
        </div>
      </div>
      {items?.length ? (
        <div className="inbox-grid">
          {items.map((item, index) => {
            const Icon = index === 0 ? MessageSquare : ClipboardCheck
            return (
              <NavLink key={`${item.path}-${item.label}`} to={item.path}>
                <Icon size={20} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </div>
      ) : (
        <p className="api-status">No messages yet.</p>
      )}
    </div>
  )
}
