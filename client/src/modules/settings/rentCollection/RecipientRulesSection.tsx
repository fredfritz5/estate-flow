export type RecipientRules = {
  enabled: boolean
  audienceEnabled: { active: boolean; future: boolean; vacated: boolean }
  channelsEnabled: { SMS: boolean; Email: boolean }
}

export function RecipientRulesSection({
  value,
  onChange,
  onSave,
  smsConnected,
  emailConnected,
  onConfigureSms,
  onConfigureEmail,
}: {
  value: RecipientRules
  onChange: (next: RecipientRules) => void
  onSave: () => void
  smsConnected: boolean
  emailConnected: boolean
  onConfigureSms: () => void
  onConfigureEmail: () => void
}) {
  return (
    <div className="panel rc-section">
      <div className="panel-heading">
        <div>
          <h2>Recipient rules</h2>
          <p>Who receives reminders, and which channels are allowed to send at all.</p>
        </div>
      </div>

      <label className="checkbox-inline rc-master-toggle">
        <input
          checked={value.enabled}
          onChange={(event) => onChange({ ...value, enabled: event.target.checked })}
          type="checkbox"
        />
        Automation is {value.enabled ? 'on' : 'off'} for this organization
      </label>

      <div className="rc-recipient-grid">
        <div>
          <h3>Send to</h3>
          <label className="checkbox-inline">
            <input
              checked={value.audienceEnabled.active}
              onChange={(event) => onChange({ ...value, audienceEnabled: { ...value.audienceEnabled, active: event.target.checked } })}
              type="checkbox"
            />
            Active tenants
          </label>
          <label className="checkbox-inline">
            <input
              checked={value.audienceEnabled.future}
              onChange={(event) => onChange({ ...value, audienceEnabled: { ...value.audienceEnabled, future: event.target.checked } })}
              type="checkbox"
            />
            Future tenants (lease signed, not yet moved in)
          </label>
          <label className="checkbox-inline">
            <input
              checked={value.audienceEnabled.vacated}
              onChange={(event) => onChange({ ...value, audienceEnabled: { ...value.audienceEnabled, vacated: event.target.checked } })}
              type="checkbox"
            />
            Vacated tenants
          </label>
          <p className="field-help">
            Rent reminders only ever apply to active tenants today - future/vacated only start mattering once
            other automations (like lease renewal reminders) are added, but your choice here is saved and ready for that.
          </p>
        </div>

        <div>
          <h3>Channels</h3>
          <label className="checkbox-inline">
            <input
              checked={value.channelsEnabled.SMS}
              onChange={(event) => onChange({ ...value, channelsEnabled: { ...value.channelsEnabled, SMS: event.target.checked } })}
              type="checkbox"
            />
            SMS (AdvantaSMS)
            <span className={`status-pill status-${smsConnected ? 'connected' : 'pending'}`}>{smsConnected ? 'Connected' : 'Not connected'}</span>
            <button className="text-button rc-channel-config-button" onClick={onConfigureSms} type="button">
              {smsConnected ? 'Edit credentials' : 'Connect'}
            </button>
          </label>
          <label className="checkbox-inline">
            <input
              checked={value.channelsEnabled.Email}
              onChange={(event) => onChange({ ...value, channelsEnabled: { ...value.channelsEnabled, Email: event.target.checked } })}
              type="checkbox"
            />
            Email
            <span className={`status-pill status-${emailConnected ? 'connected' : 'pending'}`}>{emailConnected ? 'Connected' : 'Not connected'}</span>
            <button className="text-button rc-channel-config-button" onClick={onConfigureEmail} type="button">
              {emailConnected ? 'Edit credentials' : 'Connect'}
            </button>
          </label>
          <p className="field-help">
            Turning a channel off here overrides every reminder point at once, even ones with that channel active individually.
          </p>
        </div>
      </div>

      <div className="form-actions">
        <button className="primary-button form-action-button" onClick={onSave} type="button">Save recipient rules</button>
      </div>
    </div>
  )
}
