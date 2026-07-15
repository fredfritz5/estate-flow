import { db } from '../config/database.js'
import { roles } from '../security/permissions.js'

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function toNumber(value) {
  if (value === null || value === undefined) return 0
  return Number(value)
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === ''
}

function isNumericId(value) {
  return Number.isInteger(Number(value)) && Number(value) > 0
}

function invoiceStatus(amountDue, amountPaid, dueDate) {
  const due = toNumber(amountDue)
  const paid = toNumber(amountPaid)
  const today = new Date().toISOString().slice(0, 10)
  const dueValue = typeof dueDate === 'string' ? dueDate.slice(0, 10) : dueDate?.toISOString?.().slice(0, 10)

  if (paid >= due && due > 0) return 'Paid'
  if (dueValue && dueValue < today) return 'Overdue'
  if (paid > 0) return 'PartiallyPaid'
  return 'Unpaid'
}

async function resolveInvoiceId(organizationId, invoiceId, connection = db) {
  if (isBlank(invoiceId)) return null
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  if (isNumericId(invoiceId)) {
    const [rows] = await connection.execute(
      `SELECT id FROM invoices WHERE id = ? ${orgClause} LIMIT 1`,
      organizationId != null ? [Number(invoiceId), organizationId] : [Number(invoiceId)],
    )
    if (!rows[0]) throw httpError(400, 'Selected invoice was not found.')
    return rows[0].id
  }

  const [rows] = await connection.execute(
    `SELECT id FROM invoices WHERE invoice_number = ? ${orgClause} LIMIT 1`,
    organizationId != null ? [String(invoiceId).trim(), organizationId] : [String(invoiceId).trim()],
  )
  if (!rows[0]) throw httpError(400, 'Selected invoice was not found.')
  return rows[0].id
}

async function resolveSaleId(organizationId, saleId, connection = db) {
  if (isBlank(saleId)) return null
  if (!isNumericId(saleId)) throw httpError(400, 'Selected sale was not found.')
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [rows] = await connection.execute(
    `SELECT id FROM sales WHERE id = ? ${orgClause} LIMIT 1`,
    organizationId != null ? [Number(saleId), organizationId] : [Number(saleId)],
  )
  if (!rows[0]) throw httpError(400, 'Selected sale was not found.')
  return rows[0].id
}

function mapUnit(row) {
  return {
    id: row.id,
    propertyId: row.property_id,
    property: row.property_title,
    unitType: row.unit_type,
    listingType: row.listing_type,
    unitNumber: row.unit_number,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    rentAmount: toNumber(row.rent_amount),
    salePrice: row.sale_price === null ? null : toNumber(row.sale_price),
    availabilityStatus: row.availability_status,
    isActive: Boolean(row.is_active),
    currentTenantId: row.current_tenant_id || null,
    currentTenant: row.current_tenant || null,
    currentTenantEmail: row.current_tenant_email || null,
    currentTenantPhone: row.current_tenant_phone || null,
    currentTenantNationalId: row.current_tenant_national_id || null,
    activeLeaseId: row.active_lease_id || null,
  }
}

function mapTenant(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    nationalIdNumber: row.national_id_number,
    kraPin: row.kra_pin,
    emergencyContactName: row.emergency_contact_name,
    emergencyContactPhone: row.emergency_contact_phone,
    status: row.status,
    currentUnitId: row.current_unit_id || null,
    currentUnit: row.current_unit || null,
    currentPropertyId: row.current_property_id || null,
    currentProperty: row.current_property || null,
    activeLeaseId: row.active_lease_id || null,
    outstandingBalance: toNumber(row.outstanding_balance),
  }
}

function mapLease(row) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    tenant: row.tenant_name,
    unitId: row.unit_id,
    unit: row.unit_number,
    propertyId: row.property_id,
    property: row.property_title,
    startDate: row.start_date,
    endDate: row.end_date,
    rentAmount: toNumber(row.rent_amount),
    billingFrequency: row.billing_frequency,
    securityDeposit: toNumber(row.security_deposit),
    status: row.status,
    terminationReason: row.termination_reason,
    moveOutDate: row.move_out_date,
  }
}

function mapInvoice(row) {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    leaseId: row.lease_id,
    tenantId: row.tenant_id,
    tenant: row.tenant_name,
    unitId: row.unit_id,
    unit: row.unit_number,
    propertyId: row.property_id,
    property: row.property_title,
    chargeType: row.charge_type,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    amountDue: toNumber(row.amount_due),
    amountPaid: toNumber(row.amount_paid),
    dueDate: row.due_date,
    status: row.status,
    issuedAt: row.issued_at,
    paidAt: row.paid_at,
  }
}

