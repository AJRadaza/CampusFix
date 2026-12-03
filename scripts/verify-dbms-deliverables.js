// Verify the hand-in SQL only in generated local databases. Never target the app DB.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import mysql from 'mysql2/promise';

const root = new URL('../', import.meta.url);
const folder = new URL('docs/dbms/', root);
const sql = await readFile(new URL('03-CampusFix-DBMS.sql', folder), 'utf8');
const stored = JSON.parse(
  await readFile(new URL('.local/mysql-admin.json', root), 'utf8').catch(() => '{}'),
);
const password = process.env.DB_ADMIN_PASSWORD || stored.password;
if (!password) throw new Error('A local migration administrator is required.');
const host = process.env.DB_ADMIN_HOST || '127.0.0.1';
assert(['127.0.0.1', 'localhost'].includes(host), 'This verifier is restricted to local MySQL.');
const port = Number(process.env.DB_ADMIN_PORT || 3306);
const user = process.env.DB_ADMIN_USER || 'root';
const suffix = randomBytes(5).toString('hex');
const source = `campusfix_dbms_verify_${suffix}`;
const restored = `campusfix_dbms_restore_${suffix}`;
const runtimeUser = `cf_dbms_${suffix}`;
const runtimePassword = randomBytes(24).toString('base64url');
const args = ['--host', host, '--port', String(port), '--user', user];
const env = { ...process.env, MYSQL_PWD: password };
const admin = await mysql.createConnection({ host, port, user, password, dateStrings: true });
let runtime;
let accountHost;
const evidence = {
  verifiedAt: new Date().toISOString(),
  sqlSha256: createHash('sha256').update(sql).digest('hex'),
  target: 'Randomly named isolated local verification databases; not the app database',
  passed: false,
  constraintChecks: [],
  privilegeChecks: [],
  tables: [],
};

function runClient(command, input, extraArgs = []) {
  const result = spawnSync(command, [...args, ...extraArgs], {
    input,
    env,
    maxBuffer: 32 * 1024 * 1024,
    timeout: 60000,
  });
  if (result.status !== 0) {
    // Omit process output: diagnostics must not expose fixture hashes or credentials.
    throw new Error(
      `${command} did not complete. Check local client availability and administrator access.`,
    );
  }
  return result.stdout;
}

const expected = {
  roles: 3,
  users: 3,
  categories: 4,
  locations: 5,
  equipment: 6,
  reports: 6,
  status_history: 21,
  notifications: 6,
  audit_logs: 6,
  sessions: 1,
  password_resets: 1,
  report_photos: 1,
};

async function counts() {
  const result = {};
  for (const name of Object.keys(expected)) {
    const [[row]] = await admin.query(`SELECT COUNT(*) AS total FROM ${source}.${name}`);
    result[name] = row.total;
  }
  return result;
}

async function rejected(connection, name, statement, parameters, codes, list) {
  await connection.beginTransaction();
  try {
    await connection.execute(statement, parameters);
    assert.fail(`Constraint or privilege did not reject: ${name}`);
  } catch (error) {
    assert(
      codes.includes(error.errno),
      `Unexpected result for ${name}: ${error.errno || error.code}`,
    );
    list.push(name);
  } finally {
    await connection.rollback();
  }
}

