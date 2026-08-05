import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Mail, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import type { AutomationChannels, AutomationTrigger, AutomationTriggerInput } from '../../../api/workflows'
import { insertTokenAtCursor, offsetLabel, PLACEHOLDER_TOKENS } from './tokens'

function smsSegments(body: string) {
  const length = body.length
  if (length <= 160) return { length, segments: length === 0 ? 0 : 1 }
  return { length, segments: Math.ceil(length / 153) }
}

// Editing a reminder's message lives inside the same card as its timing - a landlord setting
// "7 days before due" should see and edit that reminder's SMS/Email right there, not have to
// find a separate section elsewhere on the page for the same reminder point.
function MessageEditor({
  channels,
  onChange,
  onSave,
}: {
  channels: AutomationChannels
  onChange: (channels: AutomationChannels) => void
  onSave: () => void
}) {
  const smsBodyRef = useRef<HTMLTextAreaElement>(null)
  const emailBodyRef = useRef<HTMLTextAreaElement>(null)
  const [focusedField, setFocusedField] = useState<'sms' | 'emailBody' | 'emailSubject'>('sms')
  const segments = smsSegments(channels.SMS.body)

  function insertToken(token: string) {
    if (focusedField === 'sms') {
      const { value } = insertTokenAtCursor(smsBodyRef.current, channels.SMS.body, token)
      onChange({ ...channels, SMS: { ...channels.SMS, body: value } })
    } else if (focusedField === 'emailBody') {
      const { value } = insertTokenAtCursor(emailBodyRef.current, channels.Email.body, token)
      onChange({ ...channels, Email: { ...channels.Email, body: value } })
    } else {
      onChange({ ...channels, Email: { ...channels.Email, subject: `${channels.Email.subject || ''}{{${token}}}` } })
    }
  }

  return (
    <div className="rc-template-editor">
      <div className="rc-channel-editor">
        <label className="checkbox-inline">
          <input
            checked={channels.SMS.active}
            onChange={(event) => onChange({ ...channels, SMS: { ...channels.SMS, active: event.target.checked } })}
            type="checkbox"
          />
          SMS
        </label>
        <textarea
          onChange={(event) => onChange({ ...channels, SMS: { ...channels.SMS, body: event.target.value } })}
          onFocus={() => setFocusedField('sms')}
          placeholder="Message body"
          ref={smsBodyRef}
          rows={3}
          value={channels.SMS.body}
        />
        <small className="field-help">
          {segments.length} character{segments.length === 1 ? '' : 's'} &middot; {segments.segments} SMS segment{segments.segments === 1 ? '' : 's'}
        </small>
      </div>

      <div className="rc-channel-editor">
        <label className="checkbox-inline">
          <input
            checked={channels.Email.active}
            onChange={(event) => onChange({ ...channels, Email: { ...channels.Email, active: event.target.checked } })}
            type="checkbox"
          />
          Email
        </label>
        <input
          onChange={(event) => onChange({ ...channels, Email: { ...channels.Email, subject: event.target.value } })}
          onFocus={() => setFocusedField('emailSubject')}
          placeholder="Subject"
          value={channels.Email.subject || ''}
        />
        <textarea
          onChange={(event) => onChange({ ...channels, Email: { ...channels.Email, body: event.target.value } })}
          onFocus={() => setFocusedField('emailBody')}
          placeholder="Message body"
          ref={emailBodyRef}
          rows={3}
          value={channels.Email.body}
        />
      </div>

      <div className="rc-token-strip">
        {PLACEHOLDER_TOKENS.map(({ token, hint }) => (
          <button className="rc-token-chip" key={token} onClick={() => insertToken(token)} title={hint} type="button">
            {`{{${token}}}`}
          </button>
        ))}
      </div>

      <div className="form-actions">
        <button className="primary-button form-action-button" onClick={onSave} type="button">Save this reminder's message</button>
      </div>
    </div>
  )
}

