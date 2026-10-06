import crypto from 'node:crypto'
import { db } from '../config/database.js'

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

// Generates the raw token (what goes in the email link) and stores only its hash - the raw
// value never touches the database, matching how a password itself is never stored.
export async function createAuthToken(userId, purpose, expiresInMs) {
  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashToken(rawToken)
  const expiresAt = new Date(Date.now() + expiresInMs)
  await db.execute(
    `INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, ?)`,
    [userId, purpose, tokenHash, expiresAt],
  )
  return rawToken
}

// Looks up a token by its raw value (hashing it to compare, same as a password check never
// comparing plaintext) - only returns a row that is the right purpose, unexpired, and not
// already consumed. Joins the owning user so callers don't need a second query.
export async function findValidAuthToken(rawToken, purpose) {
  const tokenHash = hashToken(rawToken)
  const [rows] = await db.execute(
    `SELECT at.id, at.user_id, at.expires_at,
      u.id AS user_id_check, u.full_name, u.email, u.role_name, u.organization_id, u.status,
      o.name AS organization_name
     FROM auth_tokens at
     JOIN users u ON u.id = at.user_id
     LEFT JOIN organizations o ON o.id = u.organization_id
     WHERE at.token_hash = ? AND at.purpose = ? AND at.consumed_at IS NULL AND at.expires_at > NOW()
     LIMIT 1`,
    [tokenHash, purpose],
  )
  if (!rows[0]) return null
  return {
    tokenId: rows[0].id,
    userId: rows[0].user_id,
    fullName: rows[0].full_name,
    email: rows[0].email,
    roleName: rows[0].role_name,
    organizationId: rows[0].organization_id,
    organizationName: rows[0].organization_name,
    status: rows[0].status,
  }
}

// Marks the token spent without deleting it - keeps an audit trail of when invites/resets
// were actually used. Returns false if it was already consumed (double-submit protection).
export async function consumeAuthToken(tokenId) {
  const [result] = await db.execute(
    `UPDATE auth_tokens SET consumed_at = NOW() WHERE id = ? AND consumed_at IS NULL`,
    [tokenId],
  )
  return result.affectedRows > 0
}
