import { db } from '../config/database.js'

const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const sensitiveKeys = new Set(['password', 'temporaryPassword', 'token', 'accessToken', 'refreshToken'])

function safeDetails(body) {
  if (!body || typeof body !== 'object') return null
  return Object.fromEntries(
    Object.entries(body)
      .filter(([key]) => !sensitiveKeys.has(key))
      .map(([key, value]) => [key, Array.isArray(value) ? `[${value.length} items]` : value]),
  )
}

export function auditMutations(req, res, next) {
  if (!mutatingMethods.has(req.method)) return next()

  res.on('finish', () => {
    if (!req.user || res.statusCode >= 400) return
    const segments = req.path.split('/').filter(Boolean)
    const entityType = segments[0] || req.baseUrl.split('/').filter(Boolean).at(-1) || 'api'
    const entityId = req.params?.id || segments.find((segment) => /^\d+$/.test(segment)) || null
    const organizationId = req.user.isPlatformAdmin
      ? (req.query?.organizationId || req.body?.organizationId || null)
      : req.user.organizationId
    db.execute(
      `INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        organizationId,
        req.user.id,
        `${req.method} ${req.baseUrl}${req.route?.path || req.path}`,
        entityType,
        entityId,
        JSON.stringify({ statusCode: res.statusCode, body: safeDetails(req.body) }),
      ],
    ).catch((error) => console.error('Audit log write failed:', error.message))
  })

  return next()
}
