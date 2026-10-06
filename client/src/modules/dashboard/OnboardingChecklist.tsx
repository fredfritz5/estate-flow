import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { DashboardSummary } from '../../api'

type ChecklistItem = {
  label: string
  done: boolean
  to: string
  cta: string
}

// Shown only while there's genuinely something left to do - a brand-new workspace with
// nothing set up yet. Reuses existing pages entirely (Properties, Units, Settings, Tenants) -
// this is a summary with links, not a new wizard/flow of its own.
export function OnboardingChecklist({ summary, userName }: { summary: DashboardSummary['onboarding']; userName: string }) {
  const [dismissed, setDismissed] = useState(false)

  const items: ChecklistItem[] = [
    { label: 'Add your first property', done: summary.propertyCount > 0, to: '/properties', cta: 'Add property' },
    { label: 'Add units', done: summary.unitCount > 0, to: '/units', cta: 'Add units' },
    { label: 'Invite your team', done: summary.teamSize > 1, to: '/settings', cta: 'Invite team' },
    { label: 'Add tenants', done: summary.tenantCount > 0, to: '/tenants', cta: 'Add tenants' },
  ]

  const allDone = items.every((item) => item.done)
  if (allDone || dismissed) return null

  return (
    <section className="onboarding-checklist page-section">
      <div className="onboarding-checklist-header">
        <div>
          <h2>Welcome to RazzoProperty, {userName}</h2>
          <p>Let&apos;s get your workspace ready.</p>
        </div>
        <button aria-label="Dismiss" className="icon-button" onClick={() => setDismissed(true)} type="button">
          <X size={16} />
        </button>
      </div>
      <ul className="onboarding-checklist-list">
        {items.map((item) => (
          <li className={item.done ? 'is-done' : ''} key={item.label}>
            <span className="onboarding-checklist-mark">{item.done ? <Check size={14} /> : null}</span>
            <span>{item.label}</span>
            {!item.done ? (
              <NavLink className="text-button" to={item.to}>
                {item.cta}
              </NavLink>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
