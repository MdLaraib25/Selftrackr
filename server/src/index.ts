import 'dotenv/config';
import app from './app.js';
import { assertConfiguration } from './config.js';
import { pool } from './db.js';

const port = Number(process.env.PORT ?? 3001);

assertConfiguration();

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

process.on('SIGTERM', () => {
  void pool.end();
});
