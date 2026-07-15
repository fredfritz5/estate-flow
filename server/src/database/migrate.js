import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from '../config/database.js'

const currentFile = fileURLToPath(import.meta.url)
const migrationsDirectory = path.resolve(path.dirname(currentFile), '../../migrations')

export async function runMigrations() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `)

  const files = (await fs.readdir(migrationsDirectory))
    .filter((file) => file.endsWith('.sql'))
    .sort()
  const [appliedRows] = await db.query('SELECT name FROM schema_migrations')
  const applied = new Set(appliedRows.map((row) => row.name))

  for (const file of files) {
    if (applied.has(file)) continue
    const sql = await fs.readFile(path.join(migrationsDirectory, file), 'utf8')
    const connection = await db.getConnection()
    try {
      await connection.beginTransaction()
      await connection.query(sql)
      await connection.execute('INSERT INTO schema_migrations (name) VALUES (?)', [file])
      await connection.commit()
      console.log(`Applied migration: ${file}`)
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  runMigrations()
    .then(() => console.log('Database migrations complete.'))
    .catch((error) => {
      console.error('Database migration failed:', error.message)
      process.exitCode = 1
    })
    .finally(() => db.end())
}
