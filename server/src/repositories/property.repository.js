import { db } from '../config/database.js'

const selectColumns = `
  id, organization_id, title, category, location, owner_name AS owner, price_label AS price, status,
  is_active AS isActive,
  bedrooms AS beds, bathrooms AS baths, unit_count AS units, document_count AS documents,
  internet_ready AS internetReady, sewer_type AS sewerType, utility_charge_types AS utilityChargeTypes,
  COALESCE(
    NULLIF(CASE WHEN image_url LIKE 'blob:%' THEN '' ELSE image_url END, ''),
    (
      SELECT d.public_url
      FROM documents d
      WHERE d.entity_type = 'Property'
        AND d.entity_id = properties.id
        AND d.mime_type LIKE 'image/%'
      ORDER BY d.created_at DESC, d.id DESC
      LIMIT 1
    ),
    image_url
  ) AS image,
  notes
`

async function resolveOwnerId(owner, organizationId) {
  if (!owner) return null
  const ownerValue = String(owner)
  const ownerId = Number(ownerValue.includes(' - ') ? ownerValue.split(' - ')[0] : ownerValue)
  if (Number.isFinite(ownerId) && ownerId > 0) return ownerId
  const [rows] = await db.execute(
    'SELECT id FROM owners WHERE full_name = ? AND organization_id = ? LIMIT 1',
    [ownerValue, organizationId],
  )
  return rows[0]?.id || null
}

// Amenities, internet readiness, and sewer type are property-wide facts that every unit
// under the property shares - "sync" means replace the property's current amenity set
// with exactly the given list, same pattern as any other checkbox-list form.
async function syncPropertyAmenities(propertyId, amenityIds) {
  if (!Array.isArray(amenityIds)) return
  await db.execute('DELETE FROM property_amenities WHERE property_id = ?', [propertyId])
  const ids = amenityIds.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0)
  if (!ids.length) return
  const placeholders = ids.map(() => '(?, ?)').join(', ')
  const params = ids.flatMap((amenityId) => [propertyId, amenityId])
  await db.execute(`INSERT INTO property_amenities (property_id, amenity_id) VALUES ${placeholders}`, params)
}

// Same delete-then-reinsert sync pattern as syncPropertyAmenities - replaces the property's
// full price set with exactly what was submitted. Only charge types the property still bills
// (per utilityChargeTypes) get a row, so unchecking a charge type also clears its stale price
// rather than leaving a price the invoice generator would otherwise still bill against.
// Water alone can be Metered - amount then means "rate per unit of consumption" rather than a
// flat fee; every other charge type is always Flat, since only water actually varies by usage.
async function syncUtilityPrices(organizationId, propertyId, utilityPrices, utilityChargeTypes, waterPricingMode) {
  await db.execute('DELETE FROM property_utility_prices WHERE property_id = ?', [propertyId])
  if (!utilityPrices || typeof utilityPrices !== 'object') return
  const chargeTypes = Array.isArray(utilityChargeTypes) ? utilityChargeTypes : []
  const entries = Object.entries(utilityPrices)
    .filter(([chargeType, amount]) => chargeTypes.includes(chargeType) && Number(amount) > 0)
  if (!entries.length) return
  const placeholders = entries.map(() => '(?, ?, ?, ?, ?)').join(', ')
  const params = entries.flatMap(([chargeType, amount]) => [
    organizationId, propertyId, chargeType,
    chargeType === 'Water' && waterPricingMode === 'Metered' ? 'Metered' : 'Flat',
    Number(amount),
  ])
  await db.execute(
    `INSERT INTO property_utility_prices (organization_id, property_id, charge_type, pricing_mode, amount) VALUES ${placeholders}`,
    params,
  )
}

async function attachAmenities(property) {
  if (!property) return property
  const [amenityRows] = await db.execute(
    `SELECT a.id, a.name FROM property_amenities pa JOIN amenities a ON a.id = pa.amenity_id
     WHERE pa.property_id = ? ORDER BY a.name`,
    [property.id],
  )
  property.amenities = amenityRows.map((row) => ({ id: row.id, name: row.name }))
  const [priceRows] = await db.execute(
    'SELECT charge_type, pricing_mode, amount FROM property_utility_prices WHERE property_id = ?',
    [property.id],
  )
  property.utilityPrices = Object.fromEntries(priceRows.map((row) => [row.charge_type, Number(row.amount)]))
  property.waterPricingMode = priceRows.find((row) => row.charge_type === 'Water')?.pricing_mode || 'Flat'
  property.internetReady = Boolean(property.internetReady)
  property.isActive = Boolean(property.isActive)
  property.utilityChargeTypes = Array.isArray(property.utilityChargeTypes)
    ? property.utilityChargeTypes
    : (property.utilityChargeTypes ? JSON.parse(property.utilityChargeTypes) : ['Water', 'Garbage', 'Security', 'Other'])
  return property
}

