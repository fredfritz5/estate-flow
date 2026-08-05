import { useEffect, useState } from 'react'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/PageHeader'
import { apiErrorMessage, workflowsApi } from '../../../api'
import type { AutomationChannels, AutomationTrigger, AutomationTriggerInput } from '../../../api/workflows'
import { settingsApi } from '../settings.api'
import { BillingRulesSection } from './BillingRulesSection'
import type { BillingRules } from './BillingRulesSection'
import { ReminderTimelineSection } from './ReminderTimelineSection'
import { RecipientRulesSection } from './RecipientRulesSection'
import type { RecipientRules } from './RecipientRulesSection'
import { AutomationPreviewSection } from './AutomationPreviewSection'

const defaultBillingRules: BillingRules = {
  billingFrequency: 'Monthly',
  generateDaysBeforeDue: 0,
  gracePeriodDays: 0,
  lateFeeType: 'Flat',
  lateFeeAmount: 0,
  acceptedPaymentMethods: [],
  paymentInstructions: { paybill: '', accountNumber: '', bankName: '', bankAccountNumber: '', notes: '' },
}

const defaultRecipientRules: RecipientRules = {
  enabled: false,
  audienceEnabled: { active: true, future: false, vacated: false },
  channelsEnabled: { SMS: true, Email: true },
}

function triggerToInput(trigger: AutomationTrigger): AutomationTriggerInput {
  return { label: trigger.label, offsetDays: trigger.offsetDays, audience: trigger.audience, channels: trigger.channels, isActive: trigger.isActive }
}

