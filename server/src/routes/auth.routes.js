import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { body, validationResult } from 'express-validator'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { findUserByEmail, findUserById, findUsersByEmail, setUserPassword, toSafeUser } from '../data/users.js'
import { requireAuth } from '../middleware/auth.js'
import { createOrganizationWithOwner } from '../repositories/organization.repository.js'
import { consumeAuthToken, createAuthToken, findValidAuthToken } from '../repositories/authToken.repository.js'
import { sendEmail } from '../integrations/smtp.client.js'
import { listIntegrations } from '../repositories/settings.repository.js'

async function loadSmtpCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'smtp')
  return integration?.isEnabled ? integration.configValues || {} : {}
}

export const authRouter = Router()

// A fixed, precomputed bcrypt hash (cost 12, matching every real password hash in this app)
// that never matches any real password. Comparing against it when an email has zero
// candidate accounts keeps login's response time the same as the "wrong password" case,
// closing the timing side-channel that would otherwise reveal whether an email exists at all.
const DUMMY_PASSWORD_HASH = '$2b$12$9TeYeDp.kp01Ee.jDqnYbONpjs0wADcz0CuAKnnkVJzLyMXdZX5qm'

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, orgId: user.organizationId, platformAdmin: user.isPlatformAdmin || undefined },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, issuer: 'razzoproperty-api', audience: 'razzoproperty-web' },
  )
}

