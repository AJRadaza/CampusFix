import { readdir, readFile } from 'node:fs/promises';

const database = new URL('../database/', import.meta.url);

export async function applySchema(connection) {
  const migrations = await readdir(new URL('migrations/', database));
  const files = [
    'schema.sql',
    ...migrations
      .filter((file) => file.endsWith('.sql'))
      .sort()
      .map((file) => `migrations/${file}`),
  ];
  for (const file of files) {
    const sql = await readFile(new URL(file, database), 'utf8');
    for (const statement of sql
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)) {
      await connection.query(statement);
    }
  }
}
