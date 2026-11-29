// Run only once on a newly installed local MySQL server. Secrets stay in ignored files.
import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const local = new URL('.local/', root);
await mkdir(local, { recursive: true, mode: 0o700 });
const existing = await readFile(new URL('server/.env', root), 'utf8').catch(() => null);
if (existing) throw new Error('server/.env already exists. Use the existing local database setup.');

let admin;
try {
  admin = JSON.parse(await readFile(new URL('mysql-admin.json', local), 'utf8'));
} catch {
  admin = { password: randomBytes(32).toString('hex') };
}
const connection = await mysql.createConnection({
  socketPath: '/tmp/mysql.sock',
  user: 'root',
  password:
    process.env.MYSQL_ROOT_PASSWORD ||
    ((await readFile(new URL('mysql-admin.json', local), 'utf8').catch(() => ''))
      ? admin.password
      : undefined),
});
try {
  await connection.query(
    'CREATE DATABASE IF NOT EXISTS campusfix CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
  );
  const appPassword = randomBytes(32).toString('hex');
  await connection.query('CREATE USER ?@? IDENTIFIED BY ?', [
    'campusfix_app',
    'localhost',
    appPassword,
  ]);
  // New installation only: do not overwrite credentials if the app env already exists.
  await connection.query('USE campusfix');
  const sql = await readFile(new URL('database/schema.sql', root), 'utf8');
  for (const statement of sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean))
    await connection.query(statement);
  for (const table of ['roles', 'categories', 'locations'])
    await connection.query(`GRANT SELECT ON campusfix.${table} TO 'campusfix_app'@'localhost'`);
  for (const table of [
    'users',
    'reports',
    'equipment',
    'notifications',
    'password_resets',
    'report_photos',
  ])
    await connection.query(
      `GRANT SELECT,INSERT,UPDATE ON campusfix.${table} TO 'campusfix_app'@'localhost'`,
    );
  for (const table of ['status_history', 'audit_logs'])
    await connection.query(
      `GRANT SELECT,INSERT ON campusfix.${table} TO 'campusfix_app'@'localhost'`,
    );
  await connection.query(
    "GRANT SELECT,INSERT,DELETE ON campusfix.sessions TO 'campusfix_app'@'localhost'",
  );
  await connection.query(
    "GRANT DELETE ON campusfix.password_resets TO 'campusfix_app'@'localhost'",
  );
  await connection.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [admin.password]);
  await writeFile(new URL('mysql-admin.json', local), JSON.stringify(admin), { mode: 0o600 });
  const demoPassword = randomBytes(18).toString('base64url');
  const example = await readFile(new URL('server/.env.example', root), 'utf8');
  await writeFile(
    new URL('server/.env', root),
    example
      .replace('replace-with-generated-password', appPassword)
      .replace('DEMO_SEED=false', 'DEMO_SEED=true')
      .replace('choose-a-local-demo-password', demoPassword),
    { mode: 0o600 },
  );
  await writeFile(
    new URL('demo-accounts.txt', local),
    `Fictional local test accounts only\nreporter@campusfix.test\ncoordinator@campusfix.test\nmaintenance@campusfix.test\nPassword: ${demoPassword}\n`,
    { mode: 0o600 },
  );
  console.log(
    'Local database and least-privilege app account created. Root secured. Test credentials saved to .local/demo-accounts.txt.',
  );
} finally {
  await connection.end();
}
