import { useEffect, useMemo, useState } from 'react'
import { Bell, Building2, ChevronLeft, ChevronRight, Cloud, KeyRound, Plus, Send, ShieldCheck, Sparkles, Upload } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { toast } from 'sonner'
import { FormModal } from '../../components/FormModal'
import { PageHeader } from '../../components/PageHeader'
import { moduleFormConfigs } from '../../config/moduleForms'
import type { FormConfig, FormValues } from '../../types'
import { apiErrorMessage, formWithLookups, lookupsApi, optionLabel, workflowsApi } from '../../api'
import type { WorkflowRecord } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import { settingsApi } from './settings.api'
import type { SettingsOverview, SystemSetting } from './settings.api'

const setupSections = [
  {
    title: 'Organization profile',
    icon: Building2,
    status: 'Configured',
    items: ['Company name: RazzoProperty Demo', 'Default region: Kenya', 'Default currency: KES'],
  },
  {
    title: 'Access control',
    icon: ShieldCheck,
    status: 'Active',
    items: ['7 seeded roles', 'Permission-based routes', 'JWT session restore'],
  },
  {
    title: 'Document storage',
    icon: Cloud,
    status: 'Local',
    items: ['Storage: server/uploads', 'Max file size: 10 MB', 'Cloud storage not connected'],
  },
  {
    title: 'Rent Collection Automation',
    icon: Sparkles,
    status: 'Disabled',
    items: ['Billing rules, reminder timeline, message templates, and recipients - one page.'],
  },
  {
    title: 'Data Import',
    icon: Upload,
    status: 'Available',
    items: ['Bring in existing owners, properties, units, tenants, and vendors from an Excel workbook.'],
  },
]

type SetupSectionTitle = typeof setupSections[number]['title']

// Sections that need a full page of their own (not a schema-driven FormModal) navigate
// here instead of opening the generic modal.
const sectionRoutes: Partial<Record<SetupSectionTitle, string>> = {
  'Rent Collection Automation': '/settings/rent-collection',
  'Data Import': '/settings/data-import',
}

// 'Rent Collection Automation' has no entry here - "Configure" navigates to its own full
// page instead, since it needs a lot more than a schema-driven FormModal can express.
const setupForms: Partial<Record<SetupSectionTitle, FormConfig>> = {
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
}

