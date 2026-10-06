import cron from 'node-cron'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { checkDatabase } from './config/database.js'
import { runReminderSweepForAllOrganizations } from './services/smsReminder.service.js'
import { applyLateFees, generateDueInvoices } from './repositories/billing.repository.js'

if (process.argv.includes('--check')) {
  createApp()
  try {
    await checkDatabase()
    console.log('API boot and MySQL connection check passed.')
    process.exit(0)
  } catch (error) {
    console.error(`API check failed: ${error.code || error.message}`)
    process.exit(1)
  }
}

const app = createApp()

try {
  await checkDatabase()
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`RazzoProperty API listening on port: ${env.port}`)
  })

  // Fires on one global daily schedule; each organization's own rent_collection.recipients
  // "enabled" flag decides whether it participates (see smsReminder.service.js).
  if (process.env.NODE_ENV !== 'test') {
    // Runs an hour ahead of the reminder sweep so a rent invoice due today already exists
    // by the time that sweep runs and can be matched against the due-today reminder stage.
    cron.schedule('0 7 * * *', () => {
      generateDueInvoices()
        .then((results) => console.log('Invoice generation complete:', JSON.stringify(results)))
        .catch((error) => console.error('Invoice generation failed:', error.message))
      applyLateFees()
        .then((results) => console.log('Late fee sweep complete:', JSON.stringify(results)))
        .catch((error) => console.error('Late fee sweep failed:', error.message))
    })

    cron.schedule('0 8 * * *', () => {
      runReminderSweepForAllOrganizations()
        .then((results) => console.log('SMS reminder sweep complete:', JSON.stringify(results)))
        .catch((error) => console.error('SMS reminder sweep failed:', error.message))
    })
  }
} catch (error) {
  console.error(`MySQL connection failed: ${error.code || error.message}`)
  process.exit(1)
}
