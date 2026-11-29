// A backup is useful only after a restore succeeds. Never restore over the source database.
import mysql from 'mysql2/promise';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import '../server/src/config/env.js';
const stored = JSON.parse(
  await readFile(new URL('../.local/mysql-admin.json', import.meta.url), 'utf8').catch(
    () => '{"password":null}',
  ),
);
const password = process.env.DB_ADMIN_PASSWORD || stored.password;
if (!password) throw new Error('A backup administrator account is required.');
const source = process.env.DB_NAME || 'campusfix';
if (!/^[a-zA-Z0-9_]+$/.test(source)) throw new Error('Invalid database name.');
const host = process.env.DB_HOST || '127.0.0.1',
  port = process.env.DB_PORT || '3306',
  user = process.env.DB_ADMIN_USER || 'root';
const args = ['--host', host, '--port', port, '--user', user];
const dump = spawnSync(
  'mysqldump',
  [
    ...args,
    '--single-transaction',
    '--hex-blob',
    '--no-tablespaces',
    '--set-gtid-purged=OFF',
    '--skip-comments',
    source,
  ],
  { env: { ...process.env, MYSQL_PWD: password }, maxBuffer: 64 * 1024 * 1024 },
);
if (dump.status !== 0)
  throw new Error(
    'mysqldump failed. Check that official MySQL client tools are installed and the backup account can read the database.',
  );
const admin = await mysql.createConnection({ host, port: Number(port), user, password });
const target = `campusfix_restore_${randomBytes(5).toString('hex')}`;
const evidence = {
  testedAt: new Date().toISOString(),
  source,
  method: 'Logical dump restored into a fresh isolated database',
  tables: [],
  passed: false,
};
try {
  await admin.query(`CREATE DATABASE ${target} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const restore = spawnSync('mysql', [...args, target], {
    input: dump.stdout,
    env: { ...process.env, MYSQL_PWD: password },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (restore.status !== 0) throw new Error('Restore failed.');
  await admin.query("SET time_zone='+00:00'");
  const [tables] = await admin.query(
    'SELECT TABLE_NAME AS name FROM information_schema.tables WHERE TABLE_SCHEMA=? AND TABLE_TYPE=? ORDER BY TABLE_NAME',
    [source, 'BASE TABLE'],
  );
  for (const { name } of tables) {
    if (!/^[a-z_]+$/.test(name)) throw new Error('Unexpected table name.');
    const hashes = [];
    let count;
    for (const db of [source, target]) {
      const [rows] = await admin.query(`SELECT * FROM ${db}.${name}`);
      const canonical = rows
        .map((row) => JSON.stringify(row))
        .sort()
        .join('\n');
      hashes.push(createHash('sha256').update(canonical).digest('hex'));
      count = rows.length;
    }
    if (hashes[0] !== hashes[1]) throw new Error(`Restore mismatch in ${name}.`);
    evidence.tables.push({ name, rows: count, matched: true });
  }
  evidence.passed = true;
  await mkdir(new URL('../backups/', import.meta.url), { recursive: true, mode: 0o700 });
  await writeFile(new URL(`../backups/campusfix-${Date.now()}.sql`, import.meta.url), dump.stdout, {
    mode: 0o600,
  });
  await writeFile(
    new URL('../docs/backup-restore-evidence.json', import.meta.url),
    JSON.stringify(evidence, null, 2) + '\n',
  );
  console.log(
    `Backup and isolated restore verified for ${evidence.tables.length} tables. Evidence saved to docs/backup-restore-evidence.json. Backup remains ignored by Git.`,
  );
} finally {
  await admin.query(`DROP DATABASE IF EXISTS ${target}`);
  await admin.end();
}
