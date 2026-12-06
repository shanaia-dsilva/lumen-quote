import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(6829201)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)');
  for (const name of (await readdir(new URL('../db/', import.meta.url))).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
    if ((await client.query('SELECT 1 FROM schema_migrations WHERE version=$1', [name])).rowCount) continue;
    await client.query(await readFile(new URL('../db/' + name, import.meta.url), 'utf8'));
    await client.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
    console.log('Applied', name);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
