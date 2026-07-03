import { useEffect, useMemo, useState } from 'react'
import { Bell, Building2, ChevronLeft, ChevronRight, Cloud, CreditCard, KeyRound, Plus, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react'
import { toast } from 'sonner'
import { FormModal } from '../../components/FormModal'
import { PageHeader } from '../../components/PageHeader'
import { moduleFormConfigs } from '../../config/moduleForms'
import type { FormConfig, FormValues } from '../../types'
import { formWithLookups, lookupsApi, optionLabel, workflowsApi } from '../../api'
import type { WorkflowRecord } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import { settingsApi } from './settings.api'
import type { SettingsOverview, SystemSetting } from './settings.api'

const setupSections = [
  {
    title: 'Organization profile',
    icon: Building2,
    status: 'Configured',
    items: ['Company name: EstateFlow Demo', 'Default region: Kenya', 'Default currency: KES'],
  },
  {
    title: 'Access control',
    icon: ShieldCheck,
    status: 'Active',
    items: ['7 seeded roles', 'Permission-based routes', 'JWT session restore'],
  },
  {
    title: 'Rent and billing defaults',
    icon: CreditCard,
    status: 'Needs review',
    items: ['Billing frequency: Monthly', 'Invoice due day: 5th', 'Receipt numbering: Automatic'],
  },
  {
    title: 'Notifications',
    icon: Bell,
    status: 'Draft',
    items: ['Rent reminders', 'Lease expiry alerts', 'Maintenance SLA alerts'],
  },
  {
    title: 'Document storage',
    icon: Cloud,
    status: 'Local',
    items: ['Storage: server/uploads', 'Max file size: 10 MB', 'Cloud storage not connected'],
  },
  {
    title: 'Integrations',
    icon: SlidersHorizontal,
    status: 'Pending',
    items: ['Mobile money gateway', 'Email provider', 'Accounting export'],
  },
]

type SetupSectionTitle = typeof setupSections[number]['title']

const setupForms: Record<SetupSectionTitle, FormConfig> = {
  'Organization profile': {
    title: 'Organization profile',
    description: 'Set the company identity and default operating region used across records and reports.',
    submitLabel: 'Save profile',
    fields: [
      { name: 'companyName', label: 'Company name', type: 'text', required: true },
      { name: 'region', label: 'Default region', type: 'text', required: true },
      { name: 'defaultCurrency', label: 'Default currency', type: 'select', required: true, options: ['KES', 'USD', 'EUR', 'GBP'] },
    ],
  },
  'Access control': {
    title: 'Access control',
    description: 'Configure session and password defaults used by authentication and RBAC.',
    submitLabel: 'Save security settings',
    fields: [
      { name: 'jwtExpiry', label: 'Access token expiry', type: 'text', required: true, placeholder: '15m' },
      { name: 'refreshExpiry', label: 'Refresh token expiry', type: 'text', required: true, placeholder: '7d' },
      { name: 'requireStrongPasswords', label: 'Require strong passwords', type: 'select', required: true, options: ['Yes', 'No'] },
    ],
  },
  'Rent and billing defaults': {
    title: 'Rent and billing defaults',
    description: 'Set invoice generation defaults used by rent collection workflows.',
    submitLabel: 'Save billing defaults',
    fields: [
      { name: 'billingFrequency', label: 'Billing frequency', type: 'select', required: true, options: ['Monthly', 'Quarterly', 'Annual'] },
      { name: 'invoiceDueDay', label: 'Invoice due day', type: 'number', required: true, min: 1, max: 31 },
      { name: 'receiptNumbering', label: 'Receipt numbering', type: 'select', required: true, options: ['Automatic', 'Manual'] },
    ],
  },
  Notifications: {
    title: 'Notification template',
    description: 'Edit the rent reminder template used for tenant communication.',
    submitLabel: 'Save template',
    fields: [
      { name: 'templateKey', label: 'Template key', type: 'text', required: true },
      { name: 'channel', label: 'Channel', type: 'select', required: true, options: ['Email', 'SMS', 'Push'] },
      { name: 'subject', label: 'Subject', type: 'text' },
      { name: 'body', label: 'Body', type: 'textarea', required: true, wide: true },
      { name: 'isActive', label: 'Status', type: 'select', required: true, options: ['Active', 'Draft'] },
    ],
  },
  'Document storage': {
    title: 'Document storage',
    description: 'Configure local document storage defaults.',
    submitLabel: 'Save storage settings',
    fields: [
      { name: 'driver', label: 'Storage driver', type: 'select', required: true, options: ['local', 's3', 'cloudinary'] },
      { name: 'path', label: 'Storage path', type: 'text', required: true },
      { name: 'maxFileSizeMb', label: 'Max file size (MB)', type: 'number', required: true, min: 1 },
    ],
  },
  Integrations: {
    title: 'Integration settings',
    description: 'Configure a payment, email, storage, or accounting integration.',
    submitLabel: 'Save integration',
    fields: [
      { name: 'providerKey', label: 'Provider key', type: 'text', required: true },
      { name: 'providerName', label: 'Provider name', type: 'text', required: true },
      { name: 'category', label: 'Category', type: 'select', required: true, options: ['Payments', 'Email', 'SMS', 'Accounting', 'Storage', 'Other'] },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Pending', 'Connected', 'Disabled', 'Error'] },
      { name: 'isEnabled', label: 'Enabled', type: 'select', required: true, options: ['Yes', 'No'] },
    ],
  },
}

const settingKeys: Partial<Record<SetupSectionTitle, { key: string; group: string }>> = {
  'Organization profile': { key: 'organization.profile', group: 'organization' },
  'Access control': { key: 'security.session', group: 'security' },
  'Rent and billing defaults': { key: 'billing.defaults', group: 'billing' },
  'Document storage': { key: 'storage.local', group: 'storage' },
}

function valueObject(setting?: SystemSetting) {
  return typeof setting?.value === 'object' && setting.value !== null
    ? setting.value as Record<string, unknown>
    : {}
}

function stringSettingValue(value: unknown) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (value === null || value === undefined) return ''
  return String(value)
}