function mapPayment(row) {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    saleId: row.sale_id,
    amount: toNumber(row.amount),
    channel: row.channel,
    referenceNumber: row.reference_number,
    status: row.status,
    recordedByUserId: row.recorded_by_user_id,
    paidAt: row.paid_at,
    invoiceNumber: row.invoice_number,
    tenant: row.tenant_name,
    unit: row.unit_number,
    property: row.property_title,
  }
}

export async function listUnits(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('u.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.propertyId) {
    where.push('u.property_id = ?')
    params.push(filters.propertyId)
  }
  if (filters.availabilityStatus) {
    where.push('u.availability_status = ?')
    params.push(filters.availabilityStatus)
  }
  if (filters.listingType) {
    where.push('u.listing_type = ?')
    params.push(filters.listingType)
  }

  const [rows] = await db.execute(
    `SELECT u.*, p.title AS property_title, l.id AS active_lease_id,
      t.id AS current_tenant_id, t.full_name AS current_tenant
     FROM units u
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN leases l ON l.unit_id = u.id AND l.status IN ('Active', 'Renewed')
     LEFT JOIN tenants t ON t.id = l.tenant_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY u.created_at DESC, u.id DESC`,
    params,
  )
  return rows.map(mapUnit)
}

const propertyCitySql = `COALESCE(
  NULLIF(TRIM(p.city), ''),
  NULLIF(TRIM(SUBSTRING_INDEX(p.location, ',', -1)), '')
)`

export async function listVisibleVacancies(organizationId, user, filters = {}) {
  const where = ["u.availability_status = 'Vacant'", 'u.is_active = 1', 'p.is_active = 1']
  const params = []
  let scope = { type: 'portfolio', label: 'All managed locations', city: null }

  if (organizationId != null) {
    where.push('p.organization_id = ?')
    params.push(organizationId)
  }

  if (user.role === roles.PROPERTY_OWNER) {
    const ownerOrgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [ownerRows] = await db.execute(
      `SELECT id, full_name FROM owners
       WHERE (user_id = ? OR (email IS NOT NULL AND email = ?)) ${ownerOrgClause}
       ORDER BY user_id = ? DESC
       LIMIT 1`,
      organizationId != null ? [user.id, user.email, organizationId, user.id] : [user.id, user.email, user.id],
    )
    if (!ownerRows[0]) {
      return { data: [], total: 0, scope: { type: 'owner', label: 'No owner profile is linked to this account.', city: null } }
    }
    where.push('p.owner_id = ?')
    params.push(ownerRows[0].id)
    scope = { type: 'owner', label: `${ownerRows[0].full_name} portfolio`, city: null }
  }

  if (user.role === roles.TENANT) {
    const tenantOrgClause = organizationId != null ? 'AND t.organization_id = ?' : ''
    const [locationRows] = await db.execute(
      `SELECT ${propertyCitySql} AS city, p.location, p.title
       FROM tenants t
       JOIN leases l ON l.tenant_id = t.id AND l.status IN ('Active', 'Renewed')
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = u.property_id
       WHERE (t.user_id = ? OR (t.email IS NOT NULL AND t.email = ?)) ${tenantOrgClause}
       ORDER BY t.user_id = ? DESC, l.end_date DESC
       LIMIT 1`,
      organizationId != null ? [user.id, user.email, organizationId, user.id] : [user.id, user.email, user.id],
    )
    const location = locationRows[0]
    if (!location?.city) {
      return { data: [], total: 0, scope: { type: 'tenant', label: 'No active residence is linked to this account.', city: null } }
    }
    where.push(`${propertyCitySql} = ?`)
    params.push(location.city)
    scope = { type: 'tenant', label: `Vacancies near ${location.title}`, city: location.city }
  }

  if (filters.city && user.role !== roles.TENANT) {
    where.push(`${propertyCitySql} = ?`)
    params.push(String(filters.city).trim())
  }
  if (filters.propertyId) {
    where.push('p.id = ?')
    params.push(filters.propertyId)
  }
  if (filters.search) {
    const term = `%${String(filters.search).trim()}%`
    where.push('(p.title LIKE ? OR p.location LIKE ? OR u.unit_number LIKE ? OR u.unit_type LIKE ?)')
    params.push(term, term, term, term)
  }
  const maxRent = Number(filters.maxRent)
  if (Number.isFinite(maxRent) && maxRent > 0) {
    where.push('u.rent_amount <= ?')
    params.push(maxRent)
  }
  if (filters.listingType) {
    where.push('u.listing_type = ?')
    params.push(filters.listingType)
  }

  const [rows] = await db.execute(
    `SELECT
       u.id, u.unit_number, u.unit_type, u.listing_type, u.bedrooms, u.bathrooms, u.rent_amount,
       u.sale_price, u.availability_status, p.id AS property_id, p.title AS property_title,
       p.location, ${propertyCitySql} AS city, p.owner_name,
       COALESCE(
         NULLIF(CASE WHEN p.image_url LIKE 'blob:%' THEN '' ELSE p.image_url END, ''),
         (SELECT d.public_url FROM documents d
          WHERE d.entity_type = 'Property' AND d.entity_id = p.id AND d.mime_type LIKE 'image/%'
          ORDER BY d.created_at DESC, d.id DESC LIMIT 1)
       ) AS image_url
     FROM units u
     JOIN properties p ON p.id = u.property_id
     WHERE ${where.join(' AND ')}
     ORDER BY p.title, u.unit_number`,
    params,
  )

  return {
    data: rows.map((row) => ({
      id: row.id,
      unitNumber: row.unit_number,
      unitType: row.unit_type,
      listingType: row.listing_type,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      rentAmount: toNumber(row.rent_amount),
    salePrice: row.sale_price === null ? null : toNumber(row.sale_price),
    currency: row.currency || 'KES',
      availabilityStatus: row.availability_status,
      propertyId: row.property_id,
      property: row.property_title,
      location: row.location,
      city: row.city,
      owner: row.owner_name,
      imageUrl: row.image_url,
    })),
    total: rows.length,
    scope,
  }
}

