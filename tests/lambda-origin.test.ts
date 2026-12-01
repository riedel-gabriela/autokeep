import assert from 'node:assert/strict';
import test from 'node:test';
import { functionUrlOrigin } from '../lambda/origin.js';

test('new dev derives its HTTPS origin only from an AWS Function URL in its region', () => {
  assert.equal(
    functionUrlOrigin('abc123.lambda-url.us-east-1.on.aws', 'us-east-1'),
    'https://abc123.lambda-url.us-east-1.on.aws',
  );
  for (const domain of [
    undefined,
    'evil.example',
    'abc.lambda-url.us-east-1.on.aws.evil.example',
    'a.b.lambda-url.us-east-1.on.aws',
    '.lambda-url.us-east-1.on.aws',
    'abc.lambda-url.eu-west-1.on.aws',
  ])
    assert.throws(() => functionUrlOrigin(domain, 'us-east-1'));
});
