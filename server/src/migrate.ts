import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pool } from './db.js';

const client = await pool.connect();

try {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const migrationDirectory = join(process.cwd(), 'migrations');
  const migrationNames = (await readdir(migrationDirectory))
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));

  for (const migrationName of migrationNames) {
    const applied = await client.query(
      'SELECT 1 FROM schema_migrations WHERE name = $1', [migrationName],
    );
    if (applied.rowCount) continue;

    const sql = await readFile(join(migrationDirectory, migrationName), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migrationName]);
      await client.query('COMMIT');
      console.log(`Applied ${migrationName}.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
  console.log('Database migrations are up to date.');
} finally {
  client.release();
  await pool.end();
}
