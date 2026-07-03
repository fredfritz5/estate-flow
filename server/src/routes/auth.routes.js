import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { body, validationResult } from 'express-validator'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { demoCredentials, findUserByEmail, findUserById, toSafeUser } from '../data/users.js'
import { requireAuth } from '../middleware/auth.js'

export const authRouter = Router()

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    issuer: 'estateflow-api',
    audience: 'estateflow-web',
  })
}

function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, type: 'refresh' }, env.refreshTokenSecret, {
    expiresIn: env.refreshTokenExpiresIn,
    issuer: 'estateflow-api',
    audience: 'estateflow-web-refresh',
  })
}

function readCookie(req, name) {
  const cookies = Object.fromEntries(
    (req.get('cookie') || '')
      .split(';')
      .map((part) => part.trim().split('='))
      .filter(([key]) => key),
  )
  return cookies[name] ? decodeURIComponent(cookies[name]) : null
}

function setRefreshCookie(res, user) {
  res.cookie('estateflow.refreshToken', signRefreshToken(user), {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/api',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

authRouter.post(
  '/login',
  [
    body('email').isEmail().withMessage('A valid email is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password is required.'),
  ],
  async (req, res) => {
    const result = validationResult(req)

    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid login payload.', errors: result.array() })
    }

    const user = await findUserByEmail(req.body.email)
    const passwordMatches = user
      ? await bcrypt.compare(req.body.password, user.passwordHash)
      : false

    if (!user || !passwordMatches || user.status !== 'Active') {
      return res.status(401).json({ message: 'Invalid email or password.' })
    }

    setRefreshCookie(res, user)
    return res.json({
      accessToken: signToken(user),
      user: toSafeUser(user),
    })
  },
)

authRouter.post('/refresh', async (req, res) => {
  const refreshToken = readCookie(req, 'estateflow.refreshToken')
  if (!refreshToken) return res.status(401).json({ message: 'Refresh token is required.' })

  try {
    const payload = jwt.verify(refreshToken, env.refreshTokenSecret, {
      issuer: 'estateflow-api',
      audience: 'estateflow-web-refresh',
    })
    const user = await findUserById(payload.sub)
    if (!user || user.status !== 'Active' || payload.type !== 'refresh') {
      return res.status(401).json({ message: 'Refresh session is invalid.' })
    }
    setRefreshCookie(res, user)
    return res.json({ accessToken: signToken(user) })
  } catch {
    return res.status(401).json({ message: 'Refresh token is invalid or expired.' })
  }
})

authRouter.post('/logout', (req, res) => {
  res.clearCookie('estateflow.refreshToken', { path: '/api' })
  res.status(204).end()
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

authRouter.get('/demo-users', (req, res) => {
  res.json({ ...demoCredentials })
})
