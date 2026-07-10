import { db } from '../config/database.js'

const selectColumns = `
  id, organization_id, title, category, location, owner_name AS owner, price_label AS price, status,
  bedrooms AS beds, bathrooms AS baths, unit_count AS units, document_count AS documents,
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
  return rows
}

export async function findPropertyById(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [rows] = await db.execute(`SELECT ${selectColumns} FROM properties WHERE id = ? ${where} LIMIT 1`, params)
  return rows[0] || null
}

export async function createProperty(organizationId, property) {
  const ownerId = await resolveOwnerId(property.owner, organizationId)
  await db.execute(
    `INSERT INTO properties
      (id, organization_id, title, category, location, owner_name, owner_id, price_label, status, bedrooms, bathrooms,
       unit_count, document_count, image_url, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [property.id, organizationId, property.title, property.category, property.location, property.owner, ownerId, property.price,
      property.status, property.beds || 0, property.baths || 0, property.units || 0,
      property.documents || 0, property.image || null, property.notes || null],
  )
  return findPropertyById(organizationId, property.id)
}

export async function updateProperty(organizationId, id, property) {
  const ownerId = await resolveOwnerId(property.owner, organizationId)
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    property.title, property.category, property.location, property.owner, ownerId, property.price, property.status,
    property.beds || 0, property.baths || 0, property.units || 0, property.documents || 0,
    property.image || null, property.notes || null, id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE properties SET
      title = ?, category = ?, location = ?, owner_name = ?, owner_id = ?, price_label = ?, status = ?,
      bedrooms = ?, bathrooms = ?, unit_count = ?, document_count = ?, image_url = ?, notes = ?
     WHERE id = ? ${where}`,
    params,
  )
  return result.affectedRows ? findPropertyById(organizationId, id) : null
}

export async function deleteProperty(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM properties WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}
