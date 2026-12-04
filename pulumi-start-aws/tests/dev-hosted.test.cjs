const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('hosted dev uses the production topology with dev resources and Google-only login', async () => {
  const origin = 'https://dev.example.com';
  const googleSecretArn = 'arn:aws:secretsmanager:us-east-1:111122223333:secret:autokeep-dev';
  const { resources, options, calls, outputs } = await preview(
    {
      'autokeep:hostingEnabled': 'true',
      'autokeep:customDomainEnabled': 'true',
      'autokeep:domainName': 'dev.example.com',
      'autokeep:appOrigin': origin,
      'autokeep:googleClientId': 'dev.apps.googleusercontent.com',
      'autokeep:googleClientSecretArn': googleSecretArn,
    },
    '111122223333',
    'dev',
  );
  const resource = (name) => resources.find((entry) => entry.name === name);
  assert.equal(resource('database').inputs.name, 'autokeep-dev');
  assert.equal(resource('api').inputs.name, 'autokeep-api-dev');
  assert.equal(resource('web').inputs.bucket, 'autokeep-dev-web-111122223333');
  assert.ok(resource('web-public-access'));
  assert.ok(resource('allow-http-api'));
  assert.ok(resource('google-oauth-secret-read'));
  assert.equal(resource('dns').inputs.name, 'dev.example.com');
  assert.deepEqual(resource('web-cdn').inputs.aliases, ['dev.example.com']);
  assert.equal(resource('web-certificate').inputs.domainName, 'dev.example.com');
  const environment = resource('api').inputs.environment;
  const variables = (environment.value || environment).variables;
  const env = variables.value || variables;
  assert.equal(env.NODE_ENV, 'production');
  assert.equal(env.AUTH_MODE, 'google');
  assert.equal(env.DEV_LOGIN_ENABLED, 'false');
  assert.equal(env.GOOGLE_CLIENT_SECRET_ARN, googleSecretArn);
  assert.equal(outputs.appUrl, origin);
  assert.equal(options.find((entry) => entry.name === 'api').protect, true);
  assert.ok(resources.every((entry) => !entry.name.startsWith('dev-url')));
  assert.ok(calls.every((entry) => entry.token !== 'aws:lambda/getFunctionUrl:getFunctionUrl'));
});
