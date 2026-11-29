import { writeFile } from 'node:fs/promises';
import { pool } from '../server/src/config/database.js';
try {
  const [columns] = await pool.execute(
    'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_KEY,COLUMN_DEFAULT,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,ORDINAL_POSITION',
    [process.env.DB_NAME || 'campusfix'],
  );
  const [keys] = await pool.execute(
    'SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,COLUMN_NAME',
    [process.env.DB_NAME || 'campusfix'],
  );
  let text =
    '# CampusFix data dictionary\n\nGenerated from the verified MySQL schema. No row data or credentials are included.\n\n';
  for (const table of new Set(columns.map((c) => c.TABLE_NAME))) {
    text += `## ${table}\n\n| Column | Type | Nullable | Key | Default / extra | Relationship |\n| --- | --- | --- | --- | --- | --- |\n`;
    for (const c of columns.filter((c) => c.TABLE_NAME === table)) {
      const fk = keys.find((k) => k.TABLE_NAME === table && k.COLUMN_NAME === c.COLUMN_NAME);
      text += `| ${c.COLUMN_NAME} | ${c.COLUMN_TYPE} | ${c.IS_NULLABLE} | ${c.COLUMN_KEY || '—'} | ${c.COLUMN_DEFAULT ?? 'NULL / none'} ${c.EXTRA || ''} | ${fk ? `${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME}` : '—'} |\n`;
    }
    text += '\n';
  }
  text +=
    '## Field handling\n\nNames and emails identify fictional accounts. Password hashes, session-token hashes and reset-token hashes are sensitive authentication material and are never returned by normal record endpoints. Reports hold facility descriptions and location references. Notes describe maintenance decisions. Audit details contain action metadata, not passwords or full request bodies. Image data contains a re-encoded JPEG with source metadata removed. Server session time zones are UTC; the UI displays Asia/Manila.\n';
  await writeFile(new URL('../docs/data-dictionary.md', import.meta.url), text);
  console.log(
    `Data dictionary generated for ${columns.length} columns and ${keys.length} foreign keys.`,
  );
} finally {
  await pool.end();
}
