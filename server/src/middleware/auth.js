import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { findUserById, toSafeUser } from '../data/users.js'

export async function requireAuth(req, res, next) {
  const header = req.get('authorization')
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ message: 'Authentication token is required.' })
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'razzoproperty-api',
      audience: 'razzoproperty-web',
    })
    const user = await findUserById(payload.sub)

    if (!user || user.status !== 'Active') {
      return res.status(401).json({ message: 'User session is no longer valid.' })
    }
    if (!user.isPlatformAdmin && user.organizationStatus !== 'Active') {
      return res.status(401).json({ message: 'User session is no longer valid.' })
    }

    req.user = toSafeUser(user)
    return next()
  } catch {
    return res.status(401).json({ message: 'Authentication token is invalid or expired.' })
  }
}

export function requirePlatformAdmin(req, res, next) {
  if (!req.user?.isPlatformAdmin) {
    return res.status(403).json({ message: 'Platform administrator access is required.' })
  }

  return next()
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user?.permissions?.includes(permission)) {
      return res.status(403).json({
        message: 'You do not have permission to perform this action.',
        requiredPermission: permission,
      })
    }

    return next()
  }
}

// The single trust boundary for tenant scoping: only a platform admin may act outside
// their own organization, and only when they explicitly ask to (via organizationId in
// the query/body). Every route handler should call this once and pass the result down
// to repositories rather than re-deriving org scope itself.
export function resolveOrgScope(req) {
  if (req.user?.isPlatformAdmin) {
    const requested = req.query?.organizationId || req.body?.organizationId
    return requested ? Number(requested) : null
  }
  return req.user?.organizationId ?? null
}
