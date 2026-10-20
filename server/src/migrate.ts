import 'dotenv/config';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';

export async function runMigrations(): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Locate migrations directory across various deployment environments
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const candidateDirs = [
      join(__dirname, '..', 'migrations'),
      join(process.cwd(), 'migrations'),
      join(process.cwd(), 'server', 'migrations'),
    ];
    const migrationDirectory = candidateDirs.find((dir) => existsSync(dir));
    if (!migrationDirectory) {
      console.warn('No migrations directory found in candidate paths:', candidateDirs);
      return;
    }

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
        console.log(`Applied migration ${migrationName}.`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
    console.log('Database migrations are up to date.');
  } finally {
    client.release();
  }
}

// If executed directly from CLI:
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMigrations()
    .then(() => pool.end())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
