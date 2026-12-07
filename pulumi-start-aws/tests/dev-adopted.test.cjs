const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('adopted dev keeps protected legacy resources while moving the app origin to CloudFront', async () => {
  const role = 'arn:aws:iam::444455556666:role/autokeep-api-dev';
  const { resources, options } = await preview(
    {
      'autokeep:adoptExisting': 'true',
      'autokeep:accountId': '444455556666',
      'autokeep:roleArn': role,
      'autokeep:appOrigin': 'https://abc123.lambda-url.us-east-1.on.aws',
      'autokeep:hostingEnabled': 'false',
    },
    '444455556666',
    'dev',
  );
  assert.equal(resources.find((r) => r.name === 'api').inputs.role, role);
  const variables = (
    resources.find((r) => r.name === 'api').inputs.environment.value ||
    resources.find((r) => r.name === 'api').inputs.environment
  ).variables;
  assert.equal((variables.value || variables).APP_ORIGIN, 'https://test.cloudfront.net');
  assert.ok(!resources.some((r) => r.type.startsWith('aws:iam/') || r.name === 'api-logs'));
  for (const name of ['database', 'api', 'dev-url', 'dev-url-access', 'dev-url-invoke']) {
    const opts = options.find((o) => o.name === name);
    assert.equal(opts.protect, true);
    assert.equal(opts.retainOnDelete, true);
    assert.ok(opts.import);
  }
});
