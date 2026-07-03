import { db } from '../config/database.js'

function mapDocument(row) {
  return {
    id: row.id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    fileName: row.file_name,
    storagePath: row.storage_path,
    publicUrl: row.public_url,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    versionNumber: row.version_number,
    uploadedByUserId: row.uploaded_by_user_id,
    createdAt: row.created_at,
  }
}

export async function listDocuments(filters = {}) {
  const where = []
  const params = []
  if (filters.entityType) {
    where.push('entity_type = ?')
    params.push(filters.entityType)
  }
  if (filters.entityId) {
    where.push('entity_id = ?')
    params.push(String(filters.entityId))
  }

  const [rows] = await db.execute(
    `SELECT id, entity_type, entity_id, file_name, storage_path, public_url, mime_type,
      size_bytes, version_number, uploaded_by_user_id, created_at
     FROM documents
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY created_at DESC, id DESC`,
    params,
  )
  return rows.map(mapDocument)
}

export async function findDocumentById(id) {
  const [rows] = await db.execute('SELECT * FROM documents WHERE id = ? LIMIT 1', [id])
  return rows[0] ? mapDocument(rows[0]) : null
}

export async function createDocument(document, connection = db) {
  const [versionRows] = await connection.execute(
    `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
     FROM documents
     WHERE entity_type = ? AND entity_id = ? AND file_name = ?`,
    [document.entityType, String(document.entityId), document.fileName],
  )
  const versionNumber = versionRows[0].next_version || 1

  const [result] = await connection.execute(
    `INSERT INTO documents
      (entity_type, entity_id, file_name, storage_path, public_url, mime_type,
       size_bytes, version_number, uploaded_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      document.entityType,
      String(document.entityId),
      document.fileName,
      document.storagePath,
      document.publicUrl,
      document.mimeType,
      document.sizeBytes,
      versionNumber,
      document.uploadedByUserId || null,
    ],
  )

  return {
    id: result.insertId,
    ...document,
    entityId: String(document.entityId),
    versionNumber,
  }
}

export async function deleteDocument(id) {
  const [rows] = await db.execute(
    'SELECT storage_path FROM documents WHERE id = ? LIMIT 1',
    [id],
  )
  if (!rows[0]) return null

  const [result] = await db.execute('DELETE FROM documents WHERE id = ?', [id])
  return result.affectedRows ? rows[0].storage_path : null
}
