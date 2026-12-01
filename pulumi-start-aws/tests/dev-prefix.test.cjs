const assert = require('node:assert/strict');
const test = require('node:test');
const { preview } = require('./fixtures/stack.cjs');

test('an evaluator can isolate resource names in the same AWS account without editing code', async () => {
  const { resources, options } = await preview(
    { 'autokeep:resourcePrefix': 'avaliacao' },
    '777788889999',
    'dev',
  );
  const resource = (name) => resources.find((r) => r.name === name);
  assert.equal(resource('database').inputs.name, 'avaliacao-dev');
  assert.equal(resource('api').inputs.name, 'avaliacao-api-dev');
  assert.equal(resource('api').inputs.role, 'arn:aws:iam::777788889999:role/avaliacao-api-dev');
  assert.ok(options.every((o) => !o.import && !o.protect && !o.retainOnDelete));
});