try {
  const [[version]] = await admin.query('SELECT VERSION() AS version');
  evidence.mysqlVersion = version.version;
  assert(
    !version.version.toLowerCase().includes('mariadb'),
    'Verify this submission against MySQL.',
  );
  const isolatedSql = sql.replaceAll('campusfix_dbms_demo', source);
  runClient('mysql', isolatedSql);
  assert.deepEqual(await counts(), expected);
  runClient('mysql', isolatedSql);
  assert.deepEqual(await counts(), expected);
  evidence.repeatImportPreservesRows = true;
  await admin.query(`USE ${source}`);
  await admin.query("SET time_zone='+00:00'");
  await admin.query("SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
  const [tables] = await admin.execute(
    'SELECT TABLE_NAME AS name,ENGINE AS engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME',
    [source],
  );
  assert.equal(tables.length, 12);
  assert(tables.every((table) => table.engine === 'InnoDB'));
  const [[columns]] = await admin.execute(
    'SELECT COUNT(*) AS total FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?',
    [source],
  );
  const [[foreignKeys]] = await admin.execute(
    'SELECT COUNT(*) AS total FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME IS NOT NULL',
    [source],
  );
  assert.equal(columns.total, 70);
  assert.equal(foreignKeys.total, 17);
  evidence.schema = { tables: 12, columns: 70, foreignKeys: 17, engine: 'InnoDB' };
  const [[report]] = await admin.query('SELECT id FROM reports ORDER BY reference LIMIT 1');
  const [[person]] = await admin.query("SELECT id FROM users WHERE role_id='reporter'");
  const [[photo]] = await admin.query('SELECT report_id,image_data FROM report_photos LIMIT 1');
  assert(
    photo.image_data[0] === 0xff && photo.image_data[1] === 0xd8,
    'Sample image must be JPEG.',
  );
  const [[stateMismatch]] = await admin.query(
    'SELECT COUNT(*) AS total FROM reports r JOIN status_history h ON h.event_order=(SELECT MAX(h2.event_order) FROM status_history h2 WHERE h2.report_id=r.id) WHERE r.status<>h.to_status',
  );
  assert.equal(stateMismatch.total, 0);
  evidence.currentStateMatchesHistory = true;
  const [[active]] = await admin.query('SELECT COUNT(*) AS total FROM users WHERE active=TRUE');
  assert.equal(active.total, 0);
  const [[usable]] = await admin.query(
    'SELECT (SELECT COUNT(*) FROM sessions WHERE expires_at>UTC_TIMESTAMP())+(SELECT COUNT(*) FROM password_resets WHERE expires_at>UTC_TIMESTAMP() AND used_at IS NULL) AS total',
  );
  assert.equal(usable.total, 0);
  evidence.authenticationFixturesInert = true;
  const tests = [
    [
      'unknown role rejected',
      'UPDATE users SET role_id=? WHERE id=?',
      ['missing-role', person.id],
      [1452],
    ],
    [
      'duplicate email rejected',
      'INSERT INTO users (id,name,email,password_hash) SELECT ?,name,email,password_hash FROM users WHERE id=?',
      ['duplicate-email-fixture', person.id],
      [1062],
    ],
    [
      'missing report title rejected',
      'UPDATE reports SET title=NULL WHERE id=?',
      [report.id],
      [1048],
    ],
    [
      'invalid status rejected',
      'UPDATE reports SET status=? WHERE id=?',
      ['UnknownState', report.id],
      [1265],
    ],
    [
      'orphan report reference rejected',
      'UPDATE status_history SET report_id=? LIMIT 1',
      ['missing-report'],
      [1452],
    ],
    [
      'duplicate building-room rejected',
      'INSERT INTO locations (id,building,room) SELECT ?,building,room FROM locations LIMIT 1',
      ['duplicate-location-fixture'],
      [1062],
    ],
    [
      'second photo rejected',
      'INSERT INTO report_photos (report_id,image_data) SELECT report_id,image_data FROM report_photos LIMIT 1',
      [],
      [1062],
    ],
    ['referenced role deletion rejected', 'DELETE FROM roles WHERE id=?', ['reporter'], [1451]],
    ['invalid JSON rejected', 'UPDATE audit_logs SET details=? LIMIT 1', ['{invalid-json'], [3140]],
  ];
  for (const [name, statement, values, codes] of tests) {
    await rejected(admin, name, statement, values, codes, evidence.constraintChecks);
  }
  const [[hostInfo]] = await admin.query("SELECT SUBSTRING_INDEX(USER(),'@',-1) AS host");
  accountHost = hostInfo.host;
  await admin.query('CREATE USER ?@? IDENTIFIED BY ?', [runtimeUser, accountHost, runtimePassword]);
  const grants = await readFile(new URL('04-Runtime-permissions.sql', folder), 'utf8');
  for (const line of grants.split('\n').filter((line) => line.startsWith('GRANT '))) {
    await admin.query(
      line
        .replaceAll('campusfix_dbms_demo', source)
        .replaceAll(
          "'campusfix_dbms_app'@'localhost'",
          `${mysql.escape(runtimeUser)}@${mysql.escape(accountHost)}`,
        ),
    );
  }
  runtime = await mysql.createConnection({
    host,
    port,
    user: runtimeUser,
    password: runtimePassword,
    database: source,
  });
  await runtime.execute('SELECT id FROM reports LIMIT 1');
  evidence.privilegeChecks.push('runtime SELECT allowed');
  await runtime.beginTransaction();
  await runtime.execute('UPDATE reports SET version=version+1 WHERE id=?', [report.id]);
  await runtime.execute(
    'INSERT INTO audit_logs (id,actor_id,action,entity_type) VALUES (?,?,?,?)',
    ['temporary-privilege-check', person.id, 'demo.verifier', 'auth'],
  );
  await runtime.rollback();
  evidence.privilegeChecks.push('operational UPDATE and audit INSERT allowed');
  for (const [name, statement] of [
    ['audit UPDATE denied', 'UPDATE audit_logs SET action=action LIMIT 1'],
    ['audit DELETE denied', 'DELETE FROM audit_logs LIMIT 1'],
    ['history UPDATE denied', 'UPDATE status_history SET note=note LIMIT 1'],
    ['history DELETE denied', 'DELETE FROM status_history LIMIT 1'],
    ['schema CREATE denied', 'CREATE TABLE forbidden_schema_change (id INT)'],
  ]) {
    await rejected(runtime, name, statement, [], [1142], evidence.privilegeChecks);
  }
  await runtime.end();
  runtime = undefined;
  const dump = runClient('mysqldump', undefined, [
    '--single-transaction',
    '--hex-blob',
    '--no-tablespaces',
    '--set-gtid-purged=OFF',
    '--skip-comments',
    source,
  ]);
  await admin.query(`CREATE DATABASE ${restored} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  runClient('mysql', dump, [restored]);
  for (const name of Object.keys(expected).sort()) {
    const hashes = [];
    let rowCount = 0;
    for (const database of [source, restored]) {
      const [rows] = await admin.query(`SELECT * FROM ${database}.${name}`);
      rowCount = rows.length;
      hashes.push(
        createHash('sha256')
          .update(
            rows
              .map((row) => JSON.stringify(row))
              .sort()
              .join('\n'),
          )
          .digest('hex'),
      );
    }
    assert.equal(hashes[0], hashes[1], `Restored content mismatch: ${name}`);
    evidence.tables.push({ name, rows: rowCount, restoredContentMatched: true });
  }
  evidence.backupRestorePassed = true;
  evidence.passed = true;
} finally {
  if (runtime) await runtime.end();
  await admin.query(`DROP DATABASE IF EXISTS ${restored}`);
  await admin.query(`DROP DATABASE IF EXISTS ${source}`);
  if (accountHost) await admin.query('DROP USER IF EXISTS ?@?', [runtimeUser, accountHost]);
  await admin.end();
}

await writeFile(
  new URL('07-Verification-evidence.json', folder),
  JSON.stringify(evidence, null, 2) + '\n',
);
console.log(
  JSON.stringify({
    passed: evidence.passed,
    schema: evidence.schema,
    constraintChecks: evidence.constraintChecks.length,
    privilegeChecks: evidence.privilegeChecks.length,
    restoredTablesMatched: evidence.tables.length,
  }),
);
