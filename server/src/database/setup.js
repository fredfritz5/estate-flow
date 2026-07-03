import { db } from '../config/database.js'
import { runMigrations } from './migrate.js'
import { seedDatabase } from './seed.js'

try {
  await runMigrations()
  await seedDatabase()
  console.log('MySQL setup complete.')
} catch (error) {
  console.error('MySQL setup failed:', error.message)
  process.exitCode = 1
} finally {
  await db.end()
}
