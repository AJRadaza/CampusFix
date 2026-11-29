import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/database.js';
const server = app.listen(env.port, '0.0.0.0', () =>
  console.log(`CampusFix API listening on http://localhost:${env.port}`),
);
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