// organizationId === null is only reachable for a platform admin who did not scope
// their request to a specific org (see middleware/auth.js#resolveOrgScope) — it means
// "no filter, show every organization's data."
export async function listProperties(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.query(
    `SELECT ${selectColumns} FROM properties ${where} ORDER BY created_at DESC, id DESC`,
    params,
  )
  return Promise.all(rows.map(attachAmenities))
}

export async function findPropertyById(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [rows] = await db.execute(`SELECT ${selectColumns} FROM properties WHERE id = ? ${where} LIMIT 1`, params)
  return rows[0] ? attachAmenities(rows[0]) : null
}

export async function createProperty(organizationId, property) {
  const ownerId = await resolveOwnerId(property.owner, organizationId)
  await db.execute(
    `INSERT INTO properties
      (id, organization_id, title, category, location, owner_name, owner_id, price_label, status, bedrooms, bathrooms,
       unit_count, document_count, image_url, notes, internet_ready, sewer_type, utility_charge_types)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [property.id, organizationId, property.title || null, property.category, property.location || null, property.owner || null, ownerId, property.price || null,
      property.status, property.beds || 0, property.baths || 0, property.units || 0,
      property.documents || 0, property.image || null, property.notes || null,
      property.internetReady ? 1 : 0, property.sewerType || null,
      JSON.stringify(property.utilityChargeTypes || ['Water', 'Garbage', 'Security', 'Other'])],
  )
  await syncPropertyAmenities(property.id, property.amenityIds)
  await syncUtilityPrices(organizationId, property.id, property.utilityPrices, property.utilityChargeTypes, property.waterPricingMode)
  return findPropertyById(organizationId, property.id)
}

export async function updateProperty(organizationId, id, property) {
  const ownerId = await resolveOwnerId(property.owner, organizationId)
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    property.title || null, property.category, property.location || null, property.owner || null, ownerId, property.price || null, property.status,
    property.beds || 0, property.baths || 0, property.units || 0, property.documents || 0,
    property.image || null, property.notes || null, property.internetReady ? 1 : 0, property.sewerType || null,
    JSON.stringify(property.utilityChargeTypes || ['Water', 'Garbage', 'Security', 'Other']), id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE properties SET
      title = ?, category = ?, location = ?, owner_name = ?, owner_id = ?, price_label = ?, status = ?,
      bedrooms = ?, bathrooms = ?, unit_count = ?, document_count = ?, image_url = ?, notes = ?,
      internet_ready = ?, sewer_type = ?, utility_charge_types = ?
     WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  await syncPropertyAmenities(id, property.amenityIds)
  await syncUtilityPrices(organizationId, id, property.utilityPrices, property.utilityChargeTypes, property.waterPricingMode)
  return findPropertyById(organizationId, id)
}

export async function deleteProperty(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM properties WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}

// Decommissioning is the real alternative to deleting a property once it has lease/sale
// history (see the DELETE route's ER_ROW_IS_REFERENCED_2 handling): it retires the property
// and every one of its units in one action, rather than making someone hand-edit each unit's
// availability afterward. `is_active = 0` is what actually removes it from the tenant-facing
// vacancy search (listVisibleVacancies already requires p.is_active = 1) and from dashboard
// unit stats - `status = 'Decommissioned'` is just the human-readable label for it.
export async function decommissionProperty(organizationId, id) {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()
    const orgClause = organizationId != null ? 'AND organization_id = ?' : ''
    const [rows] = await connection.execute(
      `SELECT id FROM properties WHERE id = ? ${orgClause} FOR UPDATE`,
      organizationId != null ? [id, organizationId] : [id],
    )
    if (!rows[0]) {
      await connection.rollback()
      return null
    }
    await connection.execute(`UPDATE properties SET status = 'Decommissioned', is_active = 0 WHERE id = ?`, [id])
    await connection.execute(`UPDATE units SET availability_status = 'Archived' WHERE property_id = ?`, [id])
    await connection.commit()
    return findPropertyById(organizationId, id)
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

// Reactivating only restores the property itself - its units stay Archived rather than
// guessing which ones should go back to Vacant/Occupied, since that's a real judgment call
// (a former tenant may no longer be current) that belongs to whoever is bringing it back.
export async function reactivateProperty(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(
    `UPDATE properties SET status = 'Active', is_active = 1 WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  return findPropertyById(organizationId, id)
}
