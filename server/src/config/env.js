import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
export const env = {
  production: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  sessionHours: 2,
};
if (env.production && !process.env.FRONTEND_URL?.startsWith('https://')) {
  throw new Error('Production requires an HTTPS FRONTEND_URL.');
}
