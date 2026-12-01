const pulumi = require('@pulumi/pulumi');

exports.preview = async (config, accountId, stack) => {
  const resources = [],
    options = [],
    calls = [];
  pulumi.runtime.setAllConfig({ 'aws:region': 'us-east-1', ...config });
  await pulumi.runtime.setMocks(
    {
      call(args) {
        calls.push(args);
        if (args.token === 'aws:index/getCallerIdentity:getCallerIdentity') return { accountId };
        if (args.token === 'aws:lambda/getFunctionUrl:getFunctionUrl')
          return { functionUrl: 'https://abc123.lambda-url.us-east-1.on.aws/' };
        throw new Error(`Unexpected AWS lookup: ${args.token}`);
      },
      newResource(args) {
        resources.push(args);
        return {
          id: args.id || args.inputs.name || args.name,
          state: {
            ...args.inputs,
            arn:
              args.type === 'aws:iam/role:Role'
                ? `arn:aws:iam::${accountId}:role/${args.inputs.name}`
                : `arn:aws:service:us-east-1:${accountId}:${args.name}`,
            functionUrl: 'https://abc123.lambda-url.us-east-1.on.aws/',
            bucketRegionalDomainName: 'test.s3.us-east-1.amazonaws.com',
            domainName: args.inputs.domainName || 'test.cloudfront.net',
            apiEndpoint: 'https://test.execute-api.us-east-1.amazonaws.com',
            hostedZoneId: 'cloudfront-zone',
            zoneId: 'test-zone',
            nameServers: ['ns.example'],
            domainValidationOptions: [
              {
                resourceRecordName: '_test.example.com',
                resourceRecordType: 'CNAME',
                resourceRecordValue: '_value.acm-validations.aws',
              },
            ],
          },
        };
      },
    },
    'autokeep',
    stack,
    true,
  );
  let outputs;
  await pulumi.runtime.runInPulumiStack(async () => {
    pulumi.runtime.registerStackTransformation((args) => {
      options.push({ name: args.name, ...args.opts });
      return undefined;
    });
    outputs = require('../../bin/index.js');
    return outputs;
  });
  return { resources, options, calls, outputs };
};
