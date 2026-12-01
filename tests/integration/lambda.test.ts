import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const endpoint = new URL(process.env.DYNAMODB_ENDPOINT || 'http://127.0.0.1:18000');
if (endpoint.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(endpoint.hostname))
  throw new Error('LOCAL_TEST_DATABASE_REQUIRED');
Object.assign(process.env, {
  NODE_ENV: 'development',
  DEV_LOGIN_ENABLED: 'true',
  AUTH_MODE: 'development',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'local',
  AWS_SECRET_ACCESS_KEY: 'local',
  DYNAMODB_ENDPOINT: endpoint.href,
  DYNAMODB_TABLE: `autokeep-lambda-test-${Date.now()}`,
  APP_ORIGIN: '',
});
for (const name of [
  'AWS_SESSION_TOKEN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET_ARN',
  'PUSH_PUBLIC_KEY',
  'PUSH_PRIVATE_KEY',
  'PUSH_SUBJECT',
])
  delete process.env[name];

test('built Lambda starts fresh dev, serves the UI, accepts its AWS origin, rejects foreign origins and persists a vehicle', async (t) => {
  const { ensureLocalTable } = await import('../../src/server/dynamo.js');
  await ensureLocalTable();
  const directory = mkdtempSync(join(tmpdir(), 'autokeep-lambda-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  copyFileSync('dist/lambda/index.js', join(directory, 'index.cjs'));
  symlinkSync(resolve('dist/web'), join(directory, 'web'), 'dir');
  const { handler } = createRequire(import.meta.url)(join(directory, 'index.cjs'));
  const origin = 'https://abc123.lambda-url.us-east-1.on.aws';
  const request = (
    path: string,
    method = 'GET',
    body?: unknown,
    cookie = '',
    requestOrigin = origin,
  ) =>
    handler({
      rawPath: path,
      requestContext: { domainName: new URL(origin).hostname, http: { method } },
      headers: { origin: requestOrigin, 'content-type': 'application/json' },
      cookies: cookie ? [cookie] : [],
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const json = (response: { body: string }) =>
    JSON.parse(Buffer.from(response.body, 'base64').toString());
  const page = await request('/');
  assert.equal(page.statusCode, 200);
  assert.match(Buffer.from(page.body, 'base64').toString(), /<html/);
  assert.equal(process.env.APP_ORIGIN, origin);
  assert.equal(
    (await request('/api/auth/dev-login', 'POST', {}, '', 'https://untrusted.example')).statusCode,
    403,
  );
  const login = await request('/api/auth/dev-login', 'POST', {});
  assert.equal(login.statusCode, 200);
  assert.match(login.cookies[0], /; Secure/);
  const cookie = login.cookies[0].split(';')[0];
  const org = `/api/organizations/${json(login).memberships[0].organizationId}`;
  const created = await request(
    `${org}/vehicles`,
    'POST',
    {
      name: 'Carro de teste Lambda',
      plate: 'ABC1D23',
      year: 2020,
      oilType: 'SYNTHETIC',
      trackingMode: 'MANUAL',
      currentOdometer: 11000,
      lastOilChangeKm: 10000,
      lastOilChangeDate: new Date(Date.now() - 86400000).toISOString(),
    },
    cookie,
  );
  assert.equal(created.statusCode, 201);
  const vehicles = await request(`${org}/dashboard`, 'GET', undefined, cookie);
  assert.equal(vehicles.statusCode, 200);
  assert.equal(json(vehicles).vehicles[0].id, json(created).id);
  assert.equal(json(vehicles).vehicles[0].currentOdometer, 11000);
});
