import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { body, validationResult } from 'express-validator'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { demoCredentials, findUserByEmail, findUserById, toSafeUser } from '../data/users.js'
import { requireAuth } from '../middleware/auth.js'
import {
  createOrganizationWithOwner,
  findOrganizationBySlug,
  listActiveOrganizations,
  listActiveRoleNamesForOrganization,
} from '../repositories/organization.repository.js'

export const authRouter = Router()

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, orgId: user.organizationId, platformAdmin: user.isPlatformAdmin || undefined },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, issuer: 'estateflow-api', audience: 'estateflow-web' },
  )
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
    body('organizationSlug').trim().notEmpty().withMessage('Your organization workspace is required.'),
    body('email').isEmail().withMessage('A valid email is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password is required.'),
  ],
  async (req, res) => {
    const result = validationResult(req)

    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid login payload.', errors: result.array() })
    }

    const organization = await findOrganizationBySlug(req.body.organizationSlug)
    if (!organization || organization.status !== 'Active') {
      return res.status(401).json({ message: 'Invalid organization, email, or password.' })
    }

    const user = await findUserByEmail(req.body.email, { organizationId: organization.id })
    const passwordMatches = user
      ? await bcrypt.compare(req.body.password, user.passwordHash)
      : false

    if (!user || !passwordMatches || user.status !== 'Active') {
      return res.status(401).json({ message: 'Invalid organization, email, or password.' })
    }

    setRefreshCookie(res, user)
    return res.json({
      accessToken: signToken(user),
      user: toSafeUser(user),
    })
  },
)

authRouter.post(
  '/platform-login',
  [
    body('email').isEmail().withMessage('A valid email is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password is required.'),
  ],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid login payload.', errors: result.array() })
    }

    const user = await findUserByEmail(req.body.email, { platformOnly: true })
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

authRouter.post(
  '/signup',
  [
    body('organizationName').trim().notEmpty().withMessage('Organization name is required.'),
    body('fullName').trim().notEmpty().withMessage('Your full name is required.'),
    body('email').isEmail().withMessage('A valid email is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
  ],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid signup payload.', errors: result.array() })
    }

    const { organizationId, organizationSlug, userId } = await createOrganizationWithOwner(req.body)
    const user = await findUserById(userId)
    setRefreshCookie(res, user)
    return res.status(201).json({
      accessToken: signToken(user),
      user: toSafeUser(user),
      organizationId,
      organizationSlug,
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
    if (!user.isPlatformAdmin && user.organizationStatus !== 'Active') {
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

// Public, pre-auth lookup so someone signing in can pick their workspace by name rather
// than guess a slug. Deliberately minimal payload (name + slug only) - no counts/status/
// dates, which stay reserved for the platform admin console.
authRouter.get('/organizations', async (req, res) => {
  const organizations = await listActiveOrganizations()
  res.json({ data: organizations.map(({ name, slug }) => ({ name, slug })) })
})

// Public, pre-auth lookup: which roles actually have an account in this organization, so the
// login flow only offers roles the org's admin has actually set up via Settings > Add user.
authRouter.get('/organizations/:slug/roles', async (req, res) => {
  const organization = await findOrganizationBySlug(req.params.slug)
  if (!organization || organization.status !== 'Active') {
    return res.json({ data: [] })
  }
  const roles = await listActiveRoleNamesForOrganization(organization.id)
  res.json({ data: roles })
})