const testSmsFormConfig: FormConfig = {
  title: 'Send a test SMS',
  description: 'Sends a real message using whatever Africa\'s Talking credentials are currently saved for this organization — save your settings first if you haven\'t yet.',
  submitLabel: 'Send test SMS',
  fields: [
    { name: 'phoneNumber', label: 'Phone number', type: 'tel', required: true, placeholder: '+2547...' },
  ],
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

function formatPermission(code: string) {
  const [resource, action] = code.split(':')
  if (!resource || !action) return code
  return `${resource.charAt(0).toUpperCase()}${resource.slice(1)}: ${action}`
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
  const [selectedRoleName, setSelectedRoleName] = useState('')
  const [templatePage, setTemplatePage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const [isTestSmsFormOpen, setIsTestSmsFormOpen] = useState(false)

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

  const selectedRole = useMemo(
    () => overview?.roles.find((role) => role.name === selectedRoleName) || overview?.roles[0],
    [overview, selectedRoleName],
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

    const settingMeta = settingKeys[activeSetup]
    const setting = overview?.settings.find((candidate) => candidate.key === settingMeta?.key)
    const value = valueObject(setting)
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stringSettingValue(item)]))
  }, [activeSetup, overview])

  function handleSaveSetup(values: FormValues) {
    if (!activeSetup) return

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
      if (section.title === 'Rent Collection Automation') {
        const setting = overview?.settings.find((candidate) => candidate.key === 'rent_collection.recipients')
        const recipients = valueObject(setting) as { enabled?: boolean }
        const smsIntegration = overview?.integrations.find((candidate) => candidate.providerKey === 'africastalking')
        const emailIntegration = overview?.integrations.find((candidate) => candidate.providerKey === 'smtp')
        return {
          ...section,
          status: recipients.enabled && (smsIntegration?.isEnabled || emailIntegration?.isEnabled) ? 'Active' : 'Disabled',
          items: [
            smsIntegration?.isEnabled ? "Africa's Talking connected" : "Africa's Talking not connected",
            emailIntegration?.isEnabled ? 'Email (SMTP) connected' : 'Email (SMTP) not connected',
          ],
        }
      }
      return section
    }),
    [overview],
  )

  function handleSendTestSms(values: FormValues) {
    const phoneNumber = typeof values.phoneNumber === 'string' ? values.phoneNumber.trim() : ''
    settingsApi.sendTestSms(phoneNumber)
      .then(() => {
        toast.success(`Test SMS sent to ${phoneNumber}. Your Africa's Talking connection is working.`)
        loadOverview()
      })
      .catch((error) => {
        toast.error(apiErrorMessage(error, 'Test SMS could not be sent. Check your Africa\'s Talking credentials.'))
        loadOverview()
      })
  }

  function handleSaveUser(values: FormValues) {
    const fullName = typeof values.fullName === 'string' ? values.fullName.trim() : 'User'
    const email = typeof values.email === 'string' ? values.email.trim() : ''
    const phone = typeof values.phone === 'string' ? values.phone.trim() : ''
    const roleName = typeof values.roleId === 'string' ? optionLabel(values.roleId) : 'Tenant'

    settingsApi.inviteUser({ fullName, email, phone, roleName })
      .then(({ data }) => {
        setOverview((current) => current ? { ...current, users: [data, ...current.users] } : current)
        toast.success(
          data.emailSent
            ? `Invitation sent to ${email}.`
            : `Invite created for ${email}, but no email could be sent (check Settings > Integrations > Email). Share this link with them directly: ${data.inviteUrl}`,
        )
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Invitation could not be sent. Check whether the email already exists.')))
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
            Invite member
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
            <div className="settings-card-actions">
              {sectionRoutes[title] ? (
                <NavLink className="text-button settings-card-action" to={sectionRoutes[title]}>
                  {title === 'Data Import' ? 'Open' : 'Configure'}
                </NavLink>
              ) : (
                <button className="text-button settings-card-action" onClick={() => setActiveSetup(title)} type="button">
                  Configure
                </button>
              )}
              {title === 'Rent Collection Automation' ? (
                <button
                  className="text-button settings-card-action"
                  onClick={() => setIsTestSmsFormOpen(true)}
                  type="button"
                >
                  <Send size={14} /> Send test SMS
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </section>

      <section className="settings-two-column page-section">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Roles and permissions</h2>
              <p>Pick a role to see exactly what it can access.</p>
            </div>
          </div>

          {overview?.roles.length ? (
            <>
              <label className="role-permission-picker">
                Role
                <select
                  value={selectedRole?.name || ''}
                  onChange={(event) => setSelectedRoleName(event.target.value)}
                >
                  {overview.roles.map((role) => (
                    <option key={role.name} value={role.name}>{role.name}</option>
                  ))}
                </select>
              </label>

              {selectedRole ? (
                <>
                  <p className="role-permission-summary">
                    {selectedRole.description || 'Access profile'} &middot; {selectedRole.permissions.length} permission{selectedRole.permissions.length === 1 ? '' : 's'}
                  </p>
                  <div className="permission-pill-grid">
                    {selectedRole.permissions.map((permission) => (
                      <span className="permission-pill" key={permission}>{formatPermission(permission)}</span>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <p className="api-status">No roles configured yet.</p>
          )}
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
      {activeSetup && setupForms[activeSetup] ? (
        <FormModal
          config={setupForms[activeSetup]}
          initialValues={activeInitialValues}
          isOpen={Boolean(activeSetup)}
          onClose={() => setActiveSetup(null)}
          onSubmit={handleSaveSetup}
        />
      ) : null}
      <FormModal
        config={testSmsFormConfig}
        isOpen={isTestSmsFormOpen}
        onClose={() => setIsTestSmsFormOpen(false)}
        onSubmit={handleSendTestSms}
      />
    </>
  )
}