export function ReminderTimelineSection({
  triggers,
  onAdd,
  onMove,
  onRemove,
  onToggleActive,
  onSaveChannels,
}: {
  triggers: AutomationTrigger[]
  onAdd: (input: AutomationTriggerInput) => void
  onMove: (id: number, direction: 'up' | 'down') => void
  onRemove: (id: number) => void
  onToggleActive: (id: number, isActive: boolean) => void
  onSaveChannels: (id: number, channels: AutomationChannels) => void
}) {
  const [isAdding, setIsAdding] = useState(false)
  const [newLabel, setNewLabel] = useState('')
  const [newOffset, setNewOffset] = useState('0')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [draftChannels, setDraftChannels] = useState<Record<number, AutomationChannels>>({})

  function submitAdd() {
    const offsetDays = Number(newOffset) || 0
    onAdd({
      label: newLabel.trim() || offsetLabel(offsetDays),
      offsetDays,
      audience: { active: true, future: false, vacated: false },
      channels: {
        SMS: { active: true, body: 'Hi {{tenant_name}}, your {{amount}} rent for {{unit_number}} is due {{due_date}}.' },
        Email: { active: false, subject: 'Rent reminder - {{unit_number}}', body: 'Hi {{tenant_name}}, your {{amount}} rent for {{unit_number}} is due {{due_date}}.' },
      },
    })
    setNewLabel('')
    setNewOffset('0')
    setIsAdding(false)
  }

  function channelsFor(trigger: AutomationTrigger) {
    return draftChannels[trigger.id] || trigger.channels
  }

  return (
    <div className="panel rc-section">
      <div className="panel-heading">
        <div>
          <h2>Reminder timeline</h2>
          <p>When each reminder fires, and exactly what it says - click a card to edit its message.</p>
        </div>
      </div>

      <div className="rc-timeline">
        {triggers.map((trigger, index) => {
          const isExpanded = expandedId === trigger.id
          const channels = channelsFor(trigger)
          return (
            <div className={`rc-timeline-node ${trigger.isActive ? '' : 'is-inactive'}`} key={trigger.id}>
              <div className="rc-timeline-marker" />
              <div className="rc-timeline-card-wrap">
                <div className="rc-timeline-card">
                  <button
                    className="rc-timeline-card-main"
                    onClick={() => setExpandedId(isExpanded ? null : trigger.id)}
                    type="button"
                  >
                    <span className="rc-offset-badge">{offsetLabel(trigger.offsetDays)}</span>
                    <strong>{trigger.label}</strong>
                    <div className="rc-channel-pills">
                      <span className={`rc-channel-pill ${channels.SMS.active ? 'is-on' : ''}`}>
                        <MessageSquare size={13} /> SMS
                      </span>
                      <span className={`rc-channel-pill ${channels.Email.active ? 'is-on' : ''}`}>
                        <Mail size={13} /> Email
                      </span>
                    </div>
                    <span className="rc-edit-hint">
                      <Pencil size={12} /> {isExpanded ? 'Hide message' : 'Edit message'} {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </span>
                  </button>
                  <div className="rc-timeline-card-actions">
                    <label className="rc-toggle">
                      <input
                        checked={trigger.isActive}
                        onChange={(event) => onToggleActive(trigger.id, event.target.checked)}
                        type="checkbox"
                      />
                      <span>{trigger.isActive ? 'Active' : 'Paused'}</span>
                    </label>
                    <button aria-label="Move earlier" disabled={index === 0} onClick={() => onMove(trigger.id, 'up')} title="Move up" type="button">
                      <ArrowUp size={15} />
                    </button>
                    <button aria-label="Move later" disabled={index === triggers.length - 1} onClick={() => onMove(trigger.id, 'down')} title="Move down" type="button">
                      <ArrowDown size={15} />
                    </button>
                    <button aria-label="Remove reminder point" className="rc-danger-icon" onClick={() => onRemove(trigger.id)} title="Remove" type="button">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                {isExpanded ? (
                  <MessageEditor
                    channels={channels}
                    onChange={(next) => setDraftChannels((current) => ({ ...current, [trigger.id]: next }))}
                    onSave={() => onSaveChannels(trigger.id, channels)}
                  />
                ) : null}
              </div>
            </div>
          )
        })}

        <div className="rc-timeline-node">
          <div className="rc-timeline-marker rc-timeline-marker-add" />
          {isAdding ? (
            <div className="rc-timeline-card rc-add-card">
              <label className="field-label">
                Days before (negative) or after (positive) due date
                <input onChange={(event) => setNewOffset(event.target.value)} type="number" value={newOffset} />
              </label>
              <label className="field-label">
                Label
                <input onChange={(event) => setNewLabel(event.target.value)} placeholder={offsetLabel(Number(newOffset) || 0)} value={newLabel} />
              </label>
              <div className="rc-add-card-actions">
                <button className="text-button" onClick={() => setIsAdding(false)} type="button">Cancel</button>
                <button className="primary-button" onClick={submitAdd} type="button">Add reminder point</button>
              </div>
            </div>
          ) : (
            <button className="rc-add-point-button" onClick={() => setIsAdding(true)} type="button">
              <Plus size={16} /> Add reminder point
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
