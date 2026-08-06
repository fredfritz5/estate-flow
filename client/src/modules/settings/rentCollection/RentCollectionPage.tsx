import { useEffect, useState } from 'react'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { toast } from 'sonner'
import { FormModal } from '../../../components/FormModal'
import { PageHeader } from '../../../components/PageHeader'
import type { FormConfig, FormValues } from '../../../types'
import { apiErrorMessage, workflowsApi } from '../../../api'
import type { AutomationChannels, AutomationTrigger, AutomationTriggerInput } from '../../../api/workflows'
import { settingsApi } from '../settings.api'
import { BillingRulesSection } from './BillingRulesSection'
import type { BillingRules } from './BillingRulesSection'
import { ReminderTimelineSection } from './ReminderTimelineSection'
import { RecipientRulesSection } from './RecipientRulesSection'
import type { RecipientRules } from './RecipientRulesSection'
import { AutomationPreviewSection } from './AutomationPreviewSection'

const smsCredentialsForm: FormConfig = {
  title: 'Connect AdvantaSMS',
  description: 'Enter the account details from your AdvantaSMS developer dashboard (Getting Started page). These are saved for this organization and used by every reminder and test message.',
  submitLabel: 'Save & connect',
  fields: [
    { name: 'baseUrl', label: 'API base URL', type: 'text', required: true, placeholder: 'https://quicksms.advantasms.com' },
    { name: 'partnerId', label: 'Partner ID', type: 'text', required: true },
    { name: 'apiKey', label: 'API key', type: 'password', required: true },
    { name: 'shortcode', label: 'Shortcode / Sender ID', type: 'text', required: true, helpText: 'The sender name/number your tenants will see the message come from.' },
  ],
}

const emailCredentialsForm: FormConfig = {
  title: 'Connect email (SMTP)',
  description: 'Enter your outgoing mail server details.',
  submitLabel: 'Save & connect',
  fields: [
    { name: 'smtpHost', label: 'SMTP host', type: 'text', required: true, placeholder: 'smtp.gmail.com' },
    { name: 'smtpPort', label: 'SMTP port', type: 'number', required: true, placeholder: '587' },
    { name: 'smtpUser', label: 'SMTP username', type: 'text', required: true },
    { name: 'smtpPassword', label: 'SMTP password', type: 'password', required: true },
    { name: 'fromAddress', label: 'From address', type: 'email', required: true, placeholder: 'billing@yourcompany.com' },
  ],
}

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
  const [isSmsCredentialsOpen, setIsSmsCredentialsOpen] = useState(false)
  const [isEmailCredentialsOpen, setIsEmailCredentialsOpen] = useState(false)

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
      const smsIntegration = integrationsRes.data.data.find((row) => row.providerKey === 'advantasms')
      const emailIntegration = integrationsRes.data.data.find((row) => row.providerKey === 'smtp')
      // isEnabled alone can be stale (true even after credentials were cleared) - only call it
      // "Connected" if the actual credential fields are populated too.
      const smsValues = (smsIntegration?.configValues || {}) as { baseUrl?: string; partnerId?: string; apiKey?: string; shortcode?: string }
      const emailValues = (emailIntegration?.configValues || {}) as { smtpHost?: string; smtpUser?: string }
      setSmsConnected(Boolean(smsIntegration?.isEnabled && smsValues.baseUrl && smsValues.partnerId && smsValues.apiKey && smsValues.shortcode))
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

  function handleSaveSmsCredentials(values: FormValues) {
    settingsApi.saveIntegration({
      providerKey: 'advantasms',
      providerName: 'AdvantaSMS',
      category: 'SMS',
      isEnabled: true,
      configValues: {
        baseUrl: String(values.baseUrl || '').trim(),
        partnerId: String(values.partnerId || '').trim(),
        apiKey: String(values.apiKey || '').trim(),
        shortcode: String(values.shortcode || '').trim(),
      },
    })
      .then(() => {
        toast.success('AdvantaSMS connected.')
        setIsSmsCredentialsOpen(false)
        return load()
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'AdvantaSMS credentials could not be saved.')))
  }

  function handleSaveEmailCredentials(values: FormValues) {
    settingsApi.saveIntegration({
      providerKey: 'smtp',
      providerName: 'Email (SMTP)',
      category: 'Email',
      isEnabled: true,
      configValues: {
        smtpHost: String(values.smtpHost || '').trim(),
        smtpPort: String(values.smtpPort || '').trim(),
        smtpUser: String(values.smtpUser || '').trim(),
        smtpPassword: String(values.smtpPassword || '').trim(),
        fromAddress: String(values.fromAddress || '').trim(),
      },
    })
      .then(() => {
        toast.success('Email connected.')
        setIsEmailCredentialsOpen(false)
        return load()
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Email credentials could not be saved.')))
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
            onConfigureEmail={() => setIsEmailCredentialsOpen(true)}
            onConfigureSms={() => setIsSmsCredentialsOpen(true)}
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

      <FormModal
        config={smsCredentialsForm}
        isOpen={isSmsCredentialsOpen}
        onClose={() => setIsSmsCredentialsOpen(false)}
        onSubmit={handleSaveSmsCredentials}
      />
      <FormModal
        config={emailCredentialsForm}
        isOpen={isEmailCredentialsOpen}
        onClose={() => setIsEmailCredentialsOpen(false)}
        onSubmit={handleSaveEmailCredentials}
      />
    </div>
  )
}
