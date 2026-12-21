import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env['DATABASE_URL']?.trim() || process.env['SQL_HOST']?.trim());
}

function buildPoolConfig(): PoolConfig {
  const databaseUrl = process.env['DATABASE_URL']?.trim();
  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      databaseUrl.includes('sslmode=disable');
    return {
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: process.env['VERCEL'] ? 3 : 10,
      connectionTimeoutMillis: 25000,
      idleTimeoutMillis: 30000,
    };
  }

  const sqlHost = process.env['SQL_HOST']?.trim();
  const useSsl = process.env['SQL_SSL'] === 'true';
  const port = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;

  return {
    host: sqlHost,
    ...(port && Number.isFinite(port) ? { port } : {}),
    user: process.env['SQL_USER'],
    password: process.env['SQL_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: process.env['VERCEL'] ? 3 : 10,
    connectionTimeoutMillis: 25000,
    idleTimeoutMillis: 30000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
