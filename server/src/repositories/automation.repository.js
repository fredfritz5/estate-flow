import { db } from '../config/database.js'

// The 8 reminder points named in the request, seeded once per organization the first time
// its trigger list is loaded. Owners can then edit/remove/reorder/add freely - this is a
// starting point, not a fixed set.
const DEFAULT_TRIGGERS = [
  { label: '14 days before due', offsetDays: -14 },
  { label: '7 days before due', offsetDays: -7 },
  { label: '3 days before due', offsetDays: -3 },
  { label: '1 day before due', offsetDays: -1 },
  { label: 'Due date', offsetDays: 0 },
  { label: '3 days overdue', offsetDays: 3 },
  { label: '7 days overdue', offsetDays: 7 },
  { label: '14 days overdue', offsetDays: 14 },
]

// {{amount}} is the combined total across every charge due at once (rent plus any utility
// invoices sharing the same due date) - {{breakdown}} spells out what makes up that total, so
// a tenant billed for both rent and water sees one clear figure, not a guess at what it covers.
function defaultChannels(offsetDays) {
  const tone = offsetDays > 0
    ? 'Hi {{tenant_name}}, you owe {{amount}} for {{unit_number}} ({{breakdown}}), due {{due_date}}, now {{days_overdue}} day(s) overdue. Please pay via {{paybill}}, account {{account_number}}. Ref: {{invoice_number}}.'
    : offsetDays === 0
      ? 'Hi {{tenant_name}}, you owe {{amount}} for {{unit_number}} ({{breakdown}}), due today. Please pay via {{paybill}}, account {{account_number}}. Ref: {{invoice_number}}.'
      : 'Hi {{tenant_name}}, a reminder that you owe {{amount}} for {{unit_number}} ({{breakdown}}), due {{due_date}}. Please pay via {{paybill}}, account {{account_number}}.'
  return {
    SMS: { active: true, body: tone },
    Email: { active: false, subject: `Payment reminder - {{unit_number}}`, body: tone },
  }
}

function mapTrigger(row) {
  return {
    id: row.id,
    eventType: row.event_type,
    label: row.label,
    offsetDays: row.offset_days,
    audience: typeof row.audience === 'string' ? JSON.parse(row.audience) : row.audience,
    channels: typeof row.channels === 'string' ? JSON.parse(row.channels) : row.channels,
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
  }
}

async function seedDefaultTriggers(organizationId) {
  for (let index = 0; index < DEFAULT_TRIGGERS.length; index += 1) {
    const trigger = DEFAULT_TRIGGERS[index]
    await db.execute(
      `INSERT INTO automation_triggers
        (organization_id, event_type, label, offset_days, audience, channels, sort_order, is_active)
       VALUES (?, 'InvoiceDue', ?, ?, ?, ?, ?, 1)`,
      [
        organizationId,
        trigger.label,
        trigger.offsetDays,
        JSON.stringify({ active: true, future: false, vacated: false }),
        JSON.stringify(defaultChannels(trigger.offsetDays)),
        index,
      ],
    )
  }
}

export async function listTriggers(organizationId) {
  const [rows] = await db.execute(
    'SELECT * FROM automation_triggers WHERE organization_id = ? ORDER BY sort_order, id',
    [organizationId],
  )
  if (!rows.length) {
    await seedDefaultTriggers(organizationId)
    const [seeded] = await db.execute(
      'SELECT * FROM automation_triggers WHERE organization_id = ? ORDER BY sort_order, id',
      [organizationId],
    )
    return seeded.map(mapTrigger)
  }
  return rows.map(mapTrigger)
}

export async function createTrigger(organizationId, payload) {
  const [[{ nextOrder }]] = await db.execute(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS nextOrder FROM automation_triggers WHERE organization_id = ?',
    [organizationId],
  )
  const [result] = await db.execute(
    `INSERT INTO automation_triggers
      (organization_id, event_type, label, offset_days, audience, channels, sort_order, is_active)
     VALUES (?, 'InvoiceDue', ?, ?, ?, ?, ?, ?)`,
    [
      organizationId,
      payload.label,
      Number(payload.offsetDays) || 0,
      JSON.stringify(payload.audience || { active: true, future: false, vacated: false }),
      JSON.stringify(payload.channels || { SMS: { active: false, body: '' }, Email: { active: false, subject: '', body: '' } }),
      nextOrder,
      payload.isActive === false ? 0 : 1,
    ],
  )
  const [rows] = await db.execute('SELECT * FROM automation_triggers WHERE id = ?', [result.insertId])
  return mapTrigger(rows[0])
}

export async function updateTrigger(organizationId, id, payload) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = [
    payload.label,
    Number(payload.offsetDays) || 0,
    JSON.stringify(payload.audience || { active: true, future: false, vacated: false }),
    JSON.stringify(payload.channels || { SMS: { active: false, body: '' }, Email: { active: false, subject: '', body: '' } }),
    payload.isActive === false ? 0 : 1,
    id,
  ]
  if (organizationId != null) params.push(organizationId)
  const [result] = await db.execute(
    `UPDATE automation_triggers SET label = ?, offset_days = ?, audience = ?, channels = ?, is_active = ?
     WHERE id = ? ${where}`,
    params,
  )
  if (!result.affectedRows) return null
  const [rows] = await db.execute('SELECT * FROM automation_triggers WHERE id = ?', [id])
  return mapTrigger(rows[0])
}

export async function deleteTrigger(organizationId, id) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  const params = organizationId != null ? [id, organizationId] : [id]
  const [result] = await db.execute(`DELETE FROM automation_triggers WHERE id = ? ${where}`, params)
  return result.affectedRows > 0
}

export async function reorderTriggers(organizationId, orderedIds) {
  const where = organizationId != null ? 'AND organization_id = ?' : ''
  for (let index = 0; index < orderedIds.length; index += 1) {
    const params = organizationId != null ? [index, orderedIds[index], organizationId] : [index, orderedIds[index]]
    await db.execute(`UPDATE automation_triggers SET sort_order = ? WHERE id = ? ${where}`, params)
  }
  return listTriggers(organizationId)
}
