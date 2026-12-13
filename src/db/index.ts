import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER);
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>;

let initializedDb: DrizzleDb | undefined;
if (isPostgresConfigured()) {
  try {
    initializedDb = drizzle(createPool(), { schema });
  } catch (err) {
    console.warn('Database not connected — using in-memory fallback:', err);
  }
}

const noOpDbProxy = new Proxy({} as DrizzleDb, {
  get(_target, prop) {
    if (prop === 'transaction') {
      return async () => {
        throw new Error('PostgreSQL is not configured.');
      };
    }
    return () => {
      throw new Error('PostgreSQL is not configured.');
    };
  },
});

export const db: DrizzleDb = initializedDb ?? noOpDbProxy;

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}
