import { db } from '../config/database.js'
import { listActiveOrganizations } from '../repositories/organization.repository.js'
import { listReminderCandidates } from '../repositories/reminder.repository.js'
import { listTriggers } from '../repositories/automation.repository.js'
import { listIntegrations, listSystemSettings } from '../repositories/settings.repository.js'
import { createNotification } from '../repositories/workflow.repository.js'
import { sendSms } from '../integrations/africastalking.client.js'
import { sendEmail } from '../integrations/smtp.client.js'

function money(currency, amount) {
  return `${currency} ${new Intl.NumberFormat('en-KE').format(amount)}`
}

function renderTemplate(body, tokens) {
  return body.replace(/{{\s*(\w+)\s*}}/g, (match, key) => (key in tokens ? String(tokens[key]) : match))
}

// The global "who/how" gate, checked before a trigger's own per-channel active flag - lets an
// owner switch a whole channel off everywhere at once (e.g. "we're not doing email yet")
// without having to edit every reminder point individually.
async function loadRecipientRules(organizationId) {
  const settings = await listSystemSettings(organizationId, 'rent_collection')
  const setting = settings.find((row) => row.key === 'rent_collection.recipients')
  return {
    enabled: false,
    audienceEnabled: { active: true, future: false, vacated: false },
    channelsEnabled: { SMS: true, Email: true },
    ...(setting?.value || {}),
  }
}

async function loadBillingRules(organizationId) {
  const settings = await listSystemSettings(organizationId, 'rent_collection')
  const setting = settings.find((row) => row.key === 'rent_collection.billing')
  return {
    paymentInstructions: {},
    ...(setting?.value || {}),
  }
}

async function loadSmsCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'africastalking')
  if (!integration?.isEnabled) return null
  const values = integration.configValues || {}
  return { username: values.username, apiKey: values.apiKey, senderId: values.senderId }
}

async function loadEmailCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'smtp')
  if (!integration?.isEnabled) return null
  return integration.configValues || {}
}

function buildTokens(invoice, billingRules) {
  const daysOverdue = invoice.daysUntilDue !== null && invoice.daysUntilDue < 0 ? -invoice.daysUntilDue : 0
  const baseTokens = {
    tenant_name: invoice.tenantName,
    tenant_phone: invoice.tenantPhone || '',
    unit_number: invoice.unitNumber,
    property_name: invoice.propertyTitle,
    amount: money(invoice.currency, invoice.balance),
    invoice_number: invoice.invoiceNumber,
    due_date: invoice.dueDate ? String(invoice.dueDate).slice(0, 10) : '',
    days_overdue: String(daysOverdue),
    // No online payment gateway is wired up yet (deferred separately) - always renders empty
    // rather than leaking a literal "{{payment_link}}" into a sent message.
    payment_link: '',
    owner_name: invoice.ownerName || '',
  }
  // paybill/account_number come from settings, not the invoice - but a per-unit account
  // number (a common Kenyan paybill pattern, e.g. "UNIT-{{unit_number}}") needs the other
  // tokens already resolved before it can render, hence the second pass.
  return {
    ...baseTokens,
    paybill: renderTemplate(billingRules.paymentInstructions?.paybill || '', baseTokens),
    account_number: renderTemplate(billingRules.paymentInstructions?.accountNumber || '', baseTokens),
  }
}

