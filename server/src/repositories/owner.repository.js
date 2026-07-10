import { db } from '../config/database.js'

function toNumber(value) {
  return value === null || value === undefined ? 0 : Number(value)
}

function mapOwner(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    kraPin: row.kra_pin,
    idNumber: row.id_number,
    bankAccountNumber: row.bank_account_number,
    managementFeeType: row.management_fee_type,
    managementFeeValue: toNumber(row.management_fee_value),
    userId: row.user_id,
    isActive: Boolean(row.is_active),
    propertyCount: row.property_count || 0,
    unitCount: row.unit_count || 0,
    portfolio: row.portfolio || [],
    statement: row.statement || null,
  }
}

const ownerSelect = `
  SELECT o.*,
    COUNT(DISTINCT p.id) AS property_count,
    COUNT(DISTINCT u.id) AS unit_count
  FROM owners o
  LEFT JOIN properties p ON p.owner_id = o.id OR p.owner_name = o.full_name
  LEFT JOIN units u ON u.property_id = p.id AND u.is_active = 1
`

async function attachPortfolio(owners) {
  if (!owners.length) return owners
  const ownerIds = owners.map((owner) => owner.id)
  const placeholders = ownerIds.map(() => '?').join(', ')
  const [rows] = await db.execute(
    `SELECT
       o.id AS owner_id,
       p.id AS property_id,
       p.title,
       p.status,
       p.location,
       COUNT(DISTINCT u.id) AS unit_count,
       COUNT(DISTINCT CASE WHEN u.availability_status = 'Occupied' THEN u.id END) AS occupied_units,
       COALESCE((
         SELECT SUM(el.rent_amount)
         FROM leases el
         JOIN units eu ON eu.id = el.unit_id
         WHERE eu.property_id = p.id AND el.status IN ('Active', 'Renewed')
       ), 0) AS expected_monthly_rent,
       COALESCE((
         SELECT SUM(i.amount_due)
         FROM invoices i
         JOIN leases il ON il.id = i.lease_id
         JOIN units iu ON iu.id = il.unit_id
         WHERE iu.property_id = p.id
       ), 0) AS billed_amount,
       COALESCE((
         SELECT SUM(i.amount_paid)
         FROM invoices i
         JOIN leases il ON il.id = i.lease_id
         JOIN units iu ON iu.id = il.unit_id
         WHERE iu.property_id = p.id
       ), 0) AS collected_amount,
       COALESCE((
         SELECT SUM(GREATEST(i.amount_due - i.amount_paid, 0))
         FROM invoices i
         JOIN leases il ON il.id = i.lease_id
         JOIN units iu ON iu.id = il.unit_id
         WHERE iu.property_id = p.id AND i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue')
       ), 0) AS outstanding_amount,
       COUNT(DISTINCT CASE WHEN mr.status NOT IN ('Closed', 'Rejected') THEN mr.id END) AS open_maintenance
     FROM owners o
     JOIN properties p ON p.owner_id = o.id OR p.owner_name = o.full_name
     LEFT JOIN units u ON u.property_id = p.id AND u.is_active = 1
     LEFT JOIN maintenance_requests mr ON mr.unit_id = u.id
     WHERE o.id IN (${placeholders})
     GROUP BY o.id, p.id
     ORDER BY p.title`,
    ownerIds,
  )
  const portfolioByOwner = new Map()
  rows.forEach((row) => {
    const portfolio = portfolioByOwner.get(row.owner_id) || []
    portfolio.push({
      id: row.property_id,
      title: row.title,
      status: row.status,
      location: row.location,
      unitCount: row.unit_count || 0,
      occupiedUnits: row.occupied_units || 0,
      expectedMonthlyRent: Number(row.expected_monthly_rent || 0),
      billedAmount: Number(row.billed_amount || 0),
      collectedAmount: Number(row.collected_amount || 0),
      outstandingAmount: Number(row.outstanding_amount || 0),
      openMaintenance: row.open_maintenance || 0,
    })
    portfolioByOwner.set(row.owner_id, portfolio)
  })
  return owners.map((owner) => {
    const portfolio = portfolioByOwner.get(owner.id) || []
    const statement = portfolio.reduce((summary, property) => ({
      propertyCount: summary.propertyCount + 1,
      unitCount: summary.unitCount + property.unitCount,
      occupiedUnits: summary.occupiedUnits + property.occupiedUnits,
      vacantUnits: summary.vacantUnits + Math.max(property.unitCount - property.occupiedUnits, 0),
      expectedMonthlyRent: summary.expectedMonthlyRent + property.expectedMonthlyRent,
      billedAmount: summary.billedAmount + property.billedAmount,
      collectedAmount: summary.collectedAmount + property.collectedAmount,
      outstandingAmount: summary.outstandingAmount + property.outstandingAmount,
      openMaintenance: summary.openMaintenance + property.openMaintenance,
    }), {
      propertyCount: 0,
      unitCount: 0,
      occupiedUnits: 0,
      vacantUnits: 0,
      expectedMonthlyRent: 0,
      billedAmount: 0,
      collectedAmount: 0,
      outstandingAmount: 0,
      openMaintenance: 0,
    })
    return {
      ...owner,
      propertyCount: statement.propertyCount,
      unitCount: statement.unitCount,
      portfolio,
      statement: { ...statement, portfolio },
    }
  })
}

export async function listOwners(organizationId) {
  const where = organizationId != null ? 'WHERE o.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.query(`
    ${ownerSelect}
    ${where}
    GROUP BY o.id
    ORDER BY o.created_at DESC, o.id DESC
  `, params)
  return attachPortfolio(rows.map(mapOwner))
}

export async function findOwnerById(organizationId, id) {
  const where = organizationId != null ? 'AND o.organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [rows] = await db.execute(`
    ${ownerSelect}
    WHERE o.id = ? ${where}
    GROUP BY o.id
    LIMIT 1
  `, params)
  if (!rows[0]) return null
  const [owner] = await attachPortfolio([mapOwner(rows[0])])
  return owner
}

export async function createOwner(organizationId, owner) {
  const [result] = await db.execute(
    `INSERT INTO owners
      (organization_id, full_name, email, phone, kra_pin, id_number, bank_account_number,
       management_fee_type, management_fee_value, user_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      organizationId,
      owner.fullName,
      owner.email || null,
      owner.phone || null,
      owner.kraPin || null,
      owner.idNumber || null,
      owner.bankAccountNumber || null,
      owner.managementFeeType || 'Percentage',
      owner.managementFeeValue || 0,
      owner.userId || null,
      owner.isActive === false ? 0 : 1,
    ],
  )
  return findOwnerById(organizationId, result.insertId)
}

export async function updateOwner(organizationId, id, owner) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    owner.fullName,
    owner.email || null,
    owner.phone || null,
    owner.kraPin || null,
    owner.idNumber || null,
    owner.bankAccountNumber || null,
    owner.managementFeeType || 'Percentage',
    owner.managementFeeValue || 0,
    owner.userId || null,
    owner.isActive === false ? 0 : 1,
    id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE owners SET
      full_name = ?, email = ?, phone = ?, kra_pin = ?, id_number = ?, bank_account_number = ?,
      management_fee_type = ?, management_fee_value = ?, user_id = ?, is_active = ?
     WHERE id = ? ${where}`,
    params,
  )
  return result.affectedRows ? findOwnerById(organizationId, id) : null
}

export async function deleteOwner(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM owners WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}
