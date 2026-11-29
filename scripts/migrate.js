import { readFile } from 'node:fs/promises';
import { pool } from '../server/src/config/database.js';
try {
  const sql = await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8');
  for (const statement of sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    await pool.query(statement);
  console.log('Schema applied successfully.');
} finally {
  await pool.end();
}
