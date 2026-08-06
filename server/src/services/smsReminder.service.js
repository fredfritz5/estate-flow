import { db } from '../config/database.js'
import { listActiveOrganizations } from '../repositories/organization.repository.js'
import { listReminderCandidates } from '../repositories/reminder.repository.js'
import { listTriggers } from '../repositories/automation.repository.js'
import { listIntegrations, listSystemSettings } from '../repositories/settings.repository.js'
import { createNotification } from '../repositories/workflow.repository.js'
import { sendSms } from '../integrations/advantasms.client.js'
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
  const integration = integrations.find((row) => row.providerKey === 'advantasms')
  if (!integration?.isEnabled) return null
  const values = integration.configValues || {}
  return { baseUrl: values.baseUrl, partnerId: values.partnerId, apiKey: values.apiKey, shortcode: values.shortcode }
}

async function loadEmailCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'smtp')
  if (!integration?.isEnabled) return null
  return integration.configValues || {}
}

// A tenant can owe Rent, Water, Garbage, etc. as separate invoices that happen to hit the
// same reminder stage on the same day - group them so one reminder point produces exactly one
// message with the combined total, not one message per charge type. Grouped by tenant *and*
// unit/property (not tenant alone) so the rare multi-unit tenant still gets a separate message
// per unit rather than one confusingly-mixed total.
function groupCandidatesByTenantAndTrigger(candidates, triggers) {
  const groups = new Map()
  for (const invoice of candidates) {
    const trigger = triggers.find((candidate) => candidate.offsetDays === invoice.daysUntilDue)
    if (!trigger) continue
    const key = `${invoice.tenantId}::${invoice.unitNumber}::${invoice.propertyTitle}::${trigger.id}`
    if (!groups.has(key)) groups.set(key, { trigger, invoices: [] })
    groups.get(key).invoices.push(invoice)
  }
  return [...groups.values()]
}

function buildGroupTokens(invoices, billingRules) {
  const first = invoices[0]
  const totalBalance = invoices.reduce((sum, invoice) => sum + invoice.balance, 0)
  const daysOverdue = first.daysUntilDue !== null && first.daysUntilDue < 0 ? -first.daysUntilDue : 0
  const baseTokens = {
    tenant_name: first.tenantName,
    tenant_phone: first.tenantPhone || '',
    unit_number: first.unitNumber,
    property_name: first.propertyTitle,
    amount: money(first.currency, totalBalance),
    // Itemized, e.g. "Rent: KES 25,000, Water: KES 750" - lets a template show the breakdown
    // behind the total without every owner having to write their own loop/formatting.
    breakdown: invoices.map((invoice) => `${invoice.chargeType}: ${money(invoice.currency, invoice.balance)}`).join(', '),
    invoice_number: invoices.map((invoice) => invoice.invoiceNumber).join(', '),
    due_date: first.dueDate ? String(first.dueDate).slice(0, 10) : '',
    days_overdue: String(daysOverdue),
    // No online payment gateway is wired up yet (deferred separately) - always renders empty
    // rather than leaking a literal "{{payment_link}}" into a sent message.
    payment_link: '',
    owner_name: first.ownerName || '',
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

// Attempts every channel the trigger has active AND the global gate allows, under whichever
// (invoice_id, stage) slots were freshly claimed for this group - counts as sent if at least
// one channel succeeds.
async function sendTriggerChannels(trigger, { smsCredentials, emailCredentials, channelsEnabled, contact, tokens }) {
  const attempts = []
  const smsChannel = trigger.channels?.SMS
  const emailChannel = trigger.channels?.Email

  if (smsChannel?.active && channelsEnabled.SMS && smsCredentials && contact.tenantPhone) {
    const message = renderTemplate(smsChannel.body || '', tokens)
    attempts.push({ channel: 'SMS', result: await sendSms(smsCredentials, contact.tenantPhone, message) })
  }
  if (emailChannel?.active && channelsEnabled.Email && emailCredentials && contact.tenantEmail) {
    const message = renderTemplate(emailChannel.body || '', tokens)
    const subject = renderTemplate(emailChannel.subject || `Rent reminder - ${tokens.invoice_number}`, tokens)
    attempts.push({ channel: 'Email', result: await sendEmail(emailCredentials, contact.tenantEmail, subject, message) })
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
  // Today's only real event type (InvoiceDue) only ever reaches tenants who already have a
  // generated invoice, which structurally means an already-started lease - so this always
  // matches the "active" audience. The audience toggle is still honored for when a
  // lease-based event type (e.g. a future welcome message) is added later.
  const groups = recipientRules.audienceEnabled?.active ? groupCandidatesByTenantAndTrigger(candidates, triggers) : []

  let sent = 0
  let skipped = 0
  let failed = 0

  for (const { trigger, invoices } of groups) {
    const stage = `trigger-${trigger.id}`
    const claimChannel = trigger.channels?.SMS?.active && trigger.channels?.Email?.active ? 'Both'
      : trigger.channels?.Email?.active ? 'Email' : 'SMS'

    // Claim every invoice in the group individually (idempotency stays per-invoice - a
    // partial re-run after one invoice was already claimed still only messages about the
    // remaining, unclaimed ones), but the message itself is sent once for whichever claims
    // actually landed this run.
    const claimedInvoices = []
    for (const invoice of invoices) {
      const [claimResult] = await db.execute(
        `INSERT IGNORE INTO invoice_reminder_log (organization_id, invoice_id, stage, channel, status, sent_at)
         VALUES (?, ?, ?, ?, 'Sent', NOW())`,
        [organizationId, invoice.id, stage, claimChannel],
      )
      if (claimResult.affectedRows) claimedInvoices.push(invoice)
    }
    if (!claimedInvoices.length) {
      skipped += 1
      continue
    }

    const tokens = buildGroupTokens(claimedInvoices, billingRules)
    const contact = { tenantPhone: claimedInvoices[0].tenantPhone, tenantEmail: claimedInvoices[0].tenantEmail }
    const attempts = await sendTriggerChannels(trigger, {
      smsCredentials, emailCredentials, channelsEnabled: recipientRules.channelsEnabled || {}, contact, tokens,
    })
    const successfulAttempt = attempts.find((attempt) => attempt.result.status === 'Sent')
    const claimedIds = claimedInvoices.map((invoice) => invoice.id)
    const placeholders = claimedIds.map(() => '?').join(', ')

    if (!attempts.length || !successfulAttempt) {
      await db.execute(
        `UPDATE invoice_reminder_log SET status = 'Failed' WHERE invoice_id IN (${placeholders}) AND stage = ?`,
        [...claimedIds, stage],
      )
      failed += 1
      continue
    }

    const notification = await createNotification(organizationId, {
      recipientType: 'Tenant',
      recipientId: claimedInvoices[0].tenantId,
      channel: claimChannel,
      templateKey: stage,
      status: 'Sent',
      sentAt: new Date(),
    })
    await db.execute(
      `UPDATE invoice_reminder_log SET notification_id = ?, provider_reference = ? WHERE invoice_id IN (${placeholders}) AND stage = ?`,
      [notification?.id || null, successfulAttempt.result.providerReference || null, ...claimedIds, stage],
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
