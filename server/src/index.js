import cron from 'node-cron'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { checkDatabase } from './config/database.js'
import { runReminderSweepForAllOrganizations } from './services/smsReminder.service.js'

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
  app.listen(env.port, () => {
    console.log(`EstateFlow API listening on http://localhost:${env.port}`)
  })

  // Fires on one global daily schedule; each organization's own sms_reminders.config.enabled
  // flag decides whether it participates (see smsReminder.service.js). Per-organization custom
  // cron expressions are stored for future use but not independently scheduled yet.
  if (process.env.NODE_ENV !== 'test') {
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
