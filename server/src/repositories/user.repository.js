import { db } from '../config/database.js'

function mapUser(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role_name,
    status: row.status,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationStatus: row.organization_status,
    isPlatformAdmin: Boolean(row.is_platform_admin),
  }
}

const userSelect = `
  SELECT u.id, u.full_name, u.email, u.password_hash, u.role_name, u.status,
    u.organization_id, u.is_platform_admin, o.name AS organization_name, o.status AS organization_status
  FROM users u
  LEFT JOIN organizations o ON o.id = u.organization_id
`

// Email is unique per-organization (or globally among platform admins), not globally,
// so a lookup must be told which scope to search: either a specific organizationId
// (normal org-member login) or platformOnly (Razzo staff login).
export async function findUserByEmail(email, { organizationId, platformOnly } = {}) {
  if (platformOnly) {
    const [rows] = await db.execute(
      `${userSelect} WHERE u.email = ? AND u.is_platform_admin = 1 LIMIT 1`,
      [email.toLowerCase()],
    )
    return mapUser(rows[0])
  }
  if (!organizationId) return null
  const [rows] = await db.execute(
    `${userSelect} WHERE u.email = ? AND u.organization_id = ? LIMIT 1`,
    [email.toLowerCase(), organizationId],
  )
  return mapUser(rows[0])
}

export async function findUserById(id) {
  const [rows] = await db.execute(`${userSelect} WHERE u.id = ? LIMIT 1`, [id])
  return mapUser(rows[0])
}

// Email-first login's starting point: every Active, non-platform account with this email,
// across every organization - deliberately not scoped to one org, since the whole point is
// figuring out which org(s) this email even belongs to. Callers must verify the password
// against each candidate themselves before trusting or revealing anything about them.
export async function findUsersByEmail(email) {
  const [rows] = await db.execute(
    `${userSelect} WHERE u.email = ? AND u.status = 'Active' AND u.is_platform_admin = 0`,
    [email.toLowerCase()],
  )
  return rows.map(mapUser)
}

// Invite acceptance and password reset both end with "set a real password hash and make sure
// the account is usable" - the only difference is an invited user also needs status flipped
// to Active, which this does unconditionally (a no-op for an already-Active password reset).
export async function setUserPassword(userId, passwordHash) {
  await db.execute(`UPDATE users SET password_hash = ?, status = 'Active' WHERE id = ?`, [passwordHash, userId])
}
