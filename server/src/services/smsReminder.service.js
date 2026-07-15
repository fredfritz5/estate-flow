import { db } from '../config/database.js'
import { listActiveOrganizations } from '../repositories/organization.repository.js'
import { listReminderCandidates } from '../repositories/reminder.repository.js'
import { listIntegrations, listNotificationTemplates, listSystemSettings } from '../repositories/settings.repository.js'
import { createNotification } from '../repositories/workflow.repository.js'
import { sendSms } from '../integrations/africastalking.client.js'

const defaultConfig = {
  enabled: false,
  cronExpression: '0 8 * * *',
  beforeDueDays: [5, 3],
  overdueOffsets: [3, 7],
  finalWarningOffset: 14,
}

function money(currency, amount) {
  return `${currency} ${new Intl.NumberFormat('en-KE').format(amount)}`
}

// Decides which single reminder stage (if any) an invoice matches today, given the
// organization's configured day offsets. Stage keys are stable strings used as the
// idempotency key in invoice_reminder_log — each one can only ever fire once per invoice.
function determineStage(daysUntilDue, config) {
  if (daysUntilDue === null) return null
  const beforeDueDays = [...(config.beforeDueDays || [])].sort((a, b) => b - a)
  const overdueOffsets = [...(config.overdueOffsets || [])].sort((a, b) => a - b)
  const finalWarningOffset = config.finalWarningOffset

  if (daysUntilDue === 0) return { stage: 'due_today', templateKey: 'rent_reminder_due_today' }

  if (daysUntilDue > 0 && beforeDueDays.includes(daysUntilDue)) {
    const isEarliest = daysUntilDue === beforeDueDays[0]
    return {
      stage: `before_due_${daysUntilDue}`,
      templateKey: isEarliest ? 'rent_reminder_upcoming' : 'rent_reminder_due_soon',
    }
  }

  if (daysUntilDue < 0) {
    const overdueBy = -daysUntilDue
    if (finalWarningOffset && overdueBy === finalWarningOffset) {
      return { stage: 'final_warning', templateKey: 'rent_reminder_final_warning' }
    }
    if (overdueOffsets.includes(overdueBy)) {
      return { stage: `overdue_${overdueBy}`, templateKey: 'rent_reminder_overdue' }
    }
  }

  return null
}

function renderTemplate(body, tokens) {
  return body.replace(/{{\s*(\w+)\s*}}/g, (match, key) => (key in tokens ? String(tokens[key]) : match))
}

async function loadConfig(organizationId) {
  const settings = await listSystemSettings(organizationId, 'sms_reminders')
  const configSetting = settings.find((setting) => setting.key === 'sms_reminders.config')
  return { ...defaultConfig, ...(configSetting?.value || {}) }
}

async function loadCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'africastalking')
  if (!integration?.isEnabled) return null
  const values = integration.configValues || {}
  return { username: values.username, apiKey: values.apiKey, senderId: values.senderId }
}

// Core per-organization sweep. `force` skips the org's `enabled` flag (used by the manual
// "run now" endpoint so QA doesn't have to flip the automatic schedule on first).
export async function runReminderSweepForOrganization(organizationId, { force = false } = {}) {
  const config = await loadConfig(organizationId)
  if (!force && !config.enabled) {
    return { organizationId, evaluated: 0, sent: 0, skipped: 0, failed: 0, reason: 'disabled' }
  }

  const credentials = await loadCredentials(organizationId)
  const templates = await listNotificationTemplates(organizationId)
  const templateByKey = new Map(templates.filter((t) => t.isActive).map((t) => [t.templateKey, t]))

  const candidates = await listReminderCandidates(organizationId)
  let sent = 0
  let skipped = 0
  let failed = 0

  for (const invoice of candidates) {
    const match = determineStage(invoice.daysUntilDue, config)
    if (!match) {
      skipped += 1
      continue
    }

    const [claimResult] = await db.execute(
      `INSERT IGNORE INTO invoice_reminder_log (organization_id, invoice_id, stage, channel, status, sent_at)
       VALUES (?, ?, ?, 'SMS', 'Sent', NOW())`,
      [organizationId, invoice.id, match.stage],
    )
    if (!claimResult.affectedRows) {
      skipped += 1
      continue
    }

    const template = templateByKey.get(match.templateKey)
    if (!template || !credentials) {
      await db.execute(
        `UPDATE invoice_reminder_log SET status = 'Failed' WHERE invoice_id = ? AND stage = ?`,
        [invoice.id, match.stage],
      )
      failed += 1
      continue
    }

    const message = renderTemplate(template.body, {
      tenantName: invoice.tenantName,
      chargeType: invoice.chargeType,
      currency: invoice.currency,
      amount: money(invoice.currency, invoice.balance),
      unitLabel: `${invoice.propertyTitle} ${invoice.unitNumber}`,
      dueDate: invoice.dueDate ? String(invoice.dueDate).slice(0, 10) : '',
      invoiceNumber: invoice.invoiceNumber,
    })

    const result = await sendSms(credentials, invoice.tenantPhone, message)

    if (result.status !== 'Sent') {
      await db.execute(
        `UPDATE invoice_reminder_log SET status = 'Failed' WHERE invoice_id = ? AND stage = ?`,
        [invoice.id, match.stage],
      )
      failed += 1
      continue
    }

    const notification = await createNotification(organizationId, {
      recipientType: 'Tenant',
      recipientId: invoice.tenantId,
      channel: 'SMS',
      templateKey: match.templateKey,
      status: 'Sent',
      sentAt: new Date(),
    })
    await db.execute(
      `UPDATE invoice_reminder_log SET notification_id = ?, provider_reference = ? WHERE invoice_id = ? AND stage = ?`,
      [notification?.id || null, result.providerReference || null, invoice.id, match.stage],
    )
    sent += 1
  }

  return { organizationId, evaluated: candidates.length, sent, skipped, failed }
}

export async function runReminderSweepForAllOrganizations() {
  const organizations = await listActiveOrganizations()
  const results = []
  for (const organization of organizations) {
    try {
      results.push(await runReminderSweepForOrganization(organization.id))
    } catch (error) {
      results.push({ organizationId: organization.id, error: error.message })
    }
  }
  return results
}
