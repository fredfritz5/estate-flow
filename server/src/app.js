import compression from 'compression'
import cors from 'cors'
import express from 'express'
import path from 'node:path'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import morgan from 'morgan'
import { env } from './config/env.js'
import { errorHandler, notFound } from './middleware/error.js'
import { auditMutations } from './middleware/audit.js'
import { authRouter } from './routes/auth.routes.js'
import { dashboardRouter } from './routes/dashboard.routes.js'
import { documentsRouter } from './routes/documents.routes.js'
import { importRouter } from './routes/import.routes.js'
import { lookupsRouter } from './routes/lookups.routes.js'
import { accountingRouter, maintenanceRouter, reportsRouter, salesRouter } from './routes/modules.routes.js'
import { ownersRouter } from './routes/owners.routes.js'
import { platformRouter } from './routes/platform.routes.js'
import { rbacRouter } from './routes/rbac.routes.js'
import { propertiesRouter } from './routes/properties.routes.js'
import { rentalRouter } from './routes/rental.routes.js'
import { settingsRouter } from './routes/settings.routes.js'
import { workflowRouter } from './routes/workflow.routes.js'

function isAllowedOrigin(origin) {
  if (!origin || env.clientOrigins.includes(origin)) return true
  if (env.isProduction) return false

  try {
    const { hostname } = new URL(origin)
    return ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(hostname)
  } catch {
    return false
  }
}

export function createApp() {
  const app = express()
  app.set('trust proxy',1)
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }))
  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) return callback(null, true)
        const error = new Error(`Origin is not allowed by CORS: ${origin}`)
        error.status = 403
        return callback(error)
      },
      credentials: true,
    }),
  )
  app.use(compression())
  app.use(express.json({ limit: '1mb' }))
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')))
  app.use(morgan(env.isProduction ? 'combined' : 'dev'))
  app.use(auditMutations)
  app.use(
    ['/api/auth', '/api/v1/auth'],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 100,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  )

  app.get('/health', (req, res) => {
    res.json({ ok: true, service: 'razzoproperty-api' })
  })

  app.get('/api/v1/health', (req, res) => {
    res.json({ ok: true, service: 'razzoproperty-api', version: 'v1' })
  })

  app.use('/api/v1/auth', authRouter)
  app.use('/api/v1/dashboard', dashboardRouter)
  app.use('/api/v1/lookups', lookupsRouter)
  app.use('/api/v1/rbac', rbacRouter)
  app.use('/api/v1/owners', ownersRouter)
  app.use('/api/v1/platform', platformRouter)
  app.use('/api/v1/properties', propertiesRouter)
  app.use('/api/v1/sales', salesRouter)
  app.use('/api/v1/accounting', accountingRouter)
  app.use('/api/v1/maintenance', maintenanceRouter)
  app.use('/api/v1/reports', reportsRouter)
  app.use('/api/v1/rentals', rentalRouter)
  app.use('/api/v1/documents', documentsRouter)
  app.use('/api/v1/imports', importRouter)
  app.use('/api/v1/settings', settingsRouter)
  app.use('/api/v1/workflows', workflowRouter)

  // Temporary compatibility aliases while clients migrate to the versioned API.
  app.use('/api/auth', authRouter)
  app.use('/api/rbac', rbacRouter)

  app.use(notFound)
  app.use(errorHandler)

  return app
}
