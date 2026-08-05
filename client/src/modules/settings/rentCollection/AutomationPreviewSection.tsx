import { ArrowDown, CalendarClock, Mail, MessageSquare } from 'lucide-react'
import type { AutomationTrigger } from '../../../api/workflows'
import { offsetLabel } from './tokens'

// Pure client-side derivation from whatever the trigger list currently is - no save required,
// so this updates the instant a reminder point is added/edited/reordered/toggled, exactly as
// requested ("this preview should update live whenever settings change").
export function AutomationPreviewSection({ triggers }: { triggers: AutomationTrigger[] }) {
  const active = [...triggers].filter((trigger) => trigger.isActive).sort((a, b) => a.offsetDays - b.offsetDays)
  const lastOverdueIndex = active.reduce((lastIndex, trigger, index) => (trigger.offsetDays > 0 ? index : lastIndex), -1)

  return (
    <div className="panel rc-section">
      <div className="panel-heading">
        <div>
          <h2>Automation preview</h2>
          <p>Exactly when a sample tenant would be reminded, based on the timeline above.</p>
        </div>
      </div>

      {!active.length ? (
        <p className="api-status">No active reminder points yet - add one above to see the preview.</p>
      ) : (
        <div className="rc-preview-flow">
          <div className="rc-preview-node rc-preview-anchor">
            <CalendarClock size={16} /> Lease start
          </div>
          <ArrowDown className="rc-preview-arrow" size={16} />
          {active.map((trigger, index) => (
            <div key={trigger.id}>
              <div className={`rc-preview-node ${trigger.offsetDays === 0 ? 'is-due' : ''} ${index === lastOverdueIndex ? 'is-final' : ''}`}>
                <span>{index === lastOverdueIndex ? 'Final reminder' : trigger.offsetDays === 0 ? 'Due date' : 'Reminder'}</span>
                <strong>{trigger.label || offsetLabel(trigger.offsetDays)}</strong>
                <div className="rc-channel-pills">
                  {trigger.channels.SMS.active ? <span className="rc-channel-pill is-on"><MessageSquare size={12} /> SMS</span> : null}
                  {trigger.channels.Email.active ? <span className="rc-channel-pill is-on"><Mail size={12} /> Email</span> : null}
                </div>
              </div>
              {index < active.length - 1 ? <ArrowDown className="rc-preview-arrow" size={16} /> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
