const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('fresh dev in another account uses the shared AWS hosting architecture without imports, custom DNS or OAuth', async () => {
  const { resources, options, calls } = await preview({}, '111122223333', 'dev');
  const resource = (name) => resources.find((r) => r.name === name);
  assert.equal(resource('api').inputs.role, 'arn:aws:iam::111122223333:role/autokeep-api-dev');
  assert.equal(resource('database').inputs.name, 'autokeep-dev');
  assert.equal(resource('api-logs').inputs.retentionInDays, 7);
  const variables = (resource('api').inputs.environment.value || resource('api').inputs.environment)
    .variables;
  const env = variables.value || variables;
  assert.equal(env.AUTH_MODE, 'development');
  assert.equal(env.APP_ORIGIN, 'https://test.cloudfront.net');
  assert.equal(env.DEV_LOGIN_ENABLED, 'true');
  assert.equal(env.GOOGLE_CLIENT_SECRET_ARN, '');
  assert.equal(resource('web').inputs.bucket, 'autokeep-dev-web-111122223333');
  assert.equal(resource('http-api').inputs.protocolType, 'HTTP');
  assert.equal(resource('lambda-integration').inputs.payloadFormatVersion, '2.0');
  assert.equal(resource('default-stage').inputs.autoDeploy, true);
  assert.equal(resource('allow-http-api').inputs.principal, 'apigateway.amazonaws.com');
  assert.equal(resource('web-cdn').inputs.defaultCacheBehavior.targetOriginId, 'private-s3');
  assert.ok(
    resource('web-cdn').inputs.orderedCacheBehaviors.some(
      (behavior) => behavior.pathPattern === '/api/*' && behavior.targetOriginId === 'http-api',
    ),
  );
  assert.ok(resource('web-cdn').inputs.viewerCertificate.cloudfrontDefaultCertificate);
  assert.equal(resource('web-cdn').inputs.aliases, undefined);
  assert.equal(resource('account').inputs.allowedAccountIds, undefined);
  assert.ok(
    options
      .filter((o) => o.name !== 'autokeep-dev')
      .every((o) => !o.import && !o.protect && !o.retainOnDelete),
  );
  assert.equal(calls.length, 1); // STS only; no lookup of somebody else's resources.
  assert.ok(!resources.some((r) => /functionUrl|route53|secretsmanager/.test(r.type)));
  const policy = JSON.parse(resource('execution-policy').inputs.policy);
  assert.ok(policy.Statement.every((s) => !s.Action.includes('*') && s.Resource !== '*'));
});
