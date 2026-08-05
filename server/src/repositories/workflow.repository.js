import { db } from '../config/database.js'
import { refreshUnitAvailability } from './rental.repository.js'
import { listIntegrations } from './settings.repository.js'
import { sendSms } from '../integrations/africastalking.client.js'
import { sendEmail } from '../integrations/smtp.client.js'

function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

function numberValue(value) {
  return value === null || value === undefined ? 0 : Number(value)
}

function nullable(value) {
  return value === '' || value === undefined ? null : value
}

function numericId(value) {
  if (value === '' || value === undefined || value === null) return null
  const stringValue = String(value)
  const parsed = Number(stringValue.includes(' - ') ? stringValue.split(' - ')[0] : stringValue)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function stringId(value) {
  if (!value) return null
  const stringValue = String(value)
  return stringValue.includes(' - ') ? stringValue.split(' - ')[0] : stringValue
}

function dateRange(periodStart, periodEnd) {
  const today = new Date()
  const start = periodStart || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  const end = periodEnd || new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10)
  return { start, end }
}

function managementFee(owner, rentalIncome) {
  if (owner.management_fee_type === 'Flat') return numberValue(owner.management_fee_value)
  return rentalIncome * (numberValue(owner.management_fee_value) / 100)
}

function mapStatement(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    owner: row.owner_name,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    rentalIncome: numberValue(row.rental_income),
    otherIncome: numberValue(row.other_income),
    expenses: numberValue(row.expenses),
    managementFees: numberValue(row.management_fees),
    payoutAmount: numberValue(row.payout_amount),
    status: row.status,
    generatedAt: row.generated_at,
  }
}

function mapPayout(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    owner: row.owner_name,
    statementId: row.statement_id,
    amount: numberValue(row.amount),
    payoutDate: row.payout_date,
    channel: row.channel,
    referenceNumber: row.reference_number,
    status: row.status,
    notes: row.notes,
  }
}

export async function generateOwnerStatement(organizationId, { ownerId, ownerName, ownerEmail, periodStart, periodEnd }, userId) {
  let ownerNumericId = numericId(ownerId)
  const { start, end } = dateRange(periodStart, periodEnd)
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  let [ownerRows] = await db.execute(
    `SELECT * FROM owners WHERE id = ? ${orgClause} LIMIT 1`,
    organizationId != null ? [ownerNumericId, organizationId] : [ownerNumericId],
  )
  if (!ownerRows[0] && (ownerName || ownerEmail)) {
    const params = []
    const where = []
    if (ownerName) {
      where.push('full_name = ?')
      params.push(ownerName)
    }
    if (ownerEmail) {
      where.push('email = ?')
      params.push(ownerEmail)
    }
    if (organizationId != null) {
      params.push(organizationId)
      ;[ownerRows] = await db.execute(`SELECT * FROM owners WHERE (${where.join(' OR ')}) AND organization_id = ? LIMIT 1`, params)
    } else {
      ;[ownerRows] = await db.execute(`SELECT * FROM owners WHERE ${where.join(' OR ')} LIMIT 1`, params)
    }
    ownerNumericId = ownerRows[0]?.id || ownerNumericId
  }
  if (!ownerRows[0] && !ownerNumericId) return null
  const [[incomeRows], [expenseRows]] = await Promise.all([
    db.execute(
      `SELECT COALESCE(SUM(pay.amount), 0) AS rental_income
       FROM payments pay
       JOIN invoices i ON i.id = pay.invoice_id
       JOIN leases l ON l.id = i.lease_id
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = u.property_id
       WHERE p.owner_id = ? AND pay.status = 'Completed' AND DATE(pay.paid_at) BETWEEN ? AND ?`,
      [ownerNumericId, start, end],
    ),
    db.execute(
      `SELECT COALESCE(SUM(e.amount), 0) AS expenses
       FROM expenses e
       JOIN properties p ON p.id = e.property_id
       WHERE p.owner_id = ? AND e.expense_date BETWEEN ? AND ?`,
      [ownerNumericId, start, end],
    ),
  ])
  const rentalIncome = numberValue(incomeRows[0]?.rental_income)
  const expenses = numberValue(expenseRows[0]?.expenses)
  const fee = ownerRows[0] ? managementFee(ownerRows[0], rentalIncome) : 0
  const payoutAmount = Math.max(rentalIncome - expenses - fee, 0)

  await db.execute(
    `INSERT INTO owner_statements
      (organization_id, owner_id, period_start, period_end, rental_income, other_income, expenses, management_fees,
       payout_amount, status, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, 'Draft', ?)
     ON DUPLICATE KEY UPDATE
       rental_income = VALUES(rental_income),
       expenses = VALUES(expenses),
       management_fees = VALUES(management_fees),
       payout_amount = VALUES(payout_amount),
       status = IF(status = 'Paid', status, 'Draft'),
       generated_at = CURRENT_TIMESTAMP`,
    [organizationId, ownerNumericId, start, end, rentalIncome, expenses, fee, payoutAmount, userId || null],
  )
  const [rows] = await db.execute(
    `SELECT os.*, o.full_name AS owner_name
     FROM owner_statements os
     JOIN owners o ON o.id = os.owner_id
     WHERE os.owner_id = ? AND os.period_start = ? AND os.period_end = ?
     LIMIT 1`,
    [ownerNumericId, start, end],
  )
  return rows[0] ? mapStatement(rows[0]) : null
}