// Attempts every channel the trigger has active AND the global gate allows, under one claimed
// (invoice_id, stage) slot - counts as sent if at least one channel succeeds. `channel` logged
// on invoice_reminder_log documents what was actually attempted (SMS / Email / Both).
async function sendTriggerChannels(trigger, { smsCredentials, emailCredentials, channelsEnabled, invoice, tokens }) {
  const attempts = []
  const smsChannel = trigger.channels?.SMS
  const emailChannel = trigger.channels?.Email

  if (smsChannel?.active && channelsEnabled.SMS && smsCredentials && invoice.tenantPhone) {
    const message = renderTemplate(smsChannel.body || '', tokens)
    attempts.push({ channel: 'SMS', result: await sendSms(smsCredentials, invoice.tenantPhone, message) })
  }
  if (emailChannel?.active && channelsEnabled.Email && emailCredentials && invoice.tenantEmail) {
    const message = renderTemplate(emailChannel.body || '', tokens)
    const subject = renderTemplate(emailChannel.subject || `Rent reminder - ${invoice.invoiceNumber}`, tokens)
    attempts.push({ channel: 'Email', result: await sendEmail(emailCredentials, invoice.tenantEmail, subject, message) })
  }
  return attempts
}

// Core per-organization sweep. `force` skips the org's `enabled` flag (used by the manual
// "run now" endpoint so QA doesn't have to flip the automatic schedule on first).
export async function runReminderSweepForOrganization(organizationId, { force = false } = {}) {
  const recipientRules = await loadRecipientRules(organizationId)
  if (!force && !recipientRules.enabled) {
    return { organizationId, evaluated: 0, sent: 0, skipped: 0, failed: 0, reason: 'disabled' }
  }

  const billingRules = await loadBillingRules(organizationId)
  const smsCredentials = await loadSmsCredentials(organizationId)
  const emailCredentials = await loadEmailCredentials(organizationId)
  const triggers = (await listTriggers(organizationId))
    .filter((trigger) => trigger.isActive && trigger.eventType === 'InvoiceDue')

  const candidates = await listReminderCandidates(organizationId)
  let sent = 0
  let skipped = 0
  let failed = 0

  for (const invoice of candidates) {
    // Today's only real event type (InvoiceDue) only ever reaches tenants who already have a
    // generated invoice, which structurally means an already-started lease - so this always
    // matches the "active" audience. The audience toggle is still honored for when a
    // lease-based event type (e.g. a future welcome message) is added later.
    if (!recipientRules.audienceEnabled?.active) {
      skipped += 1
      continue
    }

    const trigger = triggers.find((candidate) => candidate.offsetDays === invoice.daysUntilDue)
    if (!trigger) {
      skipped += 1
      continue
    }

    const stage = `trigger-${trigger.id}`
    const claimChannel = trigger.channels?.SMS?.active && trigger.channels?.Email?.active ? 'Both'
      : trigger.channels?.Email?.active ? 'Email' : 'SMS'

    const [claimResult] = await db.execute(
      `INSERT IGNORE INTO invoice_reminder_log (organization_id, invoice_id, stage, channel, status, sent_at)
       VALUES (?, ?, ?, ?, 'Sent', NOW())`,
      [organizationId, invoice.id, stage, claimChannel],
    )
    if (!claimResult.affectedRows) {
      skipped += 1
      continue
    }

    const tokens = buildTokens(invoice, billingRules)
    const attempts = await sendTriggerChannels(trigger, {
      smsCredentials, emailCredentials, channelsEnabled: recipientRules.channelsEnabled || {}, invoice, tokens,
    })
    const successfulAttempt = attempts.find((attempt) => attempt.result.status === 'Sent')

    if (!attempts.length || !successfulAttempt) {
      await db.execute(
        `UPDATE invoice_reminder_log SET status = 'Failed' WHERE invoice_id = ? AND stage = ?`,
        [invoice.id, stage],
      )
      failed += 1
      continue
    }

    const notification = await createNotification(organizationId, {
      recipientType: 'Tenant',
      recipientId: invoice.tenantId,
      channel: claimChannel,
      templateKey: stage,
      status: 'Sent',
      sentAt: new Date(),
    })
    await db.execute(
      `UPDATE invoice_reminder_log SET notification_id = ?, provider_reference = ? WHERE invoice_id = ? AND stage = ?`,
      [notification?.id || null, successfulAttempt.result.providerReference || null, invoice.id, stage],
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
