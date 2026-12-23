import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL?.trim();
const sqlHost = process.env.SQL_HOST?.trim();
const sqlPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined;
const sqlDbName = process.env.SQL_DB_NAME?.trim();
const user = process.env.SQL_ADMIN_USER?.trim() || process.env.SQL_USER?.trim();
const password = process.env.SQL_ADMIN_PASSWORD?.trim() || process.env.SQL_PASSWORD?.trim();

if (!databaseUrl && (!sqlHost || !sqlDbName || !user || !password)) {
  throw new Error(
    'Provide either DATABASE_URL or SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER (or SQL_USER), and SQL_ADMIN_PASSWORD (or SQL_PASSWORD).',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: sqlHost!,
        ...(sqlPort ? { port: sqlPort } : {}),
        user: user!,
        password: password!,
        database: sqlDbName!,
        ssl: process.env.SQL_SSL === 'true',
      },
  verbose: true,
});
