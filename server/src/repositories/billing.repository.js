import { db } from '../config/database.js'
import { listSystemSettings } from './settings.repository.js'

const MONTHS_PER_PERIOD = { Monthly: 1, Quarterly: 3, Annual: 12 }

// Deliberately uses local date parts, not toISOString(): the server runs in East Africa
// Time (UTC+3), and mysql2 returns DATE columns as local-midnight Date objects, so
// converting to UTC first would roll every date back by one calendar day.
function dateOnly(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// The billing period containing `today`, anchored to the lease's own start date rather than
// calendar month boundaries - a lease that started on the 15th bills the 15th of each
// period, not the 1st, so "when they were leased" genuinely drives when rent is due.
// Returns null if the lease hasn't started yet (nothing to bill).
function currentBillingPeriod(startDate, billingFrequency, today = new Date()) {
  const months = MONTHS_PER_PERIOD[billingFrequency] || 1
  const start = new Date(startDate)
  if (start > today) return null

  let periodStart = new Date(start)
  for (;;) {
    const nextPeriodStart = new Date(periodStart)
    nextPeriodStart.setMonth(nextPeriodStart.getMonth() + months)
    if (nextPeriodStart > today) break
    periodStart = nextPeriodStart
  }
  const periodEnd = new Date(periodStart)
  periodEnd.setMonth(periodEnd.getMonth() + months)
  periodEnd.setDate(periodEnd.getDate() - 1)
  return { periodStart, periodEnd }
}

// `cache` is a plain object scoped to one sweep invocation (see generateDueInvoices/
// applyLateFees below) - never a module-level cache, so an owner's billing-rule edit is
// picked up on the very next cron run rather than only after a server restart.
async function loadBillingRules(organizationId, cache) {
  if (organizationId in cache) return cache[organizationId]
  const settings = await listSystemSettings(organizationId, 'rent_collection')
  const setting = settings.find((row) => row.key === 'rent_collection.billing')
  const rules = {
    generateDaysBeforeDue: 0,
    gracePeriodDays: 0,
    lateFeeType: 'Flat',
    lateFeeAmount: 0,
    ...(setting?.value || {}),
  }
  cache[organizationId] = rules
  return rules
}

function addPeriod(date, billingFrequency) {
  const months = MONTHS_PER_PERIOD[billingFrequency] || 1
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

async function insertInvoiceIfMissing(lease, chargeType, amount, period, today) {
  const periodStartStr = dateOnly(period.periodStart)
  const periodEndStr = dateOnly(period.periodEnd)
  const dueDateStr = periodStartStr
  const invoiceNumber = `INV-${lease.id}-${chargeType.toUpperCase()}-${periodStartStr.replace(/-/g, '')}`
  const status = dueDateStr < dateOnly(today) ? 'Overdue' : 'Unpaid'

  const [result] = await db.execute(
    `INSERT IGNORE INTO invoices
      (organization_id, invoice_number, lease_id, charge_type, period_start, period_end,
       amount_due, amount_paid, due_date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [lease.organization_id, invoiceNumber, lease.id, chargeType, periodStartStr, periodEndStr, amount, dueDateStr, status],
  )
  return result.affectedRows > 0
}

// The real prerequisite for the SMS reminder engine to have anything to react to: creates
// each active lease's Rent invoice for whatever billing period contains today, if it doesn't
// already exist, plus one invoice per utility charge type the lease's property has a
// configured flat price for (property_utility_prices - owner-set, applies to every unit
// under that property). Safe to call as often as you like: INSERT IGNORE against the
// (lease_id, charge_type, period_start) unique key makes every re-run a no-op for periods
// already invoiced.
export async function generateDueInvoices() {
  const [leases] = await db.execute(
    `SELECT l.id, l.organization_id, l.start_date, l.rent_amount, l.billing_frequency, l.unit_id, u.property_id
     FROM leases l JOIN units u ON u.id = l.unit_id WHERE l.status IN ('Active', 'Renewed')`,
  )

  let created = 0
  const today = new Date()
  const billingRulesCache = {}

  for (const lease of leases) {
    const period = currentBillingPeriod(lease.start_date, lease.billing_frequency, today)
    if (!period) continue

    const periods = [period]
    // "Invoice generation timing": once within generateDaysBeforeDue days of the *next*
    // period's due date, create that invoice early too - the current period's invoice still
    // generates on its own schedule above, this only ever adds the upcoming one ahead of time.
    const rules = await loadBillingRules(lease.organization_id, billingRulesCache)
    const generateDaysBeforeDue = Number(rules.generateDaysBeforeDue) || 0
    if (generateDaysBeforeDue > 0) {
      const nextPeriodStart = addPeriod(period.periodStart, lease.billing_frequency)
      const daysUntilNextDue = Math.ceil((nextPeriodStart - today) / (24 * 60 * 60 * 1000))
      if (daysUntilNextDue <= generateDaysBeforeDue) {
        const nextPeriodEnd = addPeriod(nextPeriodStart, lease.billing_frequency)
        nextPeriodEnd.setDate(nextPeriodEnd.getDate() - 1)
        periods.push({ periodStart: nextPeriodStart, periodEnd: nextPeriodEnd })
      }
    }

    const [utilityPrices] = await db.execute(
      'SELECT charge_type, pricing_mode, amount FROM property_utility_prices WHERE property_id = ?',
      [lease.property_id],
    )

    for (const targetPeriod of periods) {
      if (await insertInvoiceIfMissing(lease, 'Rent', lease.rent_amount, targetPeriod, today)) created += 1
      for (const price of utilityPrices) {
        if (price.charge_type === 'Water' && price.pricing_mode === 'Metered') {
          // Billed from an actual meter reading, not a guessed flat amount - if staff hasn't
          // recorded this period's reading yet, this unit's Water invoice simply doesn't
          // appear yet rather than inventing a number. It appears on the next run once
          // recordReading() has stored a reading for this exact period.
          const [readingRows] = await db.execute(
            `SELECT amount FROM unit_meter_readings WHERE unit_id = ? AND charge_type = 'Water' AND period_start = ?`,
            [lease.unit_id, dateOnly(targetPeriod.periodStart)],
          )
          if (!readingRows[0]) continue
          if (await insertInvoiceIfMissing(lease, 'Water', Number(readingRows[0].amount), targetPeriod, today)) created += 1
          continue
        }
        if (await insertInvoiceIfMissing(lease, price.charge_type, price.amount, targetPeriod, today)) created += 1
      }
    }
  }

  return { evaluated: leases.length, created }
}

// Bills a LateFee invoice once an unpaid/overdue Rent invoice has sat past its due date longer
// than the organization's configured grace period - a separate invoice line (same pattern as
// utility charges), not a mutation of the original amount_due, so what was originally billed
// stays visible. Idempotent per lease/period via the same unique key as everything else.
export async function applyLateFees() {
  const [invoices] = await db.execute(
    `SELECT i.id, i.organization_id, i.lease_id, i.amount_due, i.period_start, i.period_end, i.due_date
     FROM invoices i
     WHERE i.charge_type = 'Rent' AND i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue')`,
  )

  let created = 0
  const today = new Date()
  const billingRulesCache = {}

  for (const invoice of invoices) {
    const rules = await loadBillingRules(invoice.organization_id, billingRulesCache)
    const gracePeriodDays = Number(rules.gracePeriodDays) || 0
    const lateFeeAmount = Number(rules.lateFeeAmount) || 0
    if (lateFeeAmount <= 0) continue

    const daysOverdue = Math.floor((today - new Date(invoice.due_date)) / (24 * 60 * 60 * 1000))
    if (daysOverdue <= gracePeriodDays) continue

    const fee = rules.lateFeeType === 'Percentage'
      ? Math.round((Number(invoice.amount_due) * lateFeeAmount) / 100)
      : lateFeeAmount
    if (fee <= 0) continue

    const period = { periodStart: new Date(invoice.period_start), periodEnd: new Date(invoice.period_end) }
    const lease = { id: invoice.lease_id, organization_id: invoice.organization_id }
    if (await insertInvoiceIfMissing(lease, 'LateFee', fee, period, today)) created += 1
  }

  return { evaluated: invoices.length, created }
}

// Every invoice ever billed (not just outstanding, unlike listCollectionsStatus) so the
// Payments page can show a real per-unit month-by-month ledger: expected vs received,
// status transitions as periods get paid, and the next period simply being the next row
// once the recurring generator creates it. Carries the unit's own active/archived and
// occupancy status so the page can filter without a second round trip.
export async function listUnitBillingLedger(organizationId) {
  const [rows] = await db.execute(
    `SELECT i.id AS invoiceId, i.invoice_number AS invoiceNumber, i.charge_type AS chargeType,
      i.period_start AS periodStart, i.due_date AS dueDate, i.amount_due AS amountDue,
      i.amount_paid AS amountPaid, i.status,
      u.id AS unitId, u.unit_number AS unitNumber, u.is_active AS unitIsActive,
      u.availability_status AS unitAvailabilityStatus,
      p.id AS propertyId, p.title AS propertyTitle, p.is_active AS propertyIsActive,
      t.full_name AS tenantName
     FROM invoices i
     JOIN leases l ON l.id = i.lease_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     JOIN tenants t ON t.id = l.tenant_id
     ${organizationId != null ? 'WHERE i.organization_id = ?' : ''}
     ORDER BY p.title, u.unit_number, i.period_start DESC`,
    organizationId != null ? [organizationId] : [],
  )
  return rows.map((row) => ({
    invoiceId: row.invoiceId,
    invoiceNumber: row.invoiceNumber,
    chargeType: row.chargeType,
    periodStart: row.periodStart,
    dueDate: row.dueDate,
    amountDue: Number(row.amountDue),
    amountPaid: Number(row.amountPaid),
    status: row.status,
    unitId: row.unitId,
    unitNumber: row.unitNumber,
    unitIsActive: Boolean(row.unitIsActive),
    unitAvailabilityStatus: row.unitAvailabilityStatus,
    propertyId: row.propertyId,
    propertyTitle: row.propertyTitle,
    propertyIsActive: Boolean(row.propertyIsActive),
    tenantName: row.tenantName,
  }))
}
