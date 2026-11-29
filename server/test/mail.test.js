import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendPasswordReset } from '../src/services/mail.js';

function configureBrevo(t) {
  const settings = {
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: 'isolated-test-key',
    MAIL_FROM: 'sender@example.test',
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
}

test('HTTPS mail sends one reset recipient through the provider contract', async (t) => {
  configureBrevo(t);
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sent = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ messageId: 'fictional-provider-id' }), { status: 201 });
  });
  const token = 'a'.repeat(64);
  await sendPasswordReset('recipient@example.test', token);
  assert.equal(sent.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(sent.options.method, 'POST');
  assert(sent.options.signal instanceof AbortSignal);
  assert.equal(sent.options.headers['api-key'], 'isolated-test-key');
  assert.deepEqual(sent.body.to, [{ email: 'recipient@example.test' }]);
  assert.equal(sent.body.sender.email, 'sender@example.test');
  assert(sent.body.textContent.includes(`/reset-password?token=${token}`));
  assert(sent.body.htmlContent.includes('expires in 20 minutes'));
  assert(!('bcc' in sent.body));
});

test('HTTPS mail rejects a provider failure without exposing its response body', async (t) => {
  configureBrevo(t);
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('private-provider-detail', { status: 429 }),
  );
  await assert.rejects(sendPasswordReset('recipient@example.test', 'b'.repeat(64)), {
    message: 'EMAIL_DELIVERY_FAILED',
  });
});

test('HTTPS mail fails closed when sender configuration is missing', async (t) => {
  configureBrevo(t);
  delete process.env.MAIL_FROM;
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('No network request should be made');
  });
  await assert.rejects(sendPasswordReset('recipient@example.test', 'c'.repeat(64)), {
    message: 'EMAIL_UNAVAILABLE',
  });
  assert.equal(mock.mock.callCount(), 0);
});