export function RentCollectionPage() {
  const [triggers, setTriggers] = useState<AutomationTrigger[]>([])
  const [billingRules, setBillingRules] = useState<BillingRules>(defaultBillingRules)
  const [recipientRules, setRecipientRules] = useState<RecipientRules>(defaultRecipientRules)
  const [smsConnected, setSmsConnected] = useState(false)
  const [emailConnected, setEmailConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  function load() {
    return Promise.all([
      workflowsApi.listTriggers(),
      settingsApi.listSystemSettings('rent_collection'),
      settingsApi.listIntegrations(),
    ]).then(([triggersRes, settingsRes, integrationsRes]) => {
      setTriggers(triggersRes.data.data)
      const billingSetting = settingsRes.data.data.find((row) => row.key === 'rent_collection.billing')
      const recipientsSetting = settingsRes.data.data.find((row) => row.key === 'rent_collection.recipients')
      if (billingSetting?.value) setBillingRules({ ...defaultBillingRules, ...(billingSetting.value as Partial<BillingRules>) })
      if (recipientsSetting?.value) setRecipientRules({ ...defaultRecipientRules, ...(recipientsSetting.value as Partial<RecipientRules>) })
      const smsIntegration = integrationsRes.data.data.find((row) => row.providerKey === 'africastalking')
      const emailIntegration = integrationsRes.data.data.find((row) => row.providerKey === 'smtp')
      // isEnabled alone can be stale (true even after credentials were cleared) - only call it
      // "Connected" if the actual credential fields are populated too.
      const smsValues = (smsIntegration?.configValues || {}) as { username?: string; apiKey?: string }
      const emailValues = (emailIntegration?.configValues || {}) as { smtpHost?: string; smtpUser?: string }
      setSmsConnected(Boolean(smsIntegration?.isEnabled && smsValues.username && smsValues.apiKey))
      setEmailConnected(Boolean(emailIntegration?.isEnabled && emailValues.smtpHost && emailValues.smtpUser))
    })
  }

  useEffect(() => {
    load()
      .catch(() => toast.warning('Rent collection settings could not be loaded.'))
      .finally(() => setIsLoading(false))
  }, [])

  function handleAddTrigger(input: AutomationTriggerInput) {
    workflowsApi.createTrigger(input)
      .then(() => {
        toast.success('Reminder point added.')
        return load()
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Reminder point could not be added.')))
  }

  function handleRemoveTrigger(id: number) {
    workflowsApi.deleteTrigger(id)
      .then(() => {
        toast.success('Reminder point removed.')
        setTriggers((current) => current.filter((trigger) => trigger.id !== id))
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Reminder point could not be removed.')))
  }

  function handleMoveTrigger(id: number, direction: 'up' | 'down') {
    const index = triggers.findIndex((trigger) => trigger.id === id)
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || targetIndex < 0 || targetIndex >= triggers.length) return
    const reordered = [...triggers]
    ;[reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]]
    setTriggers(reordered)
    workflowsApi.reorderTriggers(reordered.map((trigger) => trigger.id))
      .catch((error) => {
        toast.error(apiErrorMessage(error, 'Reorder could not be saved.'))
        load()
      })
  }

  function handleToggleActive(id: number, isActive: boolean) {
    const trigger = triggers.find((candidate) => candidate.id === id)
    if (!trigger) return
    setTriggers((current) => current.map((candidate) => candidate.id === id ? { ...candidate, isActive } : candidate))
    workflowsApi.updateTrigger(id, { ...triggerToInput(trigger), isActive })
      .catch((error) => {
        toast.error(apiErrorMessage(error, 'Could not update reminder point.'))
        load()
      })
  }

  function handleSaveChannels(id: number, channels: AutomationChannels) {
    const trigger = triggers.find((candidate) => candidate.id === id)
    if (!trigger) return
    workflowsApi.updateTrigger(id, { ...triggerToInput(trigger), channels })
      .then(() => {
        toast.success('Template saved.')
        return load()
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Template could not be saved.')))
  }

  function handleSaveBillingRules() {
    settingsApi.updateSystemSettings([{ key: 'rent_collection.billing', group: 'rent_collection', value: billingRules, valueType: 'json', isSensitive: false }])
      .then(() => toast.success('Billing rules saved.'))
      .catch(() => toast.error('Billing rules could not be saved.'))
  }

  function handleSaveRecipientRules() {
    settingsApi.updateSystemSettings([{ key: 'rent_collection.recipients', group: 'rent_collection', value: recipientRules, valueType: 'json', isSensitive: false }])
      .then(() => toast.success('Recipient rules saved.'))
      .catch(() => toast.error('Recipient rules could not be saved.'))
  }

  return (
    <div className="rc-page">
      <PageHeader
        eyebrow="Settings"
        title="Rent Collection Automation"
        summary="Billing rules, reminder timing, message templates, and who receives them - all in one place, no separate dialogs."
        icon={Sparkles}
        action={
          <NavLink className="secondary-action" to="/settings">
            <ArrowLeft size={17} /> Back to settings
          </NavLink>
        }
      />

      {isLoading ? <p className="api-status page-section">Loading rent collection automation...</p> : (
        <div className="rc-page-sections page-section">
          <BillingRulesSection onChange={setBillingRules} onSave={handleSaveBillingRules} value={billingRules} />
          <ReminderTimelineSection
            onAdd={handleAddTrigger}
            onMove={handleMoveTrigger}
            onRemove={handleRemoveTrigger}
            onSaveChannels={handleSaveChannels}
            onToggleActive={handleToggleActive}
            triggers={triggers}
          />
          <RecipientRulesSection
            emailConnected={emailConnected}
            onChange={setRecipientRules}
            onSave={handleSaveRecipientRules}
            smsConnected={smsConnected}
            value={recipientRules}
          />
          <AutomationPreviewSection triggers={triggers} />

          <div className="panel rc-section rc-engine-note">
            <div className="panel-heading">
              <div>
                <h2>How this works</h2>
                <p>The part you'll never have to touch, but might want to understand.</p>
              </div>
            </div>
            <p>
              Every reminder above is stored as a single record: <em>when</em> (an offset from the due date), <em>who</em> (which
              tenants), <em>how</em> (which channels), and <em>what</em> (the message). That same shape is what will power
              future automations - lease renewal reminders, lease expiry notices, payment received confirmations, maintenance
              updates, welcome messages - without needing another rebuild like this one.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