const notificationPageSize = 10

function NotificationPagination({
  page,
  pageCount,
  total,
  onChange,
}: {
  page: number
  pageCount: number
  total: number
  onChange: (page: number) => void
}) {
  const start = total ? (page - 1) * notificationPageSize + 1 : 0
  const end = Math.min(page * notificationPageSize, total)

  return (
    <div className="notification-pagination">
      <span>{start}-{end} of {total}</span>
      <div>
        <button aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)} type="button">
          <ChevronLeft size={17} />
        </button>
        <span>Page {page} of {pageCount}</span>
        <button aria-label="Next page" disabled={page === pageCount} onClick={() => onChange(page + 1)} type="button">
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  )
}

export function SettingsPage() {
  const [isUserFormOpen, setIsUserFormOpen] = useState(false)
  const [activeSetup, setActiveSetup] = useState<SetupSectionTitle | null>(null)
  const [overview, setOverview] = useState<SettingsOverview | null>(null)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [notifications, setNotifications] = useState<WorkflowRecord[]>([])
  const [notificationView, setNotificationView] = useState<'templates' | 'history'>('templates')
  const [templatePage, setTemplatePage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)

  function loadOverview() {
    return settingsApi.overview()
      .then(({ data }) => {
        setOverview(data)
        return data
      })
  }

  useEffect(() => {
    let active = true
    loadOverview()
      .then((data) => {
        if (active) setOverview(data)
      })
      .catch(() => toast.warning('Settings API could not be loaded. Showing default setup data.'))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    lookupsApi.list()
      .then(({ data }) => {
        if (active) setLookups(data)
      })
      .catch(() => toast.warning('Settings dropdown options could not be loaded from the database.'))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    workflowsApi.notifications()
      .then(({ data }) => {
        if (active) setNotifications(data.data)
      })
      .catch(() => toast.warning('Notification history could not be loaded.'))
    return () => {
      active = false
    }
  }, [])

  const roleRows = useMemo(
    () => overview?.roles.map((role) => [role.name, role.description || 'Access profile', `${role.permissions.length} permissions`]) || [
      ['Super Admin', 'Full access', '31 permissions'],
      ['Property Manager', 'Operations', '22 permissions'],
      ['Accountant', 'Financial controls', '13 permissions'],
    ],
    [overview],
  )
  const templates = useMemo(
    () => overview?.notificationTemplates.map((template) => [
      template.templateKey.replace(/_/g, ' '),
      template.channel,
      template.isActive ? 'Active' : 'Draft',
    ]) || [
      ['Rent due reminder', 'Email + SMS', 'Draft'],
      ['Lease expiry notice', 'Email', 'Active'],
      ['Maintenance update', 'SMS', 'Draft'],
    ],
    [overview],
  )
  const templatePageCount = Math.max(1, Math.ceil(templates.length / notificationPageSize))
  const currentTemplatePage = Math.min(templatePage, templatePageCount)
  const visibleTemplates = templates.slice(
    (currentTemplatePage - 1) * notificationPageSize,
    currentTemplatePage * notificationPageSize,
  )
  const historyPageCount = Math.max(1, Math.ceil(notifications.length / notificationPageSize))
  const currentHistoryPage = Math.min(historyPage, historyPageCount)
  const visibleNotifications = notifications.slice(
    (currentHistoryPage - 1) * notificationPageSize,
    currentHistoryPage * notificationPageSize,
  )
  const activeInitialValues = useMemo(() => {
    if (!activeSetup) return {}

    if (activeSetup === 'Notifications') {
      const template = overview?.notificationTemplates.find((candidate) => candidate.templateKey === 'rent_due_reminder')
        || overview?.notificationTemplates[0]
      return {
        templateKey: template?.templateKey || 'rent_due_reminder',
        channel: template?.channel || 'Email',
        subject: template?.subject || '',
        body: template?.body || '',
        isActive: template?.isActive === false ? 'Draft' : 'Active',
      }
    }

    if (activeSetup === 'Integrations') {
      const integration = overview?.integrations.find((candidate) => candidate.providerKey === 'mobile_money')
        || overview?.integrations[0]
      return {
        providerKey: integration?.providerKey || 'mobile_money',
        providerName: integration?.providerName || 'Mobile money gateway',
        category: integration?.category || 'Payments',
        status: integration?.status || 'Pending',
        isEnabled: integration?.isEnabled ? 'Yes' : 'No',
      }
    }

    const settingMeta = settingKeys[activeSetup]
    const setting = overview?.settings.find((candidate) => candidate.key === settingMeta?.key)
    const value = valueObject(setting)
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stringSettingValue(item)]))
  }, [activeSetup, overview])

  function handleSaveSetup(values: FormValues) {
    if (!activeSetup) return
    const text = (key: string) => typeof values[key] === 'string' ? values[key] : ''

    if (activeSetup === 'Notifications') {
      settingsApi.saveNotificationTemplate({
        templateKey: text('templateKey'),
        channel: text('channel'),
        subject: text('subject'),
        body: text('body'),
        isActive: text('isActive') === 'Active',
      })
        .then(() => loadOverview())
        .then(() => toast.success('Notification template saved.'))
        .catch(() => toast.error('Notification template save failed.'))
      return
    }

    if (activeSetup === 'Integrations') {
      settingsApi.saveIntegration({
        providerKey: text('providerKey'),
        providerName: text('providerName'),
        category: text('category'),
        status: text('status'),
        isEnabled: text('isEnabled') === 'Yes',
        configValues: {},
      })
        .then(() => loadOverview())
        .then(() => toast.success('Integration settings saved.'))
        .catch(() => toast.error('Integration settings save failed.'))
      return
    }

    const settingMeta = settingKeys[activeSetup]
    if (!settingMeta) return

    const value: Record<string, string | number | boolean> = {}
    Object.entries(values).forEach(([key, item]) => {
      if (typeof item !== 'string') return
      if (/Day|maxFileSize/i.test(key)) value[key] = Number(item)
      else if (item === 'Yes' || item === 'No') value[key] = item === 'Yes'
      else value[key] = item
    })

    settingsApi.updateSystemSettings([{
      key: settingMeta.key,
      group: settingMeta.group,
      value,
      valueType: 'json',
      isSensitive: false,
    }])
      .then(() => loadOverview())
      .then(() => toast.success(`${activeSetup} saved.`))
      .catch(() => toast.error(`${activeSetup} save failed.`))
  }

  const setupCards = useMemo(
    () => setupSections.map((section) => {
      if (section.title !== 'Integrations' || !overview?.integrations.length) return section
      const connected = overview.integrations.filter((integration) => integration.status === 'Connected').length
      return {
        ...section,
        status: connected ? 'Configured' : 'Pending',
        items: overview.integrations.slice(0, 3).map((integration) => `${integration.providerName}: ${integration.status}`),
      }
    }),
    [overview],
  )

  function handleSaveUser(values: FormValues) {
    const fullName = typeof values.fullName === 'string' ? values.fullName : 'User'
    const email = typeof values.email === 'string' ? values.email : ''
    const phone = typeof values.phone === 'string' ? values.phone : ''
    const roleName = typeof values.roleId === 'string' ? optionLabel(values.roleId) : 'Tenant'
    const temporaryPassword = typeof values.temporaryPassword === 'string' ? values.temporaryPassword : undefined

    settingsApi.createUser({ fullName, email, phone, roleName, temporaryPassword })
      .then(({ data }) => {
        setOverview((current) => current ? { ...current, users: [data, ...current.users] } : current)
        toast.success(`${fullName} user setup saved.`)
      })
      .catch(() => toast.error('User setup failed. Check whether the email already exists.'))
  }

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="System setup"
        summary="Configure company defaults, access control, notifications, storage, billing rules, and integrations from one operations panel."
        icon={KeyRound}
        action={
          <button className="primary-button page-header-action" onClick={() => setIsUserFormOpen(true)} type="button">
            <Plus size={18} />
            Add user
          </button>
        }
      />

      <section className="settings-grid page-section" aria-label="System setup sections">
        {setupCards.map(({ icon: Icon, items, status, title }) => (
          <article className="settings-card" key={title}>
            <div className="settings-card-header">
              <span className="settings-icon"><Icon size={20} /></span>
              <div>
                <h2>{title}</h2>
                <span className={`status-pill status-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>
              </div>
            </div>
            <ul>
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <button
              className="text-button settings-card-action"
              onClick={() => setActiveSetup(title)}
              type="button"
            >
              Configure
            </button>
          </article>
        ))}
      </section>

      <section className="settings-two-column page-section">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Roles and permissions</h2>
              <p>Seeded access levels controlling each module.</p>
            </div>
          </div>
          <div className="settings-list">
            {roleRows.map(([role, scope, permissions]) => (
              <div className="settings-list-row" key={role}>
                <Users size={18} />
                <div><strong>{role}</strong><span>{scope}</span></div>
                <small>{permissions}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="panel notification-center">
          <div className="panel-heading">
            <div>
              <h2>Notifications</h2>
              <p>Templates and workflow delivery history.</p>
            </div>
          </div>

          <div className="notification-tabs" role="tablist" aria-label="Notification settings views">
            <button aria-selected={notificationView === 'templates'} className={notificationView === 'templates' ? 'active' : ''} onClick={() => setNotificationView('templates')} role="tab" type="button">
              Templates
            </button>
            <button aria-selected={notificationView === 'history'} className={notificationView === 'history' ? 'active' : ''} onClick={() => setNotificationView('history')} role="tab" type="button">
              History
            </button>
          </div>

          {notificationView === 'templates' ? (
            <div className="notification-tab-panel" role="tabpanel">
              <div className="notification-panel-heading">
                <h3>Notification templates</h3>
                <p>Messages used for rent, lease, and maintenance workflows.</p>
              </div>
              <div className="settings-list">
                {visibleTemplates.map(([template, channel, status]) => (
                  <div className="settings-list-row" key={template}>
                    <Bell size={18} />
                    <div><strong>{template}</strong><span>{channel}</span></div>
                    <small>{status}</small>
                  </div>
                ))}
              </div>
              <NotificationPagination page={currentTemplatePage} pageCount={templatePageCount} total={templates.length} onChange={setTemplatePage} />
            </div>
          ) : (
            <div className="notification-tab-panel" role="tabpanel">
              <div className="notification-panel-heading">
                <h3>Notification history</h3>
                <p>Queued and sent workflow alerts for rent, leases, maintenance, and owner statements.</p>
              </div>
              <div className="settings-list">
                {visibleNotifications.map((notification) => (
                  <div className="settings-list-row" key={String(notification.id)}>
                    <Bell size={18} />
                    <div>
                      <strong>{String(notification.templateKey || '').replace(/_/g, ' ')}</strong>
                      <span>{notification.recipientType} #{notification.recipientId} - {notification.channel}</span>
                    </div>
                    <small>{notification.status}</small>
                  </div>
                ))}
                {!notifications.length ? <p className="api-status">No notification jobs yet.</p> : null}
              </div>
              <NotificationPagination page={currentHistoryPage} pageCount={historyPageCount} total={notifications.length} onChange={setHistoryPage} />
            </div>
          )}
        </div>
      </section>

      <FormModal
        config={formWithLookups(moduleFormConfigs.settings, lookups)}
        isOpen={isUserFormOpen}
        onClose={() => setIsUserFormOpen(false)}
        onSubmit={handleSaveUser}
      />
      {activeSetup ? (
        <FormModal
          config={setupForms[activeSetup]}
          initialValues={activeInitialValues}
          isOpen={Boolean(activeSetup)}
          onClose={() => setActiveSetup(null)}
          onSubmit={handleSaveSetup}
        />
      ) : null}
    </>
  )
}
