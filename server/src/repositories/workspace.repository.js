import { db } from '../config/database.js'

function parseFormValues(value) {
  if (!value) return {}
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return {}
  }
}

function mapRecord(row) {
  return {
    id: row.id,
    primary: row.primary_label,
    secondary: row.secondary_label,
    status: row.status_label,
    meta: row.meta_label,
    formValues: parseFormValues(row.form_values),
  }
}

export async function listWorkspaceRecords(moduleName) {
  const [rows] = await db.execute(
    `SELECT id, primary_label, secondary_label, status_label, meta_label, form_values
     FROM workspace_records WHERE module_name = ? ORDER BY updated_at DESC`,
    [moduleName],
  )
  return rows.map(mapRecord)
}

export async function createWorkspaceRecord(moduleName, record) {
  await db.execute(
    `INSERT INTO workspace_records
      (id, module_name, primary_label, secondary_label, status_label, meta_label, form_values)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [record.id, moduleName, record.primary, record.secondary, record.status, record.meta,
      JSON.stringify(record.formValues || {})],
  )
  return record
}

export async function updateWorkspaceRecord(moduleName, id, record) {
  const [result] = await db.execute(
    `UPDATE workspace_records SET primary_label = ?, secondary_label = ?, status_label = ?,
      meta_label = ?, form_values = ? WHERE module_name = ? AND id = ?`,
    [record.primary, record.secondary, record.status, record.meta,
      JSON.stringify(record.formValues || {}), moduleName, id],
  )
  return result.affectedRows ? { ...record, id } : null
}

export async function deleteWorkspaceRecord(moduleName, id) {
  const [result] = await db.execute(
    'DELETE FROM workspace_records WHERE module_name = ? AND id = ?',
    [moduleName, id],
  )
  return result.affectedRows > 0
}
