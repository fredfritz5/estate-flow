import dotenv from 'dotenv'

dotenv.config()

export const env = {
  port: Number(process.env.PORT || 4000),
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim()),
  jwtSecret:
    process.env.JWT_SECRET ||
    'development-only-secret-change-before-production-please',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  refreshTokenSecret:
    process.env.REFRESH_TOKEN_SECRET ||
    'development-refresh-secret-change-before-production',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
  dbHost: process.env.DB_HOST || '127.0.0.1',
  dbPort: Number(process.env.DB_PORT || 3306),
  dbName: process.env.DB_NAME || 'razzoproperty',
  dbUser: process.env.DB_USER || 'root',
  dbPassword: process.env.DB_PASSWORD || '',
  dbPoolSize: Number(process.env.DB_POOL_SIZE || 10),
  isProduction: process.env.NODE_ENV === 'production',
}
