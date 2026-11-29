import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
export async function sendPasswordReset(email, token) {
  const link = `${env.frontendUrl}/reset-password?token=${token}`;
  const text = `A password reset was requested for your CampusFix account. This link expires in 20 minutes and can be used once:\n${link}\nIf you did not request this, ignore this message.`;
  const provider =
    process.env.MAIL_PROVIDER ||
    (process.env.BREVO_API_KEY ? 'brevo' : process.env.SMTP_HOST ? 'smtp' : 'local');
  if (provider === 'brevo') {
    if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) throw new Error('EMAIL_UNAVAILABLE');
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'CampusFix', email: process.env.MAIL_FROM },
        to: [{ email }],
        subject: 'Reset your CampusFix password',
        textContent: text,
        htmlContent: `<p>A password reset was requested for your CampusFix account.</p><p><a href="${link}">Reset your password</a></p><p>This link expires in 20 minutes and can be used once. If you did not request this, ignore this message.</p>`,
      }),
    });
    // Provider error bodies can contain recipient or message data. Do not log them.
    if (response.status !== 201) throw new Error('EMAIL_DELIVERY_FAILED');
  } else if (provider === 'smtp' && process.env.SMTP_HOST) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_PORT === '465',
      requireTLS: process.env.SMTP_PORT !== '465',
      connectionTimeout: 15000,
      socketTimeout: 15000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: 'Reset your CampusFix password',
      text,
    });
  } else if (provider === 'local' && !env.production) {
    const dir = new URL('../../../.local/mail/', import.meta.url);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(new URL(`${randomUUID()}.txt`, dir), `To: ${email}\n${text}`, { mode: 0o600 });
  } else throw new Error('EMAIL_UNAVAILABLE');
}
