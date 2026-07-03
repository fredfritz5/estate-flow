import { db } from '../config/database.js'

const selectColumns = `
  id, title, category, location, owner_name AS owner, price_label AS price, status,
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

async function resolveOwnerId(owner) {
  if (!owner) return null
  const ownerValue = String(owner)
  const ownerId = Number(ownerValue.includes(' - ') ? ownerValue.split(' - ')[0] : ownerValue)
  if (Number.isFinite(ownerId) && ownerId > 0) return ownerId
  const [rows] = await db.execute('SELECT id FROM owners WHERE full_name = ? LIMIT 1', [ownerValue])
  return rows[0]?.id || null
}

export async function listProperties() {
  const [rows] = await db.query(`SELECT ${selectColumns} FROM properties ORDER BY created_at DESC, id DESC`)
  return rows
}

export async function findPropertyById(id) {
  const [rows] = await db.execute(`SELECT ${selectColumns} FROM properties WHERE id = ? LIMIT 1`, [id])
  return rows[0] || null
}

export async function createProperty(property) {
  const ownerId = await resolveOwnerId(property.owner)
  await db.execute(
    `INSERT INTO properties
      (id, title, category, location, owner_name, owner_id, price_label, status, bedrooms, bathrooms,
       unit_count, document_count, image_url, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [property.id, property.title, property.category, property.location, property.owner, ownerId, property.price,
      property.status, property.beds || 0, property.baths || 0, property.units || 0,
      property.documents || 0, property.image || null, property.notes || null],
  )
  return findPropertyById(property.id)
}

export async function updateProperty(id, property) {
  const ownerId = await resolveOwnerId(property.owner)
  const [result] = await db.execute(
    `UPDATE properties SET
      title = ?, category = ?, location = ?, owner_name = ?, owner_id = ?, price_label = ?, status = ?,
      bedrooms = ?, bathrooms = ?, unit_count = ?, document_count = ?, image_url = ?, notes = ?
     WHERE id = ?`,
    [property.title, property.category, property.location, property.owner, ownerId, property.price, property.status,
      property.beds || 0, property.baths || 0, property.units || 0, property.documents || 0,
      property.image || null, property.notes || null, id],
  )
  return result.affectedRows ? findPropertyById(id) : null
}

export async function deleteProperty(id) {
  const [result] = await db.execute('DELETE FROM properties WHERE id = ?', [id])
  return result.affectedRows > 0
}
