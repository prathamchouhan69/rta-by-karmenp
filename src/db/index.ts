import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  const hasUrl = Boolean(process.env.DATABASE_URL?.trim());
  const hasStructured = Boolean(
    process.env.SQL_HOST?.trim() && process.env.SQL_DB_NAME?.trim() && process.env.SQL_USER?.trim(),
  );
  return hasUrl || hasStructured;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      Boolean(databaseUrl && /sslmode=(require|verify-full|verify-ca)/i.test(databaseUrl));

    global._postgresPool = databaseUrl
      ? new Pool({
          connectionString: databaseUrl,
          max: 10,
          connectionTimeoutMillis: 15000,
          ...(useSsl ? { ssl: { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}),
        })
      : new Pool({
          host: process.env.SQL_HOST,
          port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          max: 10,
          connectionTimeoutMillis: 15000,
          ...(useSsl ? { ssl: { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}),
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
    console.error('PostgreSQL pool initialization failed:', err);
  }
}

const unconfiguredDbProxy = new Proxy({} as DrizzleDb, {
  get(_target, prop) {
    const fail = () => {
      throw new Error(
        'PostgreSQL is not configured. Provide DATABASE_URL or SQL_HOST/SQL_DB_NAME/SQL_USER in server environment variables.',
      );
    };
    if (prop === 'transaction') return async () => fail();
    return fail;
  },
});

export const db: DrizzleDb = initializedDb ?? unconfiguredDbProxy;

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}