export async function listOwnerStatements(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('os.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.ownerId) {
    where.push('os.owner_id = ?')
    params.push(numericId(filters.ownerId))
  }
  const [rows] = await db.execute(
    `SELECT os.*, o.full_name AS owner_name
     FROM owner_statements os
     JOIN owners o ON o.id = os.owner_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY os.period_end DESC, os.id DESC`,
    params,
  )
  return rows.map(mapStatement)
}

// Read-only, all-owners-at-once view of the same rentalIncome - expenses - managementFee
// formula generateOwnerStatement uses - but without writing a Draft statement row, since
// this backs a passive summary panel (Payments page) that loads every time someone views
// it, not an explicit "generate a statement" action.
export async function getOwnerPayoutSnapshot(organizationId, { periodStart, periodEnd } = {}) {
  const { start, end } = dateRange(periodStart, periodEnd)
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [owners] = await db.execute(
    `SELECT * FROM owners WHERE is_active = 1 ${orgClause} ORDER BY full_name`,
    organizationId != null ? [organizationId] : [],
  )
  if (!owners.length) return []

  const ownerIds = owners.map((owner) => owner.id)
  const placeholders = ownerIds.map(() => '?').join(', ')

  const [incomeRows] = await db.execute(
    `SELECT p.owner_id, COALESCE(SUM(pay.amount), 0) AS rental_income
     FROM payments pay
     JOIN invoices i ON i.id = pay.invoice_id
     JOIN leases l ON l.id = i.lease_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     WHERE p.owner_id IN (${placeholders}) AND pay.status = 'Completed' AND DATE(pay.paid_at) BETWEEN ? AND ?
     GROUP BY p.owner_id`,
    [...ownerIds, start, end],
  )
  const [expenseRows] = await db.execute(
    `SELECT p.owner_id, COALESCE(SUM(e.amount), 0) AS expenses
     FROM expenses e
     JOIN properties p ON p.id = e.property_id
     WHERE p.owner_id IN (${placeholders}) AND e.expense_date BETWEEN ? AND ?
     GROUP BY p.owner_id`,
    [...ownerIds, start, end],
  )
  const incomeByOwner = new Map(incomeRows.map((row) => [row.owner_id, numberValue(row.rental_income)]))
  const expensesByOwner = new Map(expenseRows.map((row) => [row.owner_id, numberValue(row.expenses)]))

  return owners.map((owner) => {
    const rentalIncome = incomeByOwner.get(owner.id) || 0
    const expenses = expensesByOwner.get(owner.id) || 0
    const fee = managementFee(owner, rentalIncome)
    return {
      ownerId: owner.id,
      owner: owner.full_name,
      periodStart: start,
      periodEnd: end,
      rentalIncome,
      expenses,
      managementFee: fee,
      payoutAmount: Math.max(rentalIncome - expenses - fee, 0),
    }
  })
}

export async function createOwnerPayout(organizationId, payload, userId) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const ownerId = numericId(payload.ownerId)
    const statementId = numericId(payload.statementId)
    const amount = numberValue(payload.amount)
    if (!statementId) throw Object.assign(new Error('A statement is required for an owner payout.'), { status: 400 })
    if (amount <= 0) throw Object.assign(new Error('Payout amount must be greater than zero.'), { status: 400 })
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [statementRows] = await connection.execute(
      `SELECT owner_id, payout_amount FROM owner_statements WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [statementId, organizationId] : [statementId],
    )
    if (!statementRows[0]) throw Object.assign(new Error('Owner statement not found.'), { status: 404 })
    if (Number(statementRows[0].owner_id) !== ownerId) {
      throw Object.assign(new Error('The payout owner must match the statement owner.'), { status: 400 })
    }
    const [allocatedRows] = await connection.execute(
      `SELECT COALESCE(SUM(amount), 0) AS allocated
       FROM owner_payouts WHERE statement_id = ? AND status NOT IN ('Failed', 'Cancelled')`,
      [statementId],
    )
    const remaining = numberValue(statementRows[0].payout_amount) - numberValue(allocatedRows[0].allocated)
    if (amount - remaining > 0.005) {
      throw Object.assign(new Error(`Payout exceeds the remaining statement balance of ${Math.max(remaining, 0).toFixed(2)}.`), { status: 409 })
    }
    const status = payload.status || 'Pending'
    const [result] = await connection.execute(
      `INSERT INTO owner_payouts
        (organization_id, owner_id, statement_id, amount, payout_date, channel, reference_number, status, notes, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organizationId, ownerId, statementId, amount, payload.payoutDate, payload.channel || 'BankTransfer', nullable(payload.referenceNumber), status, nullable(payload.notes), userId || null],
    )
    const [paidRows] = await connection.execute(
      `SELECT COALESCE(SUM(amount), 0) AS paid FROM owner_payouts WHERE statement_id = ? AND status = 'Paid'`,
      [statementId],
    )
    const paid = numberValue(paidRows[0].paid)
    const statementStatus = paid + 0.005 >= numberValue(statementRows[0].payout_amount)
      ? 'Paid'
      : (['Approved', 'Paid'].includes(status) ? 'Approved' : 'Draft')
    await connection.execute('UPDATE owner_statements SET status = ? WHERE id = ?', [statementStatus, statementId])
    await connection.commit()
    const payouts = await listOwnerPayouts(organizationId)
    return payouts.find((payout) => payout.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function listOwnerPayouts(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('op.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.ownerId) {
    where.push('op.owner_id = ?')
    params.push(numericId(filters.ownerId))
  }
  const [rows] = await db.execute(
    `SELECT op.*, o.full_name AS owner_name
     FROM owner_payouts op
     JOIN owners o ON o.id = op.owner_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY op.payout_date DESC, op.id DESC`,
    params,
  )
  return rows.map(mapPayout)
}

export async function listVendors(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(`SELECT * FROM vendors ${where} ORDER BY is_active DESC, name`, params)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    serviceCategory: row.service_category,
    phone: row.phone,
    email: row.email,
    kraPin: row.kra_pin,
    performanceRating: row.performance_rating,
    isActive: Boolean(row.is_active),
  }))
}

