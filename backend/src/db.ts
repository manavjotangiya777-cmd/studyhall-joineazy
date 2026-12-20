import { Pool } from 'pg'
import { readFileSync } from 'node:fs'

export function connect() {
  const env = process.env
  if (!env.DATABASE_URL && !env.POSTGRES_PASSWORD) throw new Error('Database credentials missing')
  return new Pool(env.DATABASE_URL ? { connectionString: env.DATABASE_URL } : {
    host: env.DB_HOST ?? '127.0.0.1', port: 5432, user: 'dashboard', database: 'dashboard',
    password: env.POSTGRES_PASSWORD, connectionTimeoutMillis: 5000
  })
}

export async function migrate(pool: Pool) {
  await pool.query(readFileSync(new URL('../db/002_sessions.sql', import.meta.url), 'utf8'))
}
