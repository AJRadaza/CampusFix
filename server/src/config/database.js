import './env.js';
import mysql from 'mysql2/promise';
export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'campusfix_app',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'campusfix',
  ssl:
    process.env.DB_SSL === 'true'
      ? {
          rejectUnauthorized: true,
          ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replaceAll('\\n', '\n') } : {}),
        }
      : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'Z',
  dateStrings: true,
});
// Keep SQL TIMESTAMP values consistent across developer and hosting time zones.
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});
export async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
