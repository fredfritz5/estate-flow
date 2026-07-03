import { createApp } from './app.js'
import { env } from './config/env.js'
import { checkDatabase } from './config/database.js'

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
} catch (error) {
  console.error(`MySQL connection failed: ${error.code || error.message}`)
  process.exit(1)
}
