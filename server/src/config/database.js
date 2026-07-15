import mysql from 'mysql2/promise'
import { env } from './env.js'

export const db = mysql.createPool({
  host: env.dbHost,
  port: env.dbPort,
  database: env.dbName,
  user: env.dbUser,
  password: env.dbPassword,
  connectionLimit: env.dbPoolSize,
  waitForConnections: true,
  enableKeepAlive: true,
  decimalNumbers: true,
  multipleStatements: true,
})

export async function checkDatabase() {
  await db.execute('SELECT 1')
}
