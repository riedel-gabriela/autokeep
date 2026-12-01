const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('independent production derives account-specific resources and uses configured OAuth and DNS', async () => {
  const { resources, options } = await preview(
    {
      'autokeep:hostingEnabled': 'true',
      'autokeep:customDomainEnabled': 'true',
      'autokeep:domainName': 'cars.example.com',
      'autokeep:appOrigin': 'https://cars.example.com',
      'autokeep:googleClientId': 'test.apps.googleusercontent.com',
      'autokeep:googleClientSecretArn':
        'arn:aws:secretsmanager:us-east-1:111122223333:secret:test-123456',
    },
    '111122223333',
    'prod',
  );
  const resource = (name) => resources.find((r) => r.name === name);
  assert.equal(resource('web').inputs.bucket, 'autokeep-prod-web-111122223333');
  assert.equal(resource('dns').inputs.name, 'cars.example.com');
  assert.deepEqual(resource('web-cdn').inputs.aliases, ['cars.example.com']);
  assert.equal(resource('web-certificate').inputs.domainName, 'cars.example.com');
  const variables = (resource('api').inputs.environment.value || resource('api').inputs.environment)
    .variables;
  assert.equal((variables.value || variables).AUTH_MODE, 'google');
  assert.equal((variables.value || variables).DEV_LOGIN_ENABLED, 'false');
  assert.ok(options.every((o) => !o.import));
  assert.equal(options.find((o) => o.name === 'api').protect, true);
  assert.equal(options.find((o) => o.name === 'api').retainOnDelete, false);
});
