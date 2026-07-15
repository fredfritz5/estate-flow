import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function PageHeader({
  eyebrow,
  icon: Icon,
  summary,
  title,
  action,
}: {
  eyebrow: string
  icon: LucideIcon
  summary: string
  title: string
  action?: ReactNode
}) {
  return (
    <section className="page-header">
      <div className="page-header-content">
        <div className="page-header-icon">
          <Icon size={24} />
        </div>
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{summary}</p>
        </div>
      </div>
      {action}
    </section>
  )
}