function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, type: 'refresh' }, env.refreshTokenSecret, {
    expiresIn: env.refreshTokenExpiresIn,
    issuer: 'razzoproperty-api',
    audience: 'razzoproperty-web-refresh',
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
  res.cookie('razzoproperty.refreshToken', signRefreshToken(user), {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/api',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

// Email-first login. Email is unique per-organization in this schema, not globally, so the
// same email can legitimately belong to more than one account. This finds every Active
// candidate across all organizations and verifies the password against each one *before*
// revealing anything - org names are never disclosed pre-verification, closing the
// enumeration gap the old slug-first flow's role-picker endpoint had.
authRouter.post(
  '/login',
  [
    body('email').isEmail().withMessage('A valid email is required.'),
    body('password').isLength({ min: 1 }).withMessage('Password is required.'),
  ],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid login payload.', errors: result.array() })
    }

    const candidates = await findUsersByEmail(req.body.email)

    if (!candidates.length) {
      // No real candidates - still run a bcrypt comparison against a fixed decoy hash so
      // this path takes the same time as a genuine wrong-password rejection below.
      await bcrypt.compare(req.body.password, DUMMY_PASSWORD_HASH)
      return res.status(401).json({ message: 'Invalid email or password.' })
    }

    // Never short-circuit on the first match - every candidate gets checked so the response
    // time doesn't vary with *which* candidate (if any) matched, only with how many exist,
    // which is a far less sensitive signal than "does this email exist at all".
    const matches = []
    for (const candidate of candidates) {
      // eslint-disable-next-line no-await-in-loop
      if (await bcrypt.compare(req.body.password, candidate.passwordHash)) matches.push(candidate)
    }

    if (!matches.length) {
      return res.status(401).json({ message: 'Invalid email or password.' })
    }

    if (matches.length === 1) {
      const user = matches[0]
      setRefreshCookie(res, user)
      return res.json({ accessToken: signToken(user), user: toSafeUser(user) })
    }

    // Password matched more than one account - that's cryptographic proof of ownership of
    // each, so it's safe to name them now (never before this point). Issue a narrowly-scoped,
    // short-lived token that only /select-workspace will accept, rather than a real session.
    const selectionToken = jwt.sign(
      { purpose: 'workspace-selection', candidateUserIds: matches.map((candidate) => candidate.id) },
      env.jwtSecret,
      { expiresIn: '5m' },
    )
    return res.json({
      requiresWorkspaceSelection: true,
      selectionToken,
      workspaces: matches.map((candidate) => ({
        organizationId: candidate.organizationId,
        organizationName: candidate.organizationName,
        role: candidate.role,
      })),
    })
  },
)

authRouter.post(
  '/select-workspace',
  [
    body('selectionToken').notEmpty().withMessage('A selection token is required.'),
    body('organizationId').notEmpty().withMessage('An organization is required.'),
  ],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid request.', errors: result.array() })
    }

    let payload
    try {
      payload = jwt.verify(req.body.selectionToken, env.jwtSecret, { algorithms: ['HS256'] })
    } catch {
      return res.status(401).json({ message: 'This selection has expired. Please sign in again.' })
    }
    if (payload.purpose !== 'workspace-selection' || !Array.isArray(payload.candidateUserIds)) {
      return res.status(401).json({ message: 'This selection has expired. Please sign in again.' })
    }

    // Re-fetch every originally-matched candidate fresh and only accept the requested
    // organizationId if it belongs to one of them - never trust the organizationId on its
    // own, it must still be backed by a user id this token already proved the password for.
    const requestedOrgId = Number(req.body.organizationId)
    let selectedUser = null
    for (const candidateId of payload.candidateUserIds) {
      // eslint-disable-next-line no-await-in-loop
      const candidate = await findUserById(candidateId)
      if (candidate && candidate.organizationId === requestedOrgId && candidate.status === 'Active') {
        selectedUser = candidate
        break
      }
    }
    if (!selectedUser) {
      return res.status(401).json({ message: 'This selection has expired. Please sign in again.' })
    }

    setRefreshCookie(res, selectedUser)
    return res.json({ accessToken: signToken(selectedUser), user: toSafeUser(selectedUser) })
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
  const refreshToken = readCookie(req, 'razzoproperty.refreshToken')
  if (!refreshToken) return res.status(401).json({ message: 'Refresh token is required.' })

  try {
    const payload = jwt.verify(refreshToken, env.refreshTokenSecret, {
      algorithms: ['HS256'],
      issuer: 'razzoproperty-api',
      audience: 'razzoproperty-web-refresh',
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
  res.clearCookie('razzoproperty.refreshToken', { path: '/api' })
  res.status(204).end()
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

// Public, pre-auth: possessing the raw token IS the authorization, same trust model as any
// invite/reset link. Lets the acceptance page say "You've been invited to join <org>" before
// asking for a password.
authRouter.get('/invites/:token', async (req, res) => {
  const invite = await findValidAuthToken(req.params.token, 'invite')
  if (!invite || invite.status !== 'Invited') {
    return res.status(404).json({ message: 'This invitation link is invalid or has expired.' })
  }
  return res.json({
    fullName: invite.fullName,
    email: invite.email,
    role: invite.roleName,
    organizationName: invite.organizationName,
  })
})

authRouter.post(
  '/invites/:token/accept',
  [body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid request.', errors: result.array() })
    }
    const invite = await findValidAuthToken(req.params.token, 'invite')
    if (!invite || invite.status !== 'Invited') {
      return res.status(404).json({ message: 'This invitation link is invalid or has expired.' })
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12)
    await setUserPassword(invite.userId, passwordHash)
    await consumeAuthToken(invite.tokenId)

    const user = await findUserById(invite.userId)
    setRefreshCookie(res, user)
    return res.status(201).json({ accessToken: signToken(user), user: toSafeUser(user) })
  },
)

// Always returns the same generic message regardless of whether the email exists, how many
// organizations it's attached to, or any organization's name - none of that is safe to reveal
// before whoever is making this request has proven they control the inbox. One reset token
// (and one line in the email) is generated per matching account, so the email itself - not a
// UI picker - is what resolves the "same email, multiple orgs" ambiguity for a reset.
authRouter.post('/forgot-password', [body('email').isEmail()], async (req, res) => {
  const genericResponse = { message: 'If an account exists for this email, we\'ve sent password reset instructions.' }
  const result = validationResult(req)
  if (!result.isEmpty()) return res.json(genericResponse)

  const candidates = await findUsersByEmail(req.body.email)
  if (candidates.length) {
    const lines = []
    for (const candidate of candidates) {
      // eslint-disable-next-line no-await-in-loop
      const rawToken = await createAuthToken(candidate.id, 'password_reset', 60 * 60 * 1000)
      const resetUrl = `${env.clientAppUrl}/reset-password/${rawToken}`
      lines.push(`${candidate.organizationName}: ${resetUrl}`)
    }
    const body = `We received a request to reset your RazzoProperty password.\n\n${lines.join('\n')}\n\nEach link expires in 1 hour. If you didn't request this, you can ignore this email.`
    await sendEmail(await loadSmtpCredentials(candidates[0].organizationId), req.body.email, 'Reset your RazzoProperty password', body)
  }

  return res.json(genericResponse)
})

authRouter.post(
  '/reset-password/:token',
  [body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')],
  async (req, res) => {
    const result = validationResult(req)
    if (!result.isEmpty()) {
      return res.status(400).json({ message: 'Invalid request.', errors: result.array() })
    }
    const reset = await findValidAuthToken(req.params.token, 'password_reset')
    if (!reset || reset.status !== 'Active') {
      return res.status(404).json({ message: 'This password reset link is invalid or has expired.' })
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12)
    await setUserPassword(reset.userId, passwordHash)
    await consumeAuthToken(reset.tokenId)

    const user = await findUserById(reset.userId)
    setRefreshCookie(res, user)
    return res.json({ accessToken: signToken(user), user: toSafeUser(user) })
  },
)
