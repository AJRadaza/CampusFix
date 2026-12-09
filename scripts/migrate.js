import { applySchema } from './apply-schema.js';
import { pool } from '../server/src/config/database.js';
try {
  await applySchema(pool);
  console.log('Schema applied successfully.');
} finally {
  await pool.end();
}