// The form sends this as the string 'Active'/'Inactive' (a select, not a checkbox); only
// an explicit boolean `false` or the string 'Inactive' should turn a vendor off.
function vendorIsActive(value) {
  return value !== false && value !== 'Inactive' ? 1 : 0
}

export async function createVendor(organizationId, payload) {
  const [result] = await db.execute(
    `INSERT INTO vendors (organization_id, name, service_category, phone, email, kra_pin, performance_rating, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, payload.name, payload.serviceCategory, nullable(payload.phone), nullable(payload.email), nullable(payload.kraPin), payload.performanceRating || null, vendorIsActive(payload.isActive)],
  )
  return (await listVendors(organizationId)).find((vendor) => vendor.id === result.insertId)
}

export async function updateVendor(organizationId, id, payload) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    payload.name, payload.serviceCategory, nullable(payload.phone), nullable(payload.email),
    nullable(payload.kraPin), payload.performanceRating || null, vendorIsActive(payload.isActive), id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE vendors SET name = ?, service_category = ?, phone = ?, email = ?, kra_pin = ?, performance_rating = ?, is_active = ?
     WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  return (await listVendors(organizationId)).find((vendor) => vendor.id === Number(id))
}

// work_orders.vendor_id and expenses.vendor_id are ON DELETE SET NULL (not RESTRICT), so the
// database alone won't stop a delete here - it would silently detach the vendor from its own
// job/expense history instead. Only work_order_quotes/vendor_bills actually RESTRICT. Check
// all four explicitly so "has job history" is blocked consistently, matching the "keep
// history, don't erase it" rule already used for units/properties.
export async function deleteVendor(organizationId, id) {
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const orgParams = organizationId != null ? [id, organizationId] : [id]
  const [[{ total }]] = await db.execute(
    `SELECT (
       (SELECT COUNT(*) FROM work_orders WHERE vendor_id = ? ${orgClause}) +
       (SELECT COUNT(*) FROM vendor_bills WHERE vendor_id = ? ${orgClause}) +
       (SELECT COUNT(*) FROM work_order_quotes WHERE vendor_id = ? ${orgClause}) +
       (SELECT COUNT(*) FROM expenses WHERE vendor_id = ? ${orgClause})
     ) AS total`,
    [...orgParams, ...orgParams, ...orgParams, ...orgParams],
  )
  if (total > 0) throw Object.assign(new Error('This vendor has job, bill, quote, or expense history on file.'), { code: 'ER_ROW_IS_REFERENCED_2' })

  const [result] = await db.execute(`DELETE FROM vendors WHERE id = ? ${orgClause}`, orgParams)
  return result.affectedRows > 0
}

export async function listWorkOrderQuotes(organizationId) {
  const where = organizationId != null ? 'WHERE q.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT q.*, v.name AS vendor_name, mr.category,
      CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS approved_by
     FROM work_order_quotes q
     JOIN vendors v ON v.id = q.vendor_id
     JOIN maintenance_requests mr ON mr.id = q.maintenance_request_id
     JOIN units u ON u.id = mr.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN users usr ON usr.id = q.approved_by_user_id
     ${where}
     ORDER BY q.created_at DESC, q.id DESC`,
    params,
  )
  return rows.map((row) => ({
    id: row.id,
    maintenanceRequestId: row.maintenance_request_id,
    category: row.category,
    unit: row.unit_label,
    vendorId: row.vendor_id,
    vendor: row.vendor_name,
    amount: numberValue(row.amount),
    submittedAt: row.submitted_at,
    validUntil: row.valid_until,
    status: row.status,
    approvedByUserId: row.approved_by_user_id,
    approvedBy: row.approved_by,
    notes: row.notes,
  }))
}

