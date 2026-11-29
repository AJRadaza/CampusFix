import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const action = process.argv[2];
if (!['migrate', 'seed'].includes(action)) throw new Error('Choose migrate or seed.');
let adminPassword = process.env.DB_ADMIN_PASSWORD;
if (!adminPassword) {
  try {
    adminPassword = JSON.parse(
      await readFile(new URL('../.local/mysql-admin.json', import.meta.url), 'utf8'),
    ).password;
  } catch {
    throw new Error(
      'Migration account unavailable. Set DB_ADMIN_USER and DB_ADMIN_PASSWORD locally.',
    );
  }
}
const result = spawnSync(
  process.execPath,
  [fileURLToPath(new URL(`./${action}.js`, import.meta.url))],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      DB_USER: process.env.DB_ADMIN_USER || 'root',
      DB_PASSWORD: adminPassword,
    },
  },
);
process.exit(result.status ?? 1);