export async function findUnitOccupancy(organizationId, unitId) {
  const orgClause = organizationId != null ? 'AND u.organization_id = ?' : ''
  const [rows] = await db.execute(
    `SELECT u.*, p.title AS property_title, l.id AS active_lease_id,
      t.id AS current_tenant_id, t.full_name AS current_tenant,
      t.email AS current_tenant_email, t.phone AS current_tenant_phone,
      t.national_id_number AS current_tenant_national_id
     FROM units u
     JOIN properties p ON p.id = u.property_id
     LEFT JOIN leases l ON l.unit_id = u.id AND l.status IN ('Active', 'Renewed')
     LEFT JOIN tenants t ON t.id = l.tenant_id
     WHERE u.id = ? ${orgClause}
     LIMIT 1`,
    organizationId != null ? [unitId, organizationId] : [unitId],
  )
  if (!rows[0]) return null
  return mapUnit(rows[0])
}

export async function createUnit(organizationId, unit) {
  const [result] = await db.execute(
    `INSERT INTO units
      (organization_id, property_id, unit_type, listing_type, unit_number, bedrooms, bathrooms, rent_amount, sale_price, currency, availability_status, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      organizationId,
      unit.propertyId,
      unit.unitType || 'Apartment',
      unit.listingType || 'ForRent',
      unit.unitNumber,
      unit.bedrooms || 0,
      unit.bathrooms || 0,
      unit.rentAmount ?? null,
      unit.salePrice ?? null,
      unit.currency || 'KES',
      unit.availabilityStatus || 'Vacant',
      unit.isActive === false ? 0 : 1,
    ],
  )
  return findUnitOccupancy(organizationId, result.insertId)
}

export async function updateUnit(organizationId, id, unit) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    unit.propertyId, unit.unitType || 'Apartment', unit.listingType || 'ForRent', unit.unitNumber,
    unit.bedrooms || 0, unit.bathrooms || 0, unit.rentAmount ?? null, unit.salePrice ?? null,
    unit.currency || 'KES', unit.availabilityStatus || 'Vacant', id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE units SET property_id = ?, unit_type = ?, listing_type = ?, unit_number = ?, bedrooms = ?, bathrooms = ?,
      rent_amount = ?, sale_price = ?, currency = ?, availability_status = ?
     WHERE id = ? ${where}`,
    params,
  )
  return result.affectedRows ? findUnitOccupancy(organizationId, id) : null
}

export async function deleteUnit(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM units WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}