export async function createWorkOrderQuote(organizationId, payload, userId) {
  const status = payload.status || 'Submitted'
  const [result] = await db.execute(
    `INSERT INTO work_order_quotes
      (organization_id, maintenance_request_id, vendor_id, amount, submitted_at, valid_until, status, notes, approved_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, numericId(payload.maintenanceRequestId), numericId(payload.vendorId), numberValue(payload.amount), payload.submittedAt, nullable(payload.validUntil), status, nullable(payload.notes), status === 'Approved' ? userId : null],
  )
  return (await listWorkOrderQuotes(organizationId)).find((quote) => quote.id === result.insertId)
}

export async function updateWorkOrderQuote(organizationId, id, payload, userId) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [rows] = await connection.execute(
      `SELECT * FROM work_order_quotes WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!rows[0]) {
      await connection.rollback()
      return null
    }
    if (rows[0].status !== 'Submitted') {
      throw Object.assign(new Error('Only submitted quotes can be edited or decided.'), { status: 409 })
    }
    const status = payload.status || 'Submitted'
    await connection.execute(
      `UPDATE work_order_quotes SET maintenance_request_id = ?, vendor_id = ?, amount = ?,
        submitted_at = ?, valid_until = ?, status = ?, notes = ?, approved_by_user_id = ?
       WHERE id = ?`,
      [numericId(payload.maintenanceRequestId), numericId(payload.vendorId), numberValue(payload.amount), payload.submittedAt, nullable(payload.validUntil), status, nullable(payload.notes), status === 'Approved' ? userId : null, id],
    )
    if (status === 'Approved') {
      await connection.execute(
        `UPDATE work_order_quotes SET status = 'Rejected'
         WHERE maintenance_request_id = ? AND id <> ? AND status = 'Submitted'`,
        [numericId(payload.maintenanceRequestId), id],
      )
    }
    await connection.commit()
    return (await listWorkOrderQuotes(organizationId)).find((quote) => quote.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function deleteWorkOrderQuote(organizationId, id) {
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [rows] = await db.execute(
    `SELECT status FROM work_order_quotes WHERE id = ? ${orgClause} LIMIT 1`,
    organizationId != null ? [id, organizationId] : [id],
  )
  if (!rows[0]) return false
  if (rows[0].status !== 'Rejected') {
    throw Object.assign(new Error('Only rejected quotes can be deleted.'), { status: 409 })
  }
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM work_order_quotes WHERE id = ? ${orgClause}`, params)
  return result.affectedRows > 0
}

export async function listWorkOrders(organizationId) {
  const where = organizationId != null ? 'WHERE wo.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT wo.*, mr.category, v.name AS vendor_name, usr.full_name AS assigned_user,
      completed.full_name AS completed_by, inspected.full_name AS inspected_by,
      CONCAT(p.title, ' ', u.unit_number) AS unit_label
     FROM work_orders wo
     JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
     JOIN units u ON u.id = mr.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN vendors v ON v.id = wo.vendor_id
     LEFT JOIN users usr ON usr.id = wo.assigned_user_id
     LEFT JOIN users completed ON completed.id = wo.completed_by_user_id
     LEFT JOIN users inspected ON inspected.id = wo.inspected_by_user_id
     ${where}
     ORDER BY wo.updated_at DESC`,
    params,
  )
  return rows.map((row) => ({
    id: row.id,
    maintenanceRequestId: row.maintenance_request_id,
    category: row.category,
    unit: row.unit_label,
    vendorId: row.vendor_id,
    vendor: row.vendor_name,
    assignedUserId: row.assigned_user_id,
    assignedUser: row.assigned_user,
    scheduledFor: row.scheduled_for,
    completedAt: row.completed_at,
    costAmount: numberValue(row.cost_amount),
    approvedCost: numberValue(row.approved_cost),
    quoteId: row.quote_id,
    completedByUserId: row.completed_by_user_id,
    completedBy: row.completed_by,
    inspectedByUserId: row.inspected_by_user_id,
    inspectedBy: row.inspected_by,
    status: row.status,
    notes: row.notes,
  }))
}

export async function createWorkOrder(organizationId, payload) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const requestId = numericId(payload.maintenanceRequestId)
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [requestRows] = await connection.execute(
      `SELECT unit_id FROM maintenance_requests WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [requestId, organizationId] : [requestId],
    )
    if (!requestRows[0]) throw Object.assign(new Error('Maintenance request not found.'), { status: 404 })
    const status = payload.status || 'Open'
    const quoteId = numericId(payload.quoteId)
    let vendorId = numericId(payload.vendorId)
    let approvedCost = payload.approvedCost || null
    if (quoteId) {
      const [quoteRows] = await connection.execute('SELECT vendor_id, amount, status FROM work_order_quotes WHERE id = ? FOR UPDATE', [quoteId])
      if (!quoteRows[0]) throw Object.assign(new Error('Approved quote not found.'), { status: 404 })
      if (quoteRows[0].status !== 'Approved') throw Object.assign(new Error('The selected quote must be approved.'), { status: 409 })
      vendorId = quoteRows[0].vendor_id
      approvedCost = quoteRows[0].amount
    }
    const [result] = await connection.execute(
      `INSERT INTO work_orders
        (organization_id, maintenance_request_id, quote_id, vendor_id, assigned_user_id, completed_by_user_id,
         inspected_by_user_id, scheduled_for, completed_at, cost_amount, approved_cost, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organizationId, requestId, quoteId, vendorId, stringId(payload.assignedUserId), stringId(payload.completedByUserId), stringId(payload.inspectedByUserId), nullable(payload.scheduledFor), status === 'Completed' ? (payload.completedAt || new Date()) : nullable(payload.completedAt), payload.costAmount || null, approvedCost, status, nullable(payload.notes)],
    )
    await syncMaintenanceState(requestId, requestRows[0].unit_id, status, connection)
    await connection.commit()
    return (await listWorkOrders(organizationId)).find((workOrder) => workOrder.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

async function syncMaintenanceState(requestId, unitId, workOrderStatus, connection) {
  const requestStatus = workOrderStatus === 'Completed'
    ? 'Closed'
    : (['Assigned', 'InProgress'].includes(workOrderStatus) ? 'InProgress' : 'Reviewed')
  await connection.execute('UPDATE maintenance_requests SET status = ? WHERE id = ?', [requestStatus, requestId])
  // refreshUnitAvailability re-derives availability from live work-order/lease/reservation
  // state itself (rental.repository.js) - single source of truth shared with the rental and
  // sales flows, rather than a second, lease-only-aware copy of the same logic here.
  await refreshUnitAvailability(unitId, connection)
}

export async function updateWorkOrder(organizationId, id, payload) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND wo.organization_id = ?' : ''
    const [rows] = await connection.execute(
      `SELECT wo.*, mr.unit_id FROM work_orders wo
       JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
       WHERE wo.id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!rows[0]) {
      await connection.rollback()
      return null
    }
    const current = rows[0]
    const status = payload.status || current.status
    await connection.execute(
      `UPDATE work_orders SET vendor_id = ?, assigned_user_id = ?, completed_by_user_id = ?,
        inspected_by_user_id = ?, scheduled_for = ?, completed_at = ?, cost_amount = ?, approved_cost = ?,
        status = ?, notes = ? WHERE id = ?`,
      [numericId(payload.vendorId) ?? current.vendor_id, stringId(payload.assignedUserId) ?? current.assigned_user_id, stringId(payload.completedByUserId) ?? current.completed_by_user_id, stringId(payload.inspectedByUserId) ?? current.inspected_by_user_id, nullable(payload.scheduledFor) ?? current.scheduled_for, status === 'Completed' ? (payload.completedAt || current.completed_at || new Date()) : nullable(payload.completedAt), payload.costAmount ?? current.cost_amount, payload.approvedCost ?? current.approved_cost, status, nullable(payload.notes) ?? current.notes, id],
    )
    await syncMaintenanceState(current.maintenance_request_id, current.unit_id, status, connection)
    await connection.commit()
    return (await listWorkOrders(organizationId)).find((workOrder) => workOrder.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

async function removeGeneratedJournal(organizationId, reference, connection) {
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [rows] = await connection.execute(
    `SELECT id FROM journal_batches WHERE reference_number = ? ${orgClause} FOR UPDATE`,
    organizationId != null ? [reference, organizationId] : [reference],
  )
  if (!rows[0]) return
  await connection.execute('DELETE FROM ledger_transactions WHERE journal_batch_id = ?', [rows[0].id])
  await connection.execute('DELETE FROM journal_batches WHERE id = ?', [rows[0].id])
}

async function createGeneratedJournal(organizationId, { reference, entryDate, memo, propertyId, sourceType, sourceId, userId, debitAccount, creditAccount, amount }, connection) {
  await removeGeneratedJournal(organizationId, reference, connection)
  const [batch] = await connection.execute(
    `INSERT INTO journal_batches
      (organization_id, reference_number, entry_date, memo, property_id, source_type, source_id, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, reference, entryDate, memo, propertyId, sourceType, sourceId, userId || null],
  )
  await connection.execute(
    `INSERT INTO ledger_transactions
      (organization_id, journal_batch_id, entry_date, account_code, debit_amount, credit_amount, property_id, source_type, source_id, memo)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    [organizationId, batch.insertId, entryDate, debitAccount, amount, propertyId, sourceType, sourceId, memo],
  )
  await connection.execute(
    `INSERT INTO ledger_transactions
      (organization_id, journal_batch_id, entry_date, account_code, debit_amount, credit_amount, property_id, source_type, source_id, memo)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [organizationId, batch.insertId, entryDate, creditAccount, amount, propertyId, sourceType, sourceId, memo],
  )
}

export async function listVendorBills(organizationId) {
  const where = organizationId != null ? 'WHERE vb.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT vb.*, v.name AS vendor_name, p.title AS property_name,
      CONCAT(p.title, ' ', u.unit_number) AS unit_label, approver.full_name AS approved_by
     FROM vendor_bills vb
     JOIN vendors v ON v.id = vb.vendor_id
     JOIN properties p ON p.id = vb.property_id
     JOIN work_orders wo ON wo.id = vb.work_order_id
     JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
     JOIN units u ON u.id = mr.unit_id
     LEFT JOIN users approver ON approver.id = vb.approved_by_user_id
     ${where}
     ORDER BY vb.created_at DESC, vb.id DESC`,
    params,
  )
  return rows.map((row) => ({
    id: row.id, workOrderId: row.work_order_id, vendorId: row.vendor_id, vendor: row.vendor_name,
    propertyId: row.property_id, property: row.property_name, unit: row.unit_label,
    invoiceNumber: row.invoice_number, invoiceDate: row.invoice_date, dueDate: row.due_date,
    amount: numberValue(row.amount), paidAmount: numberValue(row.paid_amount),
    balance: Math.max(numberValue(row.amount) - numberValue(row.paid_amount), 0),
    status: row.status, approvedByUserId: row.approved_by_user_id, approvedBy: row.approved_by, notes: row.notes,
  }))
}

async function syncVendorBillFinancials(organizationId, billId, connection) {
  const [rows] = await connection.execute('SELECT * FROM vendor_bills WHERE id = ? FOR UPDATE', [billId])
  const bill = rows[0]
  if (!bill) return
  const reference = `JRN-VBILL-${billId}`
  if (!['Approved', 'PartiallyPaid', 'Paid'].includes(bill.status)) {
    await connection.execute('DELETE FROM expenses WHERE vendor_bill_id = ?', [billId])
    await removeGeneratedJournal(organizationId, reference, connection)
    return
  }
  await connection.execute(
    `INSERT INTO expenses
      (organization_id, property_id, category, amount, vendor_id, work_order_id, vendor_bill_id, expense_date, description, approved_by_user_id)
     VALUES (?, ?, 'Maintenance', ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE amount = VALUES(amount), expense_date = VALUES(expense_date),
       description = VALUES(description), approved_by_user_id = VALUES(approved_by_user_id)`,
    [organizationId, bill.property_id, bill.amount, bill.vendor_id, bill.work_order_id, bill.id, bill.invoice_date, `Vendor bill ${bill.invoice_number}`, bill.approved_by_user_id],
  )
  await createGeneratedJournal(organizationId, {
    reference, entryDate: bill.invoice_date, memo: `Maintenance vendor bill ${bill.invoice_number}`,
    propertyId: bill.property_id, sourceType: 'Expense', sourceId: `VBILL-${bill.id}`,
    userId: bill.approved_by_user_id, debitAccount: '5000', creditAccount: '2100', amount: bill.amount,
  }, connection)
}

export async function createVendorBill(organizationId, payload, userId) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const workOrderId = numericId(payload.workOrderId)
    const orgClause = organizationId != null ? 'AND wo.organization_id = ?' : ''
    const [workRows] = await connection.execute(
      `SELECT wo.vendor_id, wo.status, u.property_id FROM work_orders wo
       JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
       JOIN units u ON u.id = mr.unit_id WHERE wo.id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [workOrderId, organizationId] : [workOrderId],
    )
    if (!workRows[0]) throw Object.assign(new Error('Work order not found.'), { status: 404 })
    if (workRows[0].status !== 'Completed') throw Object.assign(new Error('Only completed work can be billed.'), { status: 409 })
    const status = payload.status || 'Approved'
    const [result] = await connection.execute(
      `INSERT INTO vendor_bills
        (organization_id, work_order_id, vendor_id, property_id, invoice_number, invoice_date, due_date, amount,
         status, approved_by_user_id, notes, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organizationId, workOrderId, numericId(payload.vendorId) || workRows[0].vendor_id, workRows[0].property_id, payload.invoiceNumber, payload.invoiceDate, nullable(payload.dueDate), numberValue(payload.amount), status, status === 'Approved' ? userId : null, nullable(payload.notes), userId || null],
    )
    await syncVendorBillFinancials(organizationId, result.insertId, connection)
    await connection.commit()
    return (await listVendorBills(organizationId)).find((bill) => bill.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally { connection.release() }
}

export async function listVendorPayments(organizationId) {
  const where = organizationId != null ? 'WHERE vp.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT vp.*, vb.invoice_number, v.name AS vendor_name
     FROM vendor_payments vp JOIN vendor_bills vb ON vb.id = vp.vendor_bill_id
     JOIN vendors v ON v.id = vb.vendor_id ${where} ORDER BY vp.created_at DESC, vp.id DESC`,
    params,
  )
  return rows.map((row) => ({
    id: row.id, vendorBillId: row.vendor_bill_id, invoiceNumber: row.invoice_number, vendor: row.vendor_name,
    amount: numberValue(row.amount), channel: row.channel, referenceNumber: row.reference_number,
    status: row.status, paidAt: row.paid_at, recordedByUserId: row.recorded_by_user_id, notes: row.notes,
  }))
}

export async function createVendorPayment(organizationId, payload, userId) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const billId = numericId(payload.vendorBillId)
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [billRows] = await connection.execute(
      `SELECT * FROM vendor_bills WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [billId, organizationId] : [billId],
    )
    const bill = billRows[0]
    if (!bill || bill.status === 'Draft' || bill.status === 'Cancelled') throw Object.assign(new Error('An approved vendor bill is required.'), { status: 409 })
    const amount = numberValue(payload.amount)
    const [paidRows] = await connection.execute(`SELECT COALESCE(SUM(amount), 0) AS paid FROM vendor_payments WHERE vendor_bill_id = ? AND status = 'Completed'`, [billId])
    if (amount <= 0 || amount > numberValue(bill.amount) - numberValue(paidRows[0].paid) + 0.005) throw Object.assign(new Error('Vendor payment exceeds the outstanding bill balance.'), { status: 409 })
    const status = payload.status || 'Completed'
    const [result] = await connection.execute(
      `INSERT INTO vendor_payments
        (organization_id, vendor_bill_id, amount, channel, reference_number, status, paid_at, recorded_by_user_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organizationId, billId, amount, payload.channel, nullable(payload.referenceNumber), status, payload.paidAt || new Date(), userId || null, nullable(payload.notes)],
    )
    if (status === 'Completed') {
      await createGeneratedJournal(organizationId, {
        reference: `JRN-VPAY-${result.insertId}`, entryDate: payload.paidAt || new Date(),
        memo: `Vendor payment ${payload.referenceNumber || result.insertId} for ${bill.invoice_number}`,
        propertyId: bill.property_id, sourceType: 'Payment', sourceId: `VPAY-${result.insertId}`,
        userId, debitAccount: '2100', creditAccount: payload.channel === 'Cash' ? '1000' : '1100', amount,
      }, connection)
    }
    const [totals] = await connection.execute(`SELECT COALESCE(SUM(amount), 0) AS paid FROM vendor_payments WHERE vendor_bill_id = ? AND status = 'Completed'`, [billId])
    const paid = numberValue(totals[0].paid)
    const billStatus = paid + 0.005 >= numberValue(bill.amount) ? 'Paid' : (paid > 0 ? 'PartiallyPaid' : 'Approved')
    await connection.execute('UPDATE vendor_bills SET paid_amount = ?, status = ? WHERE id = ?', [paid, billStatus, billId])
    await connection.commit()
    return (await listVendorPayments(organizationId)).find((payment) => payment.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally { connection.release() }
}

export async function listSalesWorkflow(organizationId) {
  const leadsWhere = organizationId != null ? 'WHERE sl.organization_id = ?' : ''
  const reservationsWhere = organizationId != null ? 'WHERE sr.organization_id = ?' : ''
  const salesWhere = organizationId != null ? 'WHERE s.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [[leads], [reservations], [sales]] = await Promise.all([
    db.execute(
      `SELECT sl.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS assigned_agent
       FROM sales_leads sl
       LEFT JOIN units u ON u.id = sl.preferred_unit_id
       LEFT JOIN properties p ON p.id = u.property_id
       LEFT JOIN users usr ON usr.id = sl.assigned_user_id
       ${leadsWhere}
       ORDER BY sl.updated_at DESC`,
      params,
    ),
    db.execute(
      `SELECT sr.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, sl.full_name AS lead_name
       FROM sales_reservations sr
       JOIN units u ON u.id = sr.unit_id
       JOIN properties p ON p.id = u.property_id
       LEFT JOIN sales_leads sl ON sl.id = sr.lead_id
       ${reservationsWhere}
       ORDER BY sr.updated_at DESC`,
      params,
    ),
    db.execute(
      `SELECT s.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS agent_name
       FROM sales s
       JOIN units u ON u.id = s.unit_id
       JOIN properties p ON p.id = u.property_id
       LEFT JOIN users usr ON usr.id = s.agent_user_id
       ${salesWhere}
       ORDER BY s.updated_at DESC`,
      params,
    ),
  ])
  return {
    leads: leads.length,
    reservations: reservations.length,
    sales: sales.length,
    data: [
      ...leads.map((row) => ({
        id: `lead-${row.id}`,
        recordType: 'Lead',
        name: row.full_name,
        detail: row.unit_label || row.source,
        status: row.stage,
        amount: numberValue(row.budget_amount),
        createdAt: row.created_at,
      })),
      ...reservations.map((row) => ({
        id: `reservation-${row.id}`,
        recordType: 'Reservation',
        name: row.lead_name || `Reservation ${row.id}`,
        detail: row.unit_label,
        status: row.status,
        amount: numberValue(row.reservation_amount),
        createdAt: row.created_at,
      })),
      ...sales.map((row) => ({
        id: `sale-${row.id}`,
        recordType: 'Sale',
        name: row.buyer_name,
        detail: row.unit_label,
        status: row.status,
        amount: numberValue(row.sale_amount),
        createdAt: row.created_at,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
  }
}

export async function getTrialBalance(organizationId) {
  const orgClause = organizationId != null ? 'AND ca.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT ca.code, ca.name, ca.account_type,
      COALESCE(SUM(lt.debit_amount), 0) AS debit,
      COALESCE(SUM(lt.credit_amount), 0) AS credit
     FROM chart_accounts ca
     LEFT JOIN ledger_transactions lt ON lt.account_code = ca.code AND lt.organization_id = ca.organization_id
     WHERE ca.is_active = 1 ${orgClause}
     GROUP BY ca.id
     ORDER BY ca.code`,
    params,
  )
  const data = rows.map((row) => ({
    code: row.code,
    name: row.name,
    accountType: row.account_type,
    debit: numberValue(row.debit),
    credit: numberValue(row.credit),
  }))
  return {
    data,
    totalDebit: data.reduce((sum, row) => sum + row.debit, 0),
    totalCredit: data.reduce((sum, row) => sum + row.credit, 0),
  }
}

export async function generateReport(organizationId, { reportType, propertyId, ownerId, periodStart, periodEnd }) {
  const { start, end } = dateRange(periodStart, periodEnd)
  const orgClause = organizationId != null ? 'AND p.organization_id = ?' : ''
  const orgParam = organizationId != null ? [organizationId] : []

  if (/occupancy/i.test(reportType || '')) {
    const [rows] = await db.execute(
      `SELECT p.title AS property, COUNT(u.id) AS units,
        SUM(CASE WHEN u.availability_status = 'Occupied' THEN 1 ELSE 0 END) AS occupied,
        SUM(CASE WHEN u.availability_status = 'Vacant' THEN 1 ELSE 0 END) AS vacant
       FROM properties p
       LEFT JOIN units u ON u.property_id = p.id AND u.is_active = 1
       WHERE (? IS NULL OR p.id = ?) AND (? IS NULL OR p.owner_id = ?) ${orgClause}
       GROUP BY p.id
       ORDER BY p.title`,
      [stringId(propertyId), stringId(propertyId), numericId(ownerId), numericId(ownerId), ...orgParam],
    )
    return { reportType, periodStart: start, periodEnd: end, data: rows }
  }

  if (/maintenance/i.test(reportType || '')) {
    const [rows] = await db.execute(
      `SELECT p.title AS property, mr.status, mr.priority, COUNT(*) AS requests,
        COALESCE(SUM(wo.cost_amount), 0) AS cost
       FROM maintenance_requests mr
       JOIN units u ON u.id = mr.unit_id
       JOIN properties p ON p.id = u.property_id
       LEFT JOIN work_orders wo ON wo.maintenance_request_id = mr.id
       WHERE DATE(mr.created_at) BETWEEN ? AND ? ${orgClause}
       GROUP BY p.id, mr.status, mr.priority
       ORDER BY p.title`,
      [start, end, ...orgParam],
    )
    return { reportType, periodStart: start, periodEnd: end, data: rows }
  }

  const [rows] = await db.execute(
    `SELECT p.title AS property,
      COALESCE(SUM(i.amount_due), 0) AS billed,
      COALESCE(SUM(i.amount_paid), 0) AS collected,
      COALESCE(SUM(GREATEST(i.amount_due - i.amount_paid, 0)), 0) AS outstanding
     FROM invoices i
     JOIN leases l ON l.id = i.lease_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     WHERE i.period_start >= ? AND i.period_end <= ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR p.owner_id = ?) ${orgClause}
     GROUP BY p.id
     ORDER BY p.title`,
    [start, end, stringId(propertyId), stringId(propertyId), numericId(ownerId), numericId(ownerId), ...orgParam],
  )
  return { reportType: reportType || 'Rental income', periodStart: start, periodEnd: end, data: rows }
}

export async function listNotifications(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT * FROM notifications ${where} ORDER BY created_at DESC LIMIT 100`,
    params,
  )
  return rows.map((row) => ({
    id: row.id,
    recipientType: row.recipient_type,
    recipientId: row.recipient_id,
    channel: row.channel,
    templateKey: row.template_key,
    status: row.status,
    sentAt: row.sent_at,
  }))
}

export async function createNotification(organizationId, payload) {
  const [result] = await db.execute(
    `INSERT INTO notifications (organization_id, recipient_type, recipient_id, channel, template_key, status, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, payload.recipientType, String(payload.recipientId), payload.channel || 'Email', payload.templateKey, payload.status || 'Pending', nullable(payload.sentAt)],
  )
  return (await listNotifications(organizationId)).find((notification) => notification.id === result.insertId)
}

// A one-off message the owner writes and sends themselves, right now, instead of waiting on
// the scheduled reminder templates - e.g. a manual nudge with context the templates don't
// cover. Reuses the same SMS/Email integrations and the same notifications log as the
// automatic sweep, just outside its stage/idempotency machinery since it isn't a recurring
// reminder.
export async function sendManualNotification(organizationId, { tenantId, channel, subject, body }) {
  const [tenantRows] = await db.execute(
    'SELECT id, full_name, phone, email FROM tenants WHERE id = ? AND organization_id = ? LIMIT 1',
    [tenantId, organizationId],
  )
  const tenant = tenantRows[0]
  if (!tenant) throw httpError(404, 'Tenant not found.')

  const integrations = await listIntegrations(organizationId)
  const smsIntegration = integrations.find((row) => row.providerKey === 'africastalking')
  const emailIntegration = integrations.find((row) => row.providerKey === 'smtp')

  const attempts = []
  if ((channel === 'SMS' || channel === 'Both') && smsIntegration?.isEnabled && tenant.phone) {
    const values = smsIntegration.configValues || {}
    attempts.push(await sendSms({ username: values.username, apiKey: values.apiKey, senderId: values.senderId }, tenant.phone, body))
  }
  if ((channel === 'Email' || channel === 'Both') && emailIntegration?.isEnabled && tenant.email) {
    attempts.push(await sendEmail(emailIntegration.configValues || {}, tenant.email, subject || 'Message from your property manager', body))
  }

  if (!attempts.length) throw httpError(400, 'This tenant has no contact info on file for the chosen channel, or that channel isn’t configured yet.')
  const succeeded = attempts.some((attempt) => attempt.status === 'Sent')
  if (!succeeded) throw httpError(502, attempts[0]?.error || 'The message could not be sent.')

  return createNotification(organizationId, {
    recipientType: 'Tenant',
    recipientId: tenant.id,
    channel,
    templateKey: 'manual',
    status: 'Sent',
    sentAt: new Date(),
  })
}
