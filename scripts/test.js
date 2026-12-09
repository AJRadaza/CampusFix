// Integration tests use a fresh, isolated MySQL database and a least-privilege account.
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import '../server/src/config/env.js';
const localAdmin = JSON.parse(
  await readFile(new URL('../.local/mysql-admin.json', import.meta.url), 'utf8').catch(
    () => '{"password":null}',
  ),
);
const adminPassword = process.env.DB_ADMIN_PASSWORD || localAdmin.password;
if (!adminPassword)
  throw new Error(
    'Tests require a local migration account (DB_ADMIN_PASSWORD) to provision an isolated database.',
  );
const admin = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_ADMIN_USER || 'root',
  password: adminPassword,
});
// Docker may expose the runner as a bridge address rather than localhost.
const [[{ clientHost }]] = await admin.query(
  "SELECT SUBSTRING_INDEX(USER(), '@', -1) AS clientHost",
);
const suffix = randomBytes(4).toString('hex');
const dbName = `campusfix_test_${suffix}`,
  dbUser = `cf_test_${suffix}`,
  password = randomBytes(24).toString('hex');
try {
  await admin.query(`CREATE DATABASE ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.query('CREATE USER ?@? IDENTIFIED BY ?', [dbUser, clientHost, password]);
  await admin.query(`USE ${dbName}`);
  const schema = await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8');
  for (const statement of schema
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    await admin.query(statement);
  for (const table of ['roles', 'categories', 'locations'])
    await admin.query(
      `GRANT SELECT ON ${dbName}.${table} TO ${mysql.escape(dbUser)}@${mysql.escape(clientHost)}`,
    );
  for (const table of [
    'users',
    'reports',
    'equipment',
    'notifications',
    'password_resets',
    'report_photos',
  ])
    await admin.query(
      `GRANT SELECT,INSERT,UPDATE ON ${dbName}.${table} TO ${mysql.escape(dbUser)}@${mysql.escape(clientHost)}`,
    );
  for (const table of ['status_history', 'audit_logs'])
    await admin.query(
      `GRANT SELECT,INSERT ON ${dbName}.${table} TO ${mysql.escape(dbUser)}@${mysql.escape(clientHost)}`,
    );
  for (const table of ['sessions', 'password_resets'])
    await admin.query(
      `GRANT SELECT,INSERT,DELETE ON ${dbName}.${table} TO ${mysql.escape(dbUser)}@${mysql.escape(clientHost)}`,
    );
  const demoPassword = randomBytes(18).toString('base64url');
  const common = {
    ...process.env,
    NODE_ENV: 'test',
    DB_NAME: dbName,
    DEMO_SEED: 'true',
    DEMO_PASSWORD: demoPassword,
    MAIL_PROVIDER: 'local',
    GEMINI_API_KEY: 'mocked-in-integration-tests',
    GEMINI_DEMO_ACCOUNT_IDS: '',
    GEMINI_DEMO_REPORT_IDS: '',
  };
  const seed = spawnSync(process.execPath, [fileURLToPath(new URL('./seed.js', import.meta.url))], {
    env: { ...common, DB_USER: process.env.DB_ADMIN_USER || 'root', DB_PASSWORD: adminPassword },
    stdio: 'inherit',
  });
  if (seed.status) throw new Error('Test fixture seeding failed.');
  const result = spawnSync(
    process.execPath,
    [
      '--test',
      '--test-concurrency=1',
      fileURLToPath(new URL('../server/test/integration.test.js', import.meta.url)),
      fileURLToPath(new URL('../server/test/workflow.test.js', import.meta.url)),
      fileURLToPath(new URL('../server/test/mail.test.js', import.meta.url)),
    ],
    { env: { ...common, DB_USER: dbUser, DB_PASSWORD: password }, stdio: 'inherit' },
  );
  process.exitCode = result.status ?? 1;
} finally {
  await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
  await admin.query('DROP USER IF EXISTS ?@?', [dbUser, clientHost]);
  await admin.end();
}
