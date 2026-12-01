const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('fresh dev in another account creates role, database, logs and URL without imports or OAuth', async () => {
  const { resources, options, calls } = await preview({}, '111122223333', 'dev');
  const resource = (name) => resources.find((r) => r.name === name);
  assert.equal(resource('api').inputs.role, 'arn:aws:iam::111122223333:role/autokeep-api-dev');
  assert.equal(resource('database').inputs.name, 'autokeep-dev');
  assert.equal(resource('api-logs').inputs.retentionInDays, 7);
  const variables = (resource('api').inputs.environment.value || resource('api').inputs.environment)
    .variables;
  const env = variables.value || variables;
  assert.equal(env.AUTH_MODE, 'development');
  assert.equal(env.APP_ORIGIN, '');
  assert.equal(resource('dev-url').inputs.functionName, 'autokeep-api-dev');
  assert.equal(resource('dev-url-invoke').inputs.invokedViaFunctionUrl, true);
  assert.equal(resource('account').inputs.allowedAccountIds, undefined);
  assert.ok(
    options
      .filter((o) => o.name !== 'autokeep-dev')
      .every((o) => !o.import && !o.protect && !o.retainOnDelete),
  );
  assert.equal(calls.length, 1); // STS only; no lookup of somebody else's resources.
  assert.ok(!resources.some((r) => /s3|cloudfront|apigateway|route53|secretsmanager/.test(r.type)));
  const policy = JSON.parse(resource('execution-policy').inputs.policy);
  assert.ok(policy.Statement.every((s) => !s.Action.includes('*') && s.Resource !== '*'));
});
