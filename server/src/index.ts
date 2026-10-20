import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env' });
import app from './app.js';
import { assertConfiguration } from './config.js';
import { pool } from './db.js';
import { runMigrations } from './migrate.js';

const port = Number(process.env.PORT ?? 3001);

assertConfiguration();

// Automatically ensure PostgreSQL database schema is migrated on startup
try {
  await runMigrations();
} catch (migErr) {
  console.error('Failed to run database migrations on startup:', migErr);
  process.exit(1);
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${port}`);
});

process.on('SIGTERM', () => {
  void pool.end();
});
