import { db } from '../config/database.js'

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

function mapSalesLead(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    source: row.source,
    unitId: row.preferred_unit_id,
    unitLabel: row.unit_label,
    budget: numberValue(row.budget_amount),
    stage: row.stage,
    assignedAgentId: row.assigned_user_id,
    assignedAgent: row.assigned_agent,
    notes: row.notes,
  }
}

export async function listSalesLeads() {
  const [rows] = await db.query(
    `SELECT sl.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS assigned_agent
     FROM sales_leads sl
     LEFT JOIN units u ON u.id = sl.preferred_unit_id
     LEFT JOIN properties p ON p.id = u.property_id
     LEFT JOIN users usr ON usr.id = sl.assigned_user_id
     ORDER BY sl.created_at DESC, sl.id DESC`,
  )
  return rows.map(mapSalesLead)
}

export async function createSalesLead(payload) {
  const [result] = await db.execute(
    `INSERT INTO sales_leads
      (full_name, email, phone, source, preferred_unit_id, budget_amount, stage, assigned_user_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.fullName,
      nullable(payload.email),
      payload.phone,
      nullable(payload.source),
      numericId(payload.unitId),
      payload.budget || 0,
      payload.stage || 'New',
      stringId(payload.assignedAgentId),
      nullable(payload.notes),
    ],
  )
  return (await listSalesLeads()).find((row) => row.id === result.insertId)
}

export async function updateSalesLead(id, payload) {
  const [result] = await db.execute(
    `UPDATE sales_leads SET full_name = ?, email = ?, phone = ?, source = ?, preferred_unit_id = ?,
      budget_amount = ?, stage = ?, assigned_user_id = ?, notes = ?
     WHERE id = ?`,
    [
      payload.fullName,
      nullable(payload.email),
      payload.phone,
      nullable(payload.source),
      numericId(payload.unitId),
      payload.budget || 0,
      payload.stage || 'New',
      stringId(payload.assignedAgentId),
      nullable(payload.notes),
      id,
    ],
  )
  return result.affectedRows ? (await listSalesLeads()).find((row) => row.id === Number(id)) : null
}

export async function deleteSalesLead(id) {
  const [result] = await db.execute('DELETE FROM sales_leads WHERE id = ?', [id])
  return result.affectedRows > 0
}

function mapReservation(row) {
  return {
    id: row.id,
    leadId: row.lead_id,
    lead: row.lead_name,
    unitId: row.unit_id,
    unit: row.unit_label,
    reservationAmount: numberValue(row.reservation_amount),
    reservedUntil: row.reserved_until,
    status: row.status,
    createdByUserId: row.created_by_user_id,
  }
}

export async function listSalesReservations(connection = db) {
  const [rows] = await connection.query(
    `SELECT sr.*, sl.full_name AS lead_name, CONCAT(p.title, ' ', u.unit_number) AS unit_label
     FROM sales_reservations sr
     JOIN units u ON u.id = sr.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN sales_leads sl ON sl.id = sr.lead_id
     ORDER BY sr.created_at DESC, sr.id DESC`,
  )
  return rows.map(mapReservation)
}

export async function createSalesReservation(payload, userId) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const unitId = numericId(payload.unitId)
    const [unitRows] = await connection.execute(
      'SELECT availability_status, is_active FROM units WHERE id = ? FOR UPDATE',
      [unitId],
    )
    if (!unitRows[0]) throw Object.assign(new Error('Unit not found.'), { status: 404 })
    if (!unitRows[0].is_active || !['Vacant', 'Reserved'].includes(unitRows[0].availability_status)) {
      throw Object.assign(new Error('Only an active vacant unit can be reserved.'), { status: 409 })
    }
    const [activeRows] = await connection.execute(
      `SELECT id FROM sales_reservations
       WHERE unit_id = ? AND status = 'Active' AND reserved_until >= CURRENT_DATE LIMIT 1`,
      [unitId],
    )
    if (activeRows.length) throw Object.assign(new Error('This unit already has an active reservation.'), { status: 409 })
    const [result] = await connection.execute(
      `INSERT INTO sales_reservations
        (lead_id, unit_id, reservation_amount, reserved_until, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [numericId(payload.leadId), unitId, numberValue(payload.reservationAmount), payload.reservedUntil, payload.status || 'Active', userId || null],
    )
    if ((payload.status || 'Active') === 'Active') {
      await connection.execute(`UPDATE units SET availability_status = 'Reserved' WHERE id = ?`, [unitId])
    }
    await connection.commit()
    return (await listSalesReservations()).find((row) => row.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function updateSalesReservation(id, payload) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const [currentRows] = await connection.execute('SELECT unit_id FROM sales_reservations WHERE id = ? FOR UPDATE', [id])
    if (!currentRows[0]) {
      await connection.rollback()
      return null
    }
    const unitId = numericId(payload.unitId)
    await connection.execute(
      `UPDATE sales_reservations SET lead_id = ?, unit_id = ?, reservation_amount = ?, reserved_until = ?, status = ? WHERE id = ?`,
      [numericId(payload.leadId), unitId, numberValue(payload.reservationAmount), payload.reservedUntil, payload.status || 'Active', id],
    )
    await refreshUnitCommercialStatus(currentRows[0].unit_id, connection)
    await refreshUnitCommercialStatus(unitId, connection)
    await connection.commit()
    return (await listSalesReservations()).find((row) => row.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function deleteSalesReservation(id) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute('SELECT unit_id FROM sales_reservations WHERE id = ? FOR UPDATE', [id])
    if (!rows[0]) return false
    await connection.execute('DELETE FROM sales_reservations WHERE id = ?', [id])
    await refreshUnitCommercialStatus(rows[0].unit_id, connection)
    await connection.commit()
    return true
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

function mapSale(row) {
  return {
    id: row.id,
    reservationId: row.reservation_id,
    unitId: row.unit_id,
    unit: row.unit_label,
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email,
    buyerPhone: row.buyer_phone,
    saleAmount: numberValue(row.sale_amount),
    commissionAmount: numberValue(row.commission_amount),
    agentUserId: row.agent_user_id,
    agent: row.agent_name,
    status: row.status,
    closedAt: row.closed_at,
  }
}

export async function listSales(connection = db) {
  const [rows] = await connection.query(
    `SELECT s.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS agent_name
     FROM sales s
     JOIN units u ON u.id = s.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN users usr ON usr.id = s.agent_user_id
     ORDER BY s.created_at DESC, s.id DESC`,
  )
  return rows.map(mapSale)
}

async function refreshUnitCommercialStatus(unitId, connection) {
  if (!unitId) return
  const [[leaseRows], [reservationRows]] = await Promise.all([
    connection.execute(`SELECT id FROM leases WHERE unit_id = ? AND status IN ('Active', 'Renewed') LIMIT 1`, [unitId]),
    connection.execute(`SELECT id FROM sales_reservations WHERE unit_id = ? AND status = 'Active' AND reserved_until >= CURRENT_DATE LIMIT 1`, [unitId]),
  ])
  const status = leaseRows.length ? 'Occupied' : (reservationRows.length ? 'Reserved' : 'Vacant')
  await connection.execute('UPDATE units SET availability_status = ? WHERE id = ? AND is_active = 1', [status, unitId])
}

export async function createSale(payload) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const reservationId = numericId(payload.reservationId)
    let unitId = numericId(payload.unitId)
    if (reservationId) {
      const [rows] = await connection.execute('SELECT unit_id FROM sales_reservations WHERE id = ? FOR UPDATE', [reservationId])
      if (!rows[0]) throw Object.assign(new Error('Reservation not found.'), { status: 404 })
      unitId = rows[0].unit_id
    }
    const [result] = await connection.execute(
      `INSERT INTO sales
        (reservation_id, unit_id, buyer_name, buyer_email, buyer_phone, sale_amount,
         commission_amount, agent_user_id, status, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [reservationId, unitId, payload.buyerName, nullable(payload.buyerEmail), nullable(payload.buyerPhone), numberValue(payload.saleAmount), numberValue(payload.commissionAmount), stringId(payload.agentUserId), payload.status || 'Draft', payload.status === 'Completed' ? new Date() : nullable(payload.closedAt)],
    )
    if (reservationId) {
      await connection.execute(`UPDATE sales_reservations SET status = 'Converted' WHERE id = ?`, [reservationId])
    }
    if ((payload.status || 'Draft') === 'Completed') {
      await connection.execute('UPDATE units SET is_active = 0 WHERE id = ?', [unitId])
    } else {
      await connection.execute(`UPDATE units SET availability_status = 'Reserved' WHERE id = ?`, [unitId])
    }
    await connection.commit()
    return (await listSales()).find((row) => row.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function updateSale(id, payload) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute('SELECT unit_id FROM sales WHERE id = ? FOR UPDATE', [id])
    if (!rows[0]) {
      await connection.rollback()
      return null
    }
    const status = payload.status || 'Draft'
    await connection.execute(
      `UPDATE sales SET buyer_name = ?, buyer_email = ?, buyer_phone = ?, sale_amount = ?,
        commission_amount = ?, agent_user_id = ?, status = ?, closed_at = ? WHERE id = ?`,
      [payload.buyerName, nullable(payload.buyerEmail), nullable(payload.buyerPhone), numberValue(payload.saleAmount), numberValue(payload.commissionAmount), stringId(payload.agentUserId), status, status === 'Completed' ? (payload.closedAt || new Date()) : nullable(payload.closedAt), id],
    )
    await connection.execute('UPDATE units SET is_active = ? WHERE id = ?', [status === 'Completed' ? 0 : 1, rows[0].unit_id])
    if (status !== 'Completed') await refreshUnitCommercialStatus(rows[0].unit_id, connection)
    await connection.commit()
    return (await listSales()).find((row) => row.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function deleteSale(id) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute('SELECT unit_id, reservation_id FROM sales WHERE id = ? FOR UPDATE', [id])
    if (!rows[0]) {
      await connection.rollback()
      return false
    }
    await connection.execute('DELETE FROM sales WHERE id = ?', [id])
    if (rows[0].reservation_id) {
      await connection.execute(
        `UPDATE sales_reservations
         SET status = IF(reserved_until >= CURRENT_DATE, 'Active', 'Expired') WHERE id = ?`,
        [rows[0].reservation_id],
      )
    }
    await connection.execute('UPDATE units SET is_active = 1 WHERE id = ?', [rows[0].unit_id])
    await refreshUnitCommercialStatus(rows[0].unit_id, connection)
    await connection.commit()
    return true
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function convertReservationToSale(id, payload) {
  const reservations = await listSalesReservations()
  const reservation = reservations.find((row) => row.id === Number(id))
  if (!reservation) return null
  return createSale({
    ...payload,
    reservationId: id,
    unitId: reservation.unitId,
    buyerName: payload.buyerName || reservation.lead || `Buyer for reservation ${id}`,
    saleAmount: payload.saleAmount ?? payload.amount,
    status: payload.status || 'PendingPayment',
  })
}

function mapLedger(row) {
  return {
    id: row.id,
    entryDate: row.entry_date,
    accountCode: row.account_code,
    debitAmount: numberValue(row.debit_amount),
    creditAmount: numberValue(row.credit_amount),
    propertyId: row.property_id,
    property: row.property_title,
    sourceType: row.source_type,
    sourceId: row.source_id,
    memo: row.memo,
  }
}

export async function listLedgerTransactions() {
  const [rows] = await db.query(
    `SELECT lt.*, p.title AS property_title
     FROM ledger_transactions lt
     LEFT JOIN properties p ON p.id = lt.property_id
     ORDER BY lt.created_at DESC, lt.id DESC`,
  )
  return rows.map(mapLedger)
}

export async function createLedgerTransaction(payload) {
  const [result] = await db.execute(
    `INSERT INTO ledger_transactions
      (entry_date, account_code, debit_amount, credit_amount, property_id, source_type, source_id, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.entryDate,
      payload.accountCode,
      payload.debitAmount || 0,
      payload.creditAmount || 0,
      stringId(payload.propertyId),
      payload.sourceType || 'JournalEntry',
      nullable(payload.sourceId),
      payload.memo,
    ],
  )
  return (await listLedgerTransactions()).find((row) => row.id === result.insertId)
}

export async function updateLedgerTransaction(id, payload) {
  const [currentRows] = await db.execute('SELECT journal_batch_id FROM ledger_transactions WHERE id = ? LIMIT 1', [id])
  if (currentRows[0]?.journal_batch_id) {
    throw Object.assign(new Error('Generated journal entries must be corrected through their source transaction.'), { status: 409 })
  }
  const [result] = await db.execute(
    `UPDATE ledger_transactions SET entry_date = ?, account_code = ?, debit_amount = ?, credit_amount = ?,
      property_id = ?, source_type = ?, source_id = ?, memo = ?
     WHERE id = ?`,
    [
      payload.entryDate,
      payload.accountCode,
      payload.debitAmount || 0,
      payload.creditAmount || 0,
      stringId(payload.propertyId),
      payload.sourceType || 'JournalEntry',
      nullable(payload.sourceId),
      payload.memo,
      id,
    ],
  )
  return result.affectedRows ? (await listLedgerTransactions()).find((row) => row.id === Number(id)) : null
}

export async function deleteLedgerTransaction(id) {
  const [currentRows] = await db.execute('SELECT journal_batch_id FROM ledger_transactions WHERE id = ? LIMIT 1', [id])
  if (currentRows[0]?.journal_batch_id) {
    throw Object.assign(new Error('Generated journal entries must be corrected through their source transaction.'), { status: 409 })
  }
  const [result] = await db.execute('DELETE FROM ledger_transactions WHERE id = ?', [id])
  return result.affectedRows > 0
}

export async function listJournalBatches() {
  const [rows] = await db.query(
    `SELECT jb.*, p.title AS property_title,
      COALESCE(SUM(lt.debit_amount), 0) AS total_debit,
      COALESCE(SUM(lt.credit_amount), 0) AS total_credit,
      COUNT(lt.id) AS line_count
     FROM journal_batches jb
     LEFT JOIN properties p ON p.id = jb.property_id
     LEFT JOIN ledger_transactions lt ON lt.journal_batch_id = jb.id
     GROUP BY jb.id ORDER BY jb.entry_date DESC, jb.id DESC`,
  )
  return rows.map((row) => ({
    id: row.id,
    referenceNumber: row.reference_number,
    entryDate: row.entry_date,
    memo: row.memo,
    propertyId: row.property_id,
    property: row.property_title,
    sourceType: row.source_type,
    sourceId: row.source_id,
    status: row.status,
    totalDebit: numberValue(row.total_debit),
    totalCredit: numberValue(row.total_credit),
    lineCount: Number(row.line_count),
  }))
}

export async function createJournalBatch(payload, userId) {
  const entries = Array.isArray(payload.entries) ? payload.entries : []
  if (entries.length < 2) throw Object.assign(new Error('A journal requires at least two entries.'), { status: 400 })
  const debit = entries.reduce((sum, entry) => sum + numberValue(entry.debitAmount), 0)
  const credit = entries.reduce((sum, entry) => sum + numberValue(entry.creditAmount), 0)
  if (debit <= 0 || Math.abs(debit - credit) > 0.005) {
    throw Object.assign(new Error('Journal debit and credit totals must be equal and greater than zero.'), { status: 400 })
  }
  if (entries.some((entry) => {
    const lineDebit = numberValue(entry.debitAmount)
    const lineCredit = numberValue(entry.creditAmount)
    return lineDebit < 0 || lineCredit < 0 || (lineDebit > 0) === (lineCredit > 0)
  })) {
    throw Object.assign(new Error('Each journal line must contain either a debit or a credit, but not both.'), { status: 400 })
  }

  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const codes = [...new Set(entries.map((entry) => String(entry.accountCode)))]
    const placeholders = codes.map(() => '?').join(', ')
    const [accountRows] = await connection.execute(
      `SELECT code FROM chart_accounts WHERE is_active = 1 AND code IN (${placeholders})`,
      codes,
    )
    if (accountRows.length !== codes.length) throw Object.assign(new Error('Every journal account must be active and valid.'), { status: 400 })
    const reference = payload.referenceNumber || `JRN-${Date.now()}`
    const [batchResult] = await connection.execute(
      `INSERT INTO journal_batches
        (reference_number, entry_date, memo, property_id, source_type, source_id, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [reference, payload.entryDate, payload.memo, stringId(payload.propertyId), payload.sourceType || 'JournalEntry', nullable(payload.sourceId), userId || null],
    )
    for (const entry of entries) {
      await connection.execute(
        `INSERT INTO ledger_transactions
          (journal_batch_id, entry_date, account_code, debit_amount, credit_amount, property_id, source_type, source_id, memo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [batchResult.insertId, payload.entryDate, entry.accountCode, numberValue(entry.debitAmount), numberValue(entry.creditAmount), stringId(payload.propertyId), payload.sourceType || 'JournalEntry', nullable(payload.sourceId), entry.memo || payload.memo],
      )
    }
    await connection.commit()
    return (await listJournalBatches()).find((row) => row.id === batchResult.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

function mapMaintenance(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    unit: row.unit_label,
    raisedByUserId: row.raised_by_user_id,
    raisedBy: row.raised_by,
    category: row.category,
    priority: row.priority,
    description: row.description,
    status: row.status,
  }
}

export async function listMaintenanceRequests() {
  const [rows] = await db.query(
    `SELECT mr.*, CONCAT(p.title, ' ', u.unit_number) AS unit_label, usr.full_name AS raised_by
     FROM maintenance_requests mr
     JOIN units u ON u.id = mr.unit_id
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN users usr ON usr.id = mr.raised_by_user_id
     ORDER BY mr.created_at DESC, mr.id DESC`,
  )
  return rows.map(mapMaintenance)
}

export async function createMaintenanceRequest(payload) {
  const [result] = await db.execute(
    `INSERT INTO maintenance_requests
      (unit_id, raised_by_user_id, category, priority, description, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      numericId(payload.unitId),
      stringId(payload.raisedByUserId),
      payload.category,
      payload.priority || 'Normal',
      payload.description,
      payload.status || 'New',
    ],
  )
  return (await listMaintenanceRequests()).find((row) => row.id === result.insertId)
}

export async function updateMaintenanceRequest(id, payload) {
  const [result] = await db.execute(
    `UPDATE maintenance_requests SET unit_id = ?, raised_by_user_id = ?, category = ?,
      priority = ?, description = ?, status = ?
     WHERE id = ?`,
    [
      numericId(payload.unitId),
      stringId(payload.raisedByUserId),
      payload.category,
      payload.priority || 'Normal',
      payload.description,
      payload.status || 'New',
      id,
    ],
  )
  return result.affectedRows ? (await listMaintenanceRequests()).find((row) => row.id === Number(id)) : null
}

export async function deleteMaintenanceRequest(id) {
  const [result] = await db.execute('DELETE FROM maintenance_requests WHERE id = ?', [id])
  return result.affectedRows > 0
}

function mapReport(row) {
  return {
    id: row.id,
    reportType: row.report_type,
    propertyId: row.property_id,
    property: row.property_title,
    ownerId: row.owner_id,
    owner: row.owner_name,
    status: row.status,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    format: row.export_format,
  }
}

export async function listReportPresets() {
  const [rows] = await db.query(
    `SELECT rp.*, p.title AS property_title, o.full_name AS owner_name
     FROM report_presets rp
     LEFT JOIN properties p ON p.id = rp.property_id
     LEFT JOIN owners o ON o.id = rp.owner_id
     ORDER BY rp.created_at DESC, rp.id DESC`,
  )
  return rows.map(mapReport)
}

export async function createReportPreset(payload, userId) {
  const [result] = await db.execute(
    `INSERT INTO report_presets
      (report_type, property_id, owner_id, status, period_start, period_end, export_format, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.reportType,
      stringId(payload.propertyId),
      numericId(payload.ownerId),
      nullable(payload.status),
      payload.periodStart,
      payload.periodEnd,
      payload.format || 'On screen',
      userId || null,
    ],
  )
  return (await listReportPresets()).find((row) => row.id === result.insertId)
}

export async function updateReportPreset(id, payload) {
  const [result] = await db.execute(
    `UPDATE report_presets SET report_type = ?, property_id = ?, owner_id = ?, status = ?,
      period_start = ?, period_end = ?, export_format = ?
     WHERE id = ?`,
    [
      payload.reportType,
      stringId(payload.propertyId),
      numericId(payload.ownerId),
      nullable(payload.status),
      payload.periodStart,
      payload.periodEnd,
      payload.format || 'On screen',
      id,
    ],
  )
  return result.affectedRows ? (await listReportPresets()).find((row) => row.id === Number(id)) : null
}

export async function deleteReportPreset(id) {
  const [result] = await db.execute('DELETE FROM report_presets WHERE id = ?', [id])
  return result.affectedRows > 0
}
