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
  }
}

export async function findUserByEmail(email) {
  const [rows] = await db.execute(
    'SELECT id, full_name, email, password_hash, role_name, status FROM users WHERE email = ? LIMIT 1',
    [email.toLowerCase()],
  )
  return mapUser(rows[0])
}

export async function findUserById(id) {
  const [rows] = await db.execute(
    'SELECT id, full_name, email, password_hash, role_name, status FROM users WHERE id = ? LIMIT 1',
    [id],
  )
  return mapUser(rows[0])
}
