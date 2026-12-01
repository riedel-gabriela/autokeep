const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('adopted production retains the existing resource identities and external role', async () => {
  const { resources, options } = await preview(
    {
      'autokeep:adoptExisting': 'true',
      'autokeep:accountId': '444455556666',
      'autokeep:roleArn': 'arn:aws:iam::444455556666:role/autokeep-api-prod',
      'autokeep:hostingEnabled': 'true',
      'autokeep:customDomainEnabled': 'true',
      'autokeep:domainName': 'existing.example.com',
      'autokeep:appOrigin': 'https://existing.example.com',
      'autokeep:hostedZoneId': 'EXISTINGZONE',
      'autokeep:googleClientId': 'test.apps.googleusercontent.com',
      'autokeep:googleClientSecretArn':
        'arn:aws:secretsmanager:us-east-1:444455556666:secret:test-123456',
    },
    '444455556666',
    'prod',
  );
  const resource = (name) => resources.find((r) => r.name === name);
  assert.equal(resource('api').inputs.role, 'arn:aws:iam::444455556666:role/autokeep-api-prod');
  assert.equal(resource('web').inputs.bucket, 'autokeep-prod-web-444455556666');
  assert.ok(!resource('execution-role') && !resource('api-logs') && !resource('dev-url'));
  for (const name of ['database', 'api', 'dns', 'web', 'web-cdn']) {
    const opts = options.find((o) => o.name === name);
    assert.equal(opts.protect, true);
    assert.equal(opts.retainOnDelete, true);
  }
  assert.equal(options.find((o) => o.name === 'dns').import, 'EXISTINGZONE');
  assert.equal(options.find((o) => o.name === 'api').import, 'autokeep-api-prod');
  assert.equal(resource('google-oauth-secret-read').inputs.role, 'autokeep-api-prod');
});