export async function listTenants(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('t.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.propertyId) {
    where.push('p.id = ?')
    params.push(filters.propertyId)
  }
  if (filters.status) {
    where.push('t.status = ?')
    params.push(filters.status)
  }

  const [rows] = await db.execute(
    `SELECT t.*, l.id AS active_lease_id, u.id AS current_unit_id,
      u.unit_number AS current_unit, p.id AS current_property_id, p.title AS current_property,
      COALESCE(SUM(GREATEST(i.amount_due - i.amount_paid, 0)), 0) AS outstanding_balance
     FROM tenants t
     LEFT JOIN leases l ON l.tenant_id = t.id AND l.status IN ('Active', 'Renewed')
     LEFT JOIN units u ON u.id = l.unit_id
     LEFT JOIN properties p ON p.id = u.property_id
     LEFT JOIN invoices i ON i.lease_id = l.id AND i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue')
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     GROUP BY t.id, l.id, u.id, p.id
     ORDER BY t.created_at DESC, t.id DESC`,
    params,
  )
  return rows.map(mapTenant)
}

export async function createTenant(organizationId, tenant) {
  const [result] = await db.execute(
    `INSERT INTO tenants
      (organization_id, full_name, email, phone, national_id_number, kra_pin, emergency_contact_name, emergency_contact_phone, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      organizationId,
      tenant.fullName,
      tenant.email || null,
      tenant.phone || null,
      tenant.nationalIdNumber || null,
      tenant.kraPin || null,
      tenant.emergencyContactName || null,
      tenant.emergencyContactPhone || null,
      tenant.status || 'Prospective',
    ],
  )
  const tenants = await listTenants(organizationId)
  return tenants.find((row) => row.id === result.insertId)
}

export async function updateTenant(organizationId, id, tenant) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    tenant.fullName, tenant.email || null, tenant.phone || null, tenant.nationalIdNumber || null,
    tenant.kraPin || null, tenant.emergencyContactName || null, tenant.emergencyContactPhone || null,
    tenant.status || 'Prospective', id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE tenants SET full_name = ?, email = ?, phone = ?, national_id_number = ?, kra_pin = ?,
      emergency_contact_name = ?, emergency_contact_phone = ?, status = ?
     WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  const tenants = await listTenants(organizationId)
  return tenants.find((row) => row.id === Number(id))
}

export async function deleteTenant(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM tenants WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}

export async function listLeases(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('l.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.tenantId) {
    where.push('l.tenant_id = ?')
    params.push(filters.tenantId)
  }
  if (filters.unitId) {
    where.push('l.unit_id = ?')
    params.push(filters.unitId)
  }
  if (filters.status) {
    where.push('l.status = ?')
    params.push(filters.status)
  }

  const [rows] = await db.execute(
    `SELECT l.*, t.full_name AS tenant_name, u.unit_number, p.id AS property_id, p.title AS property_title
     FROM leases l
     JOIN tenants t ON t.id = l.tenant_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY l.created_at DESC, l.id DESC`,
    params,
  )
  return rows.map(mapLease)
}

export async function createLease(organizationId, lease) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const unitOrgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [unitRows] = await connection.execute(
      `SELECT listing_type FROM units WHERE id = ? ${unitOrgClause} LIMIT 1`,
      organizationId != null ? [lease.unitId, organizationId] : [lease.unitId],
    )
    if (!unitRows[0]) throw httpError(404, 'Selected unit was not found.')
    if (unitRows[0].listing_type !== 'ForRent') throw httpError(400, 'Selected unit is not listed for rent.')

    const status = lease.status || 'Active'
    if (['Active', 'Renewed'].includes(status)) {
      const [activeRows] = await connection.execute(
        `SELECT id FROM leases WHERE unit_id = ? AND status IN ('Active', 'Renewed') LIMIT 1`,
        [lease.unitId],
      )
      if (activeRows.length) throw httpError(409, 'This unit already has an active lease.')
    }

    const [result] = await connection.execute(
      `INSERT INTO leases
        (organization_id, tenant_id, unit_id, start_date, end_date, rent_amount, billing_frequency,
         security_deposit, status, termination_reason, move_out_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        organizationId,
        lease.tenantId,
        lease.unitId,
        lease.startDate,
        lease.endDate,
        lease.rentAmount,
        lease.billingFrequency || 'Monthly',
        lease.securityDeposit || 0,
        status,
        lease.terminationReason || null,
        lease.moveOutDate || null,
      ],
    )

    if (['Active', 'Renewed'].includes(status)) {
      await connection.execute(`UPDATE units SET availability_status = 'Occupied' WHERE id = ?`, [lease.unitId])
      await connection.execute(`UPDATE tenants SET status = 'Active' WHERE id = ?`, [lease.tenantId])
    }

    await connection.commit()
    const leases = await listLeases(organizationId)
    return leases.find((row) => row.id === result.insertId)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function updateLease(organizationId, id, lease) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const leaseOrgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [currentRows] = await connection.execute(
      `SELECT unit_id FROM leases WHERE id = ? ${leaseOrgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!currentRows[0]) {
      await connection.rollback()
      return null
    }
    const unitOrgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [unitRows] = await connection.execute(
      `SELECT listing_type FROM units WHERE id = ? ${unitOrgClause} LIMIT 1`,
      organizationId != null ? [lease.unitId, organizationId] : [lease.unitId],
    )
    if (!unitRows[0]) throw httpError(404, 'Selected unit was not found.')
    if (unitRows[0].listing_type !== 'ForRent') throw httpError(400, 'Selected unit is not listed for rent.')

    const status = lease.status || 'Active'
    if (['Active', 'Renewed'].includes(status)) {
      const [activeRows] = await connection.execute(
        `SELECT id FROM leases WHERE unit_id = ? AND id <> ? AND status IN ('Active', 'Renewed') LIMIT 1`,
        [lease.unitId, id],
      )
      if (activeRows.length) throw httpError(409, 'This unit already has an active lease.')
    }
    await connection.execute(
      `UPDATE leases SET tenant_id = ?, unit_id = ?, start_date = ?, end_date = ?, rent_amount = ?,
        billing_frequency = ?, security_deposit = ?, status = ? WHERE id = ?`,
      [lease.tenantId, lease.unitId, lease.startDate, lease.endDate, lease.rentAmount, lease.billingFrequency || 'Monthly', lease.securityDeposit || 0, status, id],
    )
    await refreshUnitAvailability(currentRows[0].unit_id, connection)
    await refreshUnitAvailability(lease.unitId, connection)
    if (['Active', 'Renewed'].includes(status)) {
      await connection.execute(`UPDATE tenants SET status = 'Active' WHERE id = ?`, [lease.tenantId])
    }
    await connection.commit()
    return (await listLeases(organizationId)).find((row) => row.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function deleteLease(organizationId, id) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [rows] = await connection.execute(
      `SELECT unit_id FROM leases WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!rows[0]) {
      await connection.rollback()
      return false
    }
    await connection.execute('DELETE FROM leases WHERE id = ?', [id])
    await refreshUnitAvailability(rows[0].unit_id, connection)
    await connection.commit()
    return true
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

// Single source of truth for unit availability_status, used by both the rental (lease) flow
// and the sales (reservation/sale) flow. Scoping by listing_type is what keeps a ForRent unit
// from being governed by sales_reservations and vice versa. unitId here is always a value the
// caller has already validated as belonging to the acting organization (see createLease/
// updateLease/deleteLease and the sales-side equivalents), so this internal helper does not
// need its own organizationId parameter.
export async function refreshUnitAvailability(unitId, connection = db) {
  const [unitRows] = await connection.execute('SELECT listing_type FROM units WHERE id = ? LIMIT 1', [unitId])
  if (!unitRows[0]) return

  const [workOrderRows] = await connection.execute(
    `SELECT wo.id FROM work_orders wo JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
     WHERE mr.unit_id = ? AND wo.status NOT IN ('Completed', 'Cancelled') LIMIT 1`,
    [unitId],
  )
  if (workOrderRows.length) {
    await connection.execute(`UPDATE units SET availability_status = 'UnderMaintenance' WHERE id = ? AND is_active = 1`, [unitId])
    return
  }

  if (unitRows[0].listing_type === 'ForSale') {
    const [reservationRows] = await connection.execute(
      `SELECT id FROM sales_reservations WHERE unit_id = ? AND status = 'Active' AND reserved_until >= CURRENT_DATE LIMIT 1`,
      [unitId],
    )
    await connection.execute(
      'UPDATE units SET availability_status = ? WHERE id = ? AND is_active = 1',
      [reservationRows.length ? 'Reserved' : 'Vacant', unitId],
    )
    return
  }

  const [leaseRows] = await connection.execute(
    `SELECT id FROM leases WHERE unit_id = ? AND status IN ('Active', 'Renewed') LIMIT 1`,
    [unitId],
  )
  await connection.execute(
    'UPDATE units SET availability_status = ? WHERE id = ? AND is_active = 1',
    [leaseRows.length ? 'Occupied' : 'Vacant', unitId],
  )
}

export async function terminateLease(organizationId, id, payload = {}) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [rows] = await connection.execute(
      `SELECT unit_id FROM leases WHERE id = ? ${orgClause} LIMIT 1`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!rows[0]) return null
    await connection.execute(
      `UPDATE leases SET status = 'Terminated', termination_reason = ?, move_out_date = ? WHERE id = ?`,
      [payload.terminationReason || null, payload.moveOutDate || new Date().toISOString().slice(0, 10), id],
    )
    await refreshUnitAvailability(rows[0].unit_id, connection)
    await connection.commit()
    const leases = await listLeases(organizationId)
    return leases.find((row) => row.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function listInvoices(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('i.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.tenantId) {
    where.push('l.tenant_id = ?')
    params.push(filters.tenantId)
  }
  if (filters.propertyId) {
    where.push('p.id = ?')
    params.push(filters.propertyId)
  }
  if (filters.unitId) {
    where.push('l.unit_id = ?')
    params.push(filters.unitId)
  }
  if (filters.status) {
    where.push('i.status = ?')
    params.push(filters.status)
  }
  if (filters.chargeType) {
    where.push('i.charge_type = ?')
    params.push(filters.chargeType)
  }

  const [rows] = await db.execute(
    `SELECT i.*, l.tenant_id, l.unit_id, t.full_name AS tenant_name,
      u.unit_number, p.id AS property_id, p.title AS property_title
     FROM invoices i
     JOIN leases l ON l.id = i.lease_id
     JOIN tenants t ON t.id = l.tenant_id
     JOIN units u ON u.id = l.unit_id
     JOIN properties p ON p.id = u.property_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY i.created_at DESC, i.id DESC`,
    params,
  )
  return rows.map(mapInvoice)
}

export async function createInvoice(organizationId, invoice) {
  const leaseOrgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [leaseRows] = await db.execute(
    `SELECT id FROM leases WHERE id = ? ${leaseOrgClause} LIMIT 1`,
    organizationId != null ? [invoice.leaseId, organizationId] : [invoice.leaseId],
  )
  if (!leaseRows[0]) throw httpError(404, 'Selected lease was not found.')

  const number = invoice.invoiceNumber || `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`
  const status = invoiceStatus(invoice.amountDue, invoice.amountPaid || 0, invoice.dueDate)
  const [result] = await db.execute(
    `INSERT INTO invoices
      (organization_id, invoice_number, lease_id, charge_type, period_start, period_end, amount_due, amount_paid, due_date, status, paid_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      organizationId,
      number,
      invoice.leaseId,
      invoice.chargeType || 'Rent',
      invoice.periodStart,
      invoice.periodEnd,
      invoice.amountDue,
      invoice.amountPaid || 0,
      invoice.dueDate,
      status,
      status === 'Paid' ? new Date() : null,
    ],
  )
  const invoices = await listInvoices(organizationId)
  return invoices.find((row) => row.id === result.insertId)
}

export async function updateInvoice(organizationId, id, invoice) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const status = invoiceStatus(invoice.amountDue, invoice.amountPaid || 0, invoice.dueDate)
  const params = [
    invoice.leaseId, invoice.chargeType || 'Rent', invoice.periodStart, invoice.periodEnd,
    invoice.amountDue, invoice.amountPaid || 0, invoice.dueDate, status,
    status === 'Paid' ? new Date() : null, id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE invoices SET lease_id = ?, charge_type = ?, period_start = ?, period_end = ?, amount_due = ?,
      amount_paid = ?, due_date = ?, status = ?, paid_at = ?
     WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  const invoices = await listInvoices(organizationId)
  return invoices.find((row) => row.id === Number(id))
}

export async function deleteInvoice(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM invoices WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}

export async function refreshInvoicePaymentStatus(invoiceId, connection = db) {
  const [invoiceRows] = await connection.execute('SELECT amount_due, due_date FROM invoices WHERE id = ? LIMIT 1', [invoiceId])
  if (!invoiceRows[0]) return null
  const [paymentRows] = await connection.execute(
    `SELECT COALESCE(SUM(amount), 0) AS amount_paid
     FROM payments
     WHERE invoice_id = ? AND status = 'Completed'`,
    [invoiceId],
  )
  const amountPaid = toNumber(paymentRows[0].amount_paid)
  const status = invoiceStatus(invoiceRows[0].amount_due, amountPaid, invoiceRows[0].due_date)
  await connection.execute(
    `UPDATE invoices SET amount_paid = ?, status = ?, paid_at = ? WHERE id = ?`,
    [amountPaid, status, status === 'Paid' ? new Date() : null, invoiceId],
  )
  return { id: Number(invoiceId), amountPaid, status }
}

export async function listPayments(organizationId, filters = {}) {
  const where = []
  const params = []
  if (organizationId != null) {
    where.push('pay.organization_id = ?')
    params.push(organizationId)
  }
  if (filters.invoiceId) {
    where.push('pay.invoice_id = ?')
    params.push(filters.invoiceId)
  }
  if (filters.tenantId) {
    where.push('l.tenant_id = ?')
    params.push(filters.tenantId)
  }

  const [rows] = await db.execute(
    `SELECT pay.*, i.invoice_number, t.full_name AS tenant_name,
      u.unit_number, p.title AS property_title
     FROM payments pay
     LEFT JOIN invoices i ON i.id = pay.invoice_id
     LEFT JOIN leases l ON l.id = i.lease_id
     LEFT JOIN tenants t ON t.id = l.tenant_id
     LEFT JOIN units u ON u.id = l.unit_id
     LEFT JOIN properties p ON p.id = u.property_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY pay.created_at DESC, pay.id DESC`,
    params,
  )
  return rows.map(mapPayment)
}

async function removePaymentJournal(paymentId, connection) {
  const reference = `JRN-PAY-${paymentId}`
  const [batchRows] = await connection.execute(
    'SELECT id FROM journal_batches WHERE reference_number = ? FOR UPDATE',
    [reference],
  )
  if (!batchRows[0]) return
  await connection.execute('DELETE FROM ledger_transactions WHERE journal_batch_id = ?', [batchRows[0].id])
  await connection.execute('DELETE FROM journal_batches WHERE id = ?', [batchRows[0].id])
}

async function syncPaymentJournal(organizationId, paymentId, connection) {
  await removePaymentJournal(paymentId, connection)
  const [rows] = await connection.execute(
    `SELECT pay.*, i.invoice_number, s.buyer_name,
      COALESCE(iu.property_id, su.property_id) AS property_id
     FROM payments pay
     LEFT JOIN invoices i ON i.id = pay.invoice_id
     LEFT JOIN leases l ON l.id = i.lease_id
     LEFT JOIN units iu ON iu.id = l.unit_id
     LEFT JOIN sales s ON s.id = pay.sale_id
     LEFT JOIN units su ON su.id = s.unit_id
     WHERE pay.id = ? LIMIT 1`,
    [paymentId],
  )
  const payment = rows[0]
  if (!payment || payment.status !== 'Completed') return

  const sourceId = `PAY-${paymentId}`
  const reference = `JRN-PAY-${paymentId}`
  const entryDate = payment.paid_at
  const debitAccount = payment.channel === 'Cash' ? '1000' : '1100'
  const creditAccount = payment.invoice_id ? '4000' : '4100'
  const subject = payment.invoice_number || payment.buyer_name || sourceId
  const memo = `Payment ${payment.reference_number || sourceId} for ${subject}`
  const [batchResult] = await connection.execute(
    `INSERT INTO journal_batches
      (organization_id, reference_number, entry_date, memo, property_id, source_type, source_id, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, 'Payment', ?, ?)`,
    [organizationId, reference, entryDate, memo, payment.property_id, sourceId, payment.recorded_by_user_id],
  )
  await connection.execute(
    `INSERT INTO ledger_transactions
      (organization_id, journal_batch_id, entry_date, account_code, debit_amount, credit_amount,
       property_id, source_type, source_id, memo)
     VALUES (?, ?, ?, ?, ?, 0, ?, 'Payment', ?, ?)`,
    [organizationId, batchResult.insertId, entryDate, debitAccount, payment.amount, payment.property_id, sourceId, memo],
  )
  await connection.execute(
    `INSERT INTO ledger_transactions
      (organization_id, journal_batch_id, entry_date, account_code, debit_amount, credit_amount,
       property_id, source_type, source_id, memo)
     VALUES (?, ?, ?, ?, 0, ?, ?, 'Payment', ?, ?)`,
    [organizationId, batchResult.insertId, entryDate, creditAccount, payment.amount, payment.property_id, sourceId, memo],
  )
}

export async function recordPayment(organizationId, payment, recordedByUserId) {
  const connection = await db.getConnection()
  try {
    const invoiceId = await resolveInvoiceId(organizationId, payment.invoiceId, connection)
    const saleId = await resolveSaleId(organizationId, payment.saleId, connection)

    if (!invoiceId && !saleId) {
      throw httpError(400, 'Payment must be linked to an invoice or sale.')
    }

    if (!Number.isFinite(Number(payment.amount)) || Number(payment.amount) <= 0) {
      throw httpError(400, 'Payment amount must be greater than zero.')
    }

    await connection.beginTransaction()
    const [result] = await connection.execute(
      `INSERT INTO payments
        (organization_id, invoice_id, sale_id, amount, channel, reference_number, status, recorded_by_user_id, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        organizationId,
        invoiceId,
        saleId,
        Number(payment.amount),
        payment.channel,
        payment.referenceNumber || null,
        payment.status || 'Completed',
        recordedByUserId || null,
        new Date(),
      ],
    )
    let invoice = null
    if (invoiceId) {
      invoice = await refreshInvoicePaymentStatus(invoiceId, connection)
    }
    await syncPaymentJournal(organizationId, result.insertId, connection)
    await connection.commit()
    const payments = await listPayments(organizationId)
    const invoices = invoice ? await listInvoices(organizationId) : []
    return {
      payment: payments.find((row) => row.id === result.insertId),
      invoice: invoice ? invoices.find((row) => row.id === Number(invoiceId)) : null,
    }
  } catch (error) {
    if (connection) await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function updatePayment(organizationId, id, payment, recordedByUserId) {
  const connection = await db.getConnection()
  try {
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [currentRows] = await connection.execute(
      `SELECT invoice_id FROM payments WHERE id = ? ${orgClause} LIMIT 1`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!currentRows[0]) return null

    const invoiceId = await resolveInvoiceId(organizationId, payment.invoiceId, connection)
    const saleId = await resolveSaleId(organizationId, payment.saleId, connection)
    if (!invoiceId && !saleId) {
      throw httpError(400, 'Payment must be linked to an invoice or sale.')
    }
    if (!Number.isFinite(Number(payment.amount)) || Number(payment.amount) <= 0) {
      throw httpError(400, 'Payment amount must be greater than zero.')
    }

    await connection.beginTransaction()
    await connection.execute(
      `UPDATE payments SET invoice_id = ?, sale_id = ?, amount = ?, channel = ?, reference_number = ?,
        status = ?, recorded_by_user_id = COALESCE(?, recorded_by_user_id), paid_at = ?
       WHERE id = ?`,
      [
        invoiceId,
        saleId,
        Number(payment.amount),
        payment.channel,
        payment.referenceNumber || null,
        payment.status || 'Completed',
        recordedByUserId || null,
        payment.paidAt || new Date(),
        id,
      ],
    )
    const affectedInvoiceIds = new Set([currentRows[0].invoice_id, invoiceId].filter(Boolean))
    for (const affectedInvoiceId of affectedInvoiceIds) {
      await refreshInvoicePaymentStatus(affectedInvoiceId, connection)
    }
    await syncPaymentJournal(organizationId, id, connection)
    await connection.commit()
    const payments = await listPayments(organizationId)
    return payments.find((row) => row.id === Number(id))
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function deletePayment(organizationId, id) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [currentRows] = await connection.execute(
      `SELECT invoice_id FROM payments WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!currentRows[0]) {
      await connection.rollback()
      return false
    }
    await removePaymentJournal(id, connection)
    const [result] = await connection.execute('DELETE FROM payments WHERE id = ?', [id])
    if (currentRows[0].invoice_id) await refreshInvoicePaymentStatus(currentRows[0].invoice_id, connection)
    await connection.commit()
    return result.affectedRows > 0
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function getTenantPaymentStatus(organizationId, tenantId) {
  const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
  const [tenantRows] = await db.execute(
    `SELECT id, full_name, status FROM tenants WHERE id = ? ${orgClause} LIMIT 1`,
    organizationId != null ? [tenantId, organizationId] : [tenantId],
  )
  if (!tenantRows[0]) return null
  const invoices = await listInvoices(organizationId, { tenantId })
  const totals = invoices.reduce((summary, invoice) => {
    summary.amountDue += invoice.amountDue
    summary.amountPaid += invoice.amountPaid
    summary.balance += Math.max(invoice.amountDue - invoice.amountPaid, 0)
    if (invoice.status === 'Overdue') summary.overdueCount += 1
    if (invoice.status === 'Paid') summary.paidCount += 1
    return summary
  }, { amountDue: 0, amountPaid: 0, balance: 0, overdueCount: 0, paidCount: 0 })

  return {
    tenant: {
      id: tenantRows[0].id,
      fullName: tenantRows[0].full_name,
      status: tenantRows[0].status,
    },
    ...totals,
    invoices,
  }
}
