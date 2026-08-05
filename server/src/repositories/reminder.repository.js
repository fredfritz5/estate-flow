import { db } from '../config/database.js'

function toNumber(value) {
  return value === null || value === undefined ? 0 : Number(value)
}

function monthRange(month) {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) return null
  const [year, monthNumber] = month.split('-').map(Number)
  if (monthNumber < 1 || monthNumber > 12) return null
  const start = `${year}-${String(monthNumber).padStart(2, '0')}-01`
  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1
  const end = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
  return { end, start }
}

const CHARGE_TYPES = ['Rent', 'Water', 'Garbage', 'Security', 'Other']

// Billed vs collected, broken out per charge type, for the Payments page's collection
// summary strip - the dashboard's financial summary only ever gives one blended total,
// which hides whether e.g. water collection is lagging behind rent collection.
export async function getCollectionSummaryByChargeType(organizationId, { month } = {}) {
  const period = monthRange(month)
  const where = [organizationId != null ? 'organization_id = ?' : null, period ? 'period_start >= ? AND period_start < ?' : null]
    .filter(Boolean).join(' AND ')
  const params = [
    ...(organizationId != null ? [organizationId] : []),
    ...(period ? [period.start, period.end] : []),
  ]

  const [rows] = await db.execute(
    `SELECT charge_type,
      COALESCE(SUM(amount_due), 0) AS billed_amount,
      COALESCE(SUM(amount_paid), 0) AS collected_amount,
      COALESCE(SUM(CASE WHEN status IN ('Unpaid', 'PartiallyPaid', 'Overdue') THEN GREATEST(amount_due - amount_paid, 0) ELSE 0 END), 0) AS outstanding_amount
     FROM invoices
     ${where ? `WHERE ${where}` : ''}
     GROUP BY charge_type`,
    params,
  )

  const byType = new Map(rows.map((row) => [row.charge_type, row]))
  return CHARGE_TYPES.map((chargeType) => {
    const row = byType.get(chargeType)
    const billedAmount = toNumber(row?.billed_amount)
    const collectedAmount = toNumber(row?.collected_amount)
    return {
      chargeType,
      billedAmount,
      collectedAmount,
      outstandingAmount: toNumber(row?.outstanding_amount),
      collectionRate: billedAmount > 0 ? Math.round((collectedAmount / billedAmount) * 1000) / 10 : 0,
    }
  })
}

// Every unpaid/overdue invoice with a contactable tenant (phone and/or email - which one
// actually gets used depends on the matching reminder template's own channel), across the
// given organization, annotated with how many days until (positive) or past (negative) its
// due date.
export async function listReminderCandidates(organizationId) {
  const [rows] = await db.execute(
    `SELECT i.id, i.invoice_number, i.charge_type, i.amount_due, i.amount_paid, i.due_date, i.status,
      t.id AS tenant_id, t.full_name AS tenant_name, t.phone AS tenant_phone, t.email AS tenant_email,
      u.unit_number, u.currency, p.title AS property_title, o.full_name AS owner_name,
      DATEDIFF(i.due_date, CURDATE()) AS days_until_due
     FROM invoices i
     JOIN leases l ON l.id = i.lease_id
     JOIN tenants t ON t.id = l.tenant_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN owners o ON o.id = p.owner_id
     WHERE i.organization_id = ?
       AND i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue')
       AND ((t.phone IS NOT NULL AND t.phone <> '') OR (t.email IS NOT NULL AND t.email <> ''))
     ORDER BY i.due_date ASC`,
    [organizationId],
  )
  return rows.map((row) => ({
    id: row.id,
    invoiceNumber: row.invoice_number,
    chargeType: row.charge_type,
    amountDue: toNumber(row.amount_due),
    amountPaid: toNumber(row.amount_paid),
    balance: Math.max(toNumber(row.amount_due) - toNumber(row.amount_paid), 0),
    dueDate: row.due_date,
    status: row.status,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantPhone: row.tenant_phone,
    tenantEmail: row.tenant_email,
    unitNumber: row.unit_number,
    currency: row.currency || 'KES',
    propertyTitle: row.property_title,
    ownerName: row.owner_name,
    daysUntilDue: row.days_until_due === null ? null : Number(row.days_until_due),
  }))
}

// Per active-lease tenant: EVERY unpaid/overdue charge they owe (rent, water, garbage,
// security, other - not just the nearest one), itemized, plus which reminder stages have
// fired for each. Backs the Payments page "Collections status" view. Previously this
// collapsed to a single row per tenant, which silently hid every charge but the first.
export async function listCollectionsStatus(organizationId) {
  const [rows] = await db.execute(
    `SELECT i.id AS invoice_id, i.invoice_number, i.charge_type, i.amount_due, i.amount_paid,
      i.due_date, i.status, t.id AS tenant_id, t.full_name AS tenant_name,
      u.id AS unit_id, u.unit_number, u.rent_amount, p.id AS property_id, p.title AS property_title,
      DATEDIFF(i.due_date, CURDATE()) AS days_until_due
     FROM invoices i
     JOIN leases l ON l.id = i.lease_id AND l.status IN ('Active', 'Renewed')
     JOIN tenants t ON t.id = l.tenant_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     WHERE i.organization_id = ? AND i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue')
     ORDER BY t.full_name ASC, i.due_date ASC`,
    [organizationId],
  )

  if (!rows.length) return []

  const invoiceIds = rows.map((row) => row.invoice_id)
  const placeholders = invoiceIds.map(() => '?').join(', ')
  const [stageRows] = await db.execute(
    `SELECT invoice_id, stage, status, sent_at FROM invoice_reminder_log
     WHERE invoice_id IN (${placeholders}) ORDER BY sent_at DESC`,
    invoiceIds,
  )
  const stagesByInvoice = stageRows.reduce((map, row) => {
    const list = map.get(row.invoice_id) || []
    list.push({ stage: row.stage, status: row.status, sentAt: row.sent_at })
    map.set(row.invoice_id, list)
    return map
  }, new Map())

  const byTenant = new Map()
  for (const row of rows) {
    if (!byTenant.has(row.tenant_id)) {
      byTenant.set(row.tenant_id, {
        tenantId: row.tenant_id,
        tenantName: row.tenant_name,
        propertyId: row.property_id,
        propertyTitle: row.property_title,
        unitId: row.unit_id,
        unitNumber: row.unit_number,
        unit: `${row.property_title} ${row.unit_number}`,
        expectedMonthly: toNumber(row.rent_amount),
        totalBalance: 0,
        charges: [],
      })
    }

    const balance = Math.max(toNumber(row.amount_due) - toNumber(row.amount_paid), 0)
    const entry = byTenant.get(row.tenant_id)
    entry.totalBalance += balance
    entry.charges.push({
      invoiceId: row.invoice_id,
      invoiceNumber: row.invoice_number,
      chargeType: row.charge_type,
      balance,
      dueDate: row.due_date,
      status: row.status,
      daysUntilDue: row.days_until_due === null ? null : Number(row.days_until_due),
      remindersSent: stagesByInvoice.get(row.invoice_id) || [],
    })
  }

  return [...byTenant.values()]
}
