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
    const payload = jwt.verify(token, env.jwtSecret)
    const user = await findUserById(payload.sub)

    if (!user || user.status !== 'Active') {
      return res.status(401).json({ message: 'User session is no longer valid.' })
    }

    req.user = toSafeUser(user)
    return next()
  } catch {
    return res.status(401).json({ message: 'Authentication token is invalid or expired.' })
  }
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
