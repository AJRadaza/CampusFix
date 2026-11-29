import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
export async function sendPasswordReset(email, token) {
  const link = `${env.frontendUrl}/reset-password?token=${token}`;
  const text = `A password reset was requested for your CampusFix account. This link expires in 20 minutes and can be used once:\n${link}\nIf you did not request this, ignore this message.`;
  if (process.env.SMTP_HOST) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_PORT === '465',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: 'Reset your CampusFix password',
      text,
    });
  } else if (!env.production) {
    const dir = new URL('../../../.local/mail/', import.meta.url);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(new URL(`${randomUUID()}.txt`, dir), `To: ${email}\n${text}`, { mode: 0o600 });
  } else throw new Error('SMTP_UNAVAILABLE');
}
