import assert from 'node:assert/strict';
import test from 'node:test';
import { deploymentStack, deploymentConfigMigration } from '../scripts/deployment-config.mjs';

test('deployment selects the operator stack without depending on the project organization', () => {
  assert.equal(deploymentStack('dev', ''), 'dev');
  assert.equal(deploymentStack('prod', 'professor/autokeep'), 'professor/autokeep/prod');
  assert.throws(() => deploymentStack('dev', 'outra-org/outro-projeto'));
  assert.throws(() => deploymentStack('main', 'professor/autokeep'));
});
test('legacy deployment migration preserves the configured role and derives its DNS name', () => {
  const config = Object.fromEntries(
    Object.entries({
      accountId: '111122223333',
      roleArn: 'arn:aws:iam::111122223333:role/autokeep-api-prod',
      customDomainEnabled: 'true',
      appOrigin: 'https://cars.example.com',
    }).map(([key, value]) => [`autokeep:${key}`, { value }]),
  );
  assert.deepEqual(deploymentConfigMigration(config), {
    adoptExisting: 'true',
    domainName: 'cars.example.com',
  });
  assert.equal(config['autokeep:adoptExisting'], undefined);
});
test('independent deployments never migrate into adoption or lose their managed IAM resources', () => {
  assert.deepEqual(deploymentConfigMigration({}), {});
  assert.deepEqual(
    deploymentConfigMigration({
      'autokeep:accountId': { value: '111122223333' },
      'autokeep:adoptExisting': { value: 'false' },
    }),
    {},
  );
});
