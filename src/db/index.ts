import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';

const databaseUrl = process.env.DATABASE_URL;

if(!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not set');
}

const connectionUrl = new URL(databaseUrl);
connectionUrl.searchParams.set("uselibpqcompat", "true");
connectionUrl.searchParams.set("sslmode", "require");

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: connectionUrl.toString(),
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle({client: pool});