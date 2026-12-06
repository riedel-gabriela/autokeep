import * as pulumi from '@pulumi/pulumi';
import * as aws from '@pulumi/aws';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, relative, resolve, sep } from 'node:path';

const stack = pulumi.getStack();
if (!['dev', 'prod'].includes(stack)) throw new Error('Use a stack dev ou prod.');
const config = new pulumi.Config();
const resourcePrefix = config.get('resourcePrefix') ?? 'autokeep';
if (!/^[a-z][a-z0-9-]{1,29}$/.test(resourcePrefix))
  throw new Error(
    'resourcePrefix deve ter de 2 a 30 caracteres: letras minúsculas, números e hífen.',
  );
const adoptExisting = config.getBoolean('adoptExisting') === true;
const migrateLegacyDev = config.getBoolean('migrateLegacyDev') === true;
if (migrateLegacyDev && (stack !== 'dev' || adoptExisting))
  throw new Error('migrateLegacyDev exige a stack dev com recursos gerenciados pelo Pulumi.');
const legacyAlias = (name: string): pulumi.CustomResourceOptions =>
  migrateLegacyDev ? { aliases: [{ name }] } : {};
const expectedAccountId = config.get('accountId');
const tableName = config.get('tableName') ?? `${resourcePrefix}-${stack}`;
const expectedFunctionName = migrateLegacyDev
  ? `${resourcePrefix}-${stack}-api`
  : `${resourcePrefix}-api-${stack}`;
const functionName = config.get('functionName') ?? expectedFunctionName;
const externalRoleArn = config.get('roleArn');
const hostingEnabled = config.getBoolean('hostingEnabled') === true;
const customDomainEnabled = hostingEnabled && config.getBoolean('customDomainEnabled') === true;
const domainName = customDomainEnabled ? config.require('domainName') : undefined;
const googleClientId = config.get('googleClientId');
const googleSecretArn = config.get('googleClientSecretArn');
const pushEnabled = !hostingEnabled && stack === 'dev' && config.getBoolean('pushEnabled') === true;
const pushPublicKey = pushEnabled ? config.require('pushPublicKey') : '';
const pushPrivateKey = pushEnabled ? config.requireSecret('pushPrivateKey') : pulumi.output('');
const pushSubject = pushEnabled ? config.require('pushSubject') : '';
const configuredDevOrigin =
  !hostingEnabled && stack === 'dev' ? config.get('appOrigin') : undefined;
if (
  configuredDevOrigin &&
  (new URL(configuredDevOrigin).origin !== configuredDevOrigin ||
    !configuredDevOrigin.startsWith('https://'))
)
  throw new Error('appOrigin de dev deve ser uma origem HTTPS sem caminho ou barra final.');
if (pushEnabled && !adoptExisting && !configuredDevOrigin)
  throw new Error(
    'Antes de habilitar push, configure appOrigin com a saída appUrl do primeiro up dev.',
  );
const safety = {
  protect: config.getBoolean('protectResources') ?? (adoptExisting || hostingEnabled),
  retainOnDelete: adoptExisting,
};
const adoption = (id: string): pulumi.CustomResourceOptions => ({
  ...safety,
  ...(adoptExisting ? { import: id } : {}),
});
if (aws.config.region !== 'us-east-1') throw new Error('Configure aws:region como us-east-1.');
if (tableName !== `${resourcePrefix}-${stack}` || functionName !== expectedFunctionName)
  throw new Error('Os recursos devem corresponder à stack selecionada.');
if (adoptExisting && (!expectedAccountId || !externalRoleArn))
  throw new Error('A adoção exige accountId e roleArn da conta que possui os recursos existentes.');
if (!adoptExisting && externalRoleArn)
  throw new Error('Remova roleArn: a instalação independente cria sua própria execution role.');
if (externalRoleArn && !externalRoleArn.startsWith(`arn:aws:iam::${expectedAccountId}:role/`))
  throw new Error('roleArn deve pertencer à conta configurada para adoção.');

const provider = new aws.Provider(migrateLegacyDev ? 'aws' : 'account', {
  region: 'us-east-1',
  ...(expectedAccountId ? { allowedAccountIds: [expectedAccountId] } : {}),
});
const accountId = aws.getCallerIdentityOutput({}, { provider }).accountId;

function staticFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const file = resolve(directory, entry);
    return statSync(file).isDirectory() ? staticFiles(file) : [file];
  });
}

function mimeType(file: string): string {
  return (
    (
      {
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.ico': 'image/x-icon',
        '.js': 'text/javascript; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
        '.txt': 'text/plain; charset=utf-8',
        '.webmanifest': 'application/manifest+json',
        '.webp': 'image/webp',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
      } as Record<string, string>
    )[extname(file).toLowerCase()] || 'application/octet-stream'
  );
}

// Default: create resources in the authenticated account. Adoption must be explicit.
const table = new aws.dynamodb.Table(
  'database',
  {
    name: tableName,
    billingMode: 'PROVISIONED',
    tableClass: 'STANDARD',
    hashKey: 'pk',
    rangeKey: 'sk',
    attributes: [
      { name: 'pk', type: 'S' },
      { name: 'sk', type: 'S' },
    ],
    readCapacity: 5,
    writeCapacity: 5,
    ttl: { attributeName: 'ttl', enabled: true },
    pointInTimeRecovery: { enabled: false },
    streamEnabled: false,
    deletionProtectionEnabled: false,
  },
  {
    provider,
    ...adoption(tableName),
    ...legacyAlias('data'),
    ignoreChanges: ['tags', 'tagsAll'],
  },
);

const lambdaCodePath = resolve(process.cwd(), '../dist/autokeep-lambda.zip');
if (stack === 'prod' && !hostingEnabled) {
  throw new Error('Produção exige hostingEnabled.');
}
// For adopted dev, preserve its current origin without a Lambda/URL dependency cycle.
// Fresh dev resolves its AWS-issued origin from requestContext on the first invocation.
const appOrigin = hostingEnabled
  ? pulumi.output(config.require('appOrigin'))
  : adoptExisting
    ? aws.lambda
        .getFunctionUrlOutput({ functionName }, { provider })
        .functionUrl.apply((url) => url.replace(/\/$/, ''))
    : pulumi.output(configuredDevOrigin ?? '');
if (hostingEnabled) {
  if (!googleClientId || !googleSecretArn)
    throw new Error('Hosting exige appOrigin, googleClientId e googleClientSecretArn.');
  accountId.apply((id) => {
    if (!googleSecretArn.startsWith(`arn:aws:secretsmanager:us-east-1:${id}:secret:`))
      throw new Error(
        'googleClientSecretArn deve pertencer à conta AWS autenticada e à região us-east-1.',
      );
  });
  if (customDomainEnabled && config.require('appOrigin') !== `https://${domainName}`)
    throw new Error('appOrigin deve corresponder ao domainName configurado.');
  const origin = config.require('appOrigin');
  if (new URL(origin).origin !== origin || !origin.startsWith('https://'))
    throw new Error('appOrigin deve ser uma origem HTTPS sem caminho ou barra final.');
}
const environment = pulumi.all([appOrigin, pushPrivateKey]).apply(([origin, privateKey]) => ({
  NODE_ENV: hostingEnabled ? 'production' : 'development',
  DYNAMODB_TABLE: tableName,
  APP_ORIGIN: origin,
  AUTH_MODE: hostingEnabled ? 'google' : 'development',
  DEV_LOGIN_ENABLED: hostingEnabled ? 'false' : 'true',
  GOOGLE_CLIENT_ID: hostingEnabled ? googleClientId! : '',
  GOOGLE_CLIENT_SECRET_ARN: hostingEnabled ? googleSecretArn! : '',
  PUSH_PUBLIC_KEY: pushPublicKey,
  PUSH_PRIVATE_KEY: privateKey,
  PUSH_SUBJECT: pushSubject,
}));
if (!existsSync(lambdaCodePath)) {
  throw new Error('Execute npm run build e npm run build:lambda antes do Pulumi.');
}

const executionRole = !adoptExisting
  ? new aws.iam.Role(
      'execution-role',
      {
        name: migrateLegacyDev ? `${functionName}-role` : functionName,
        assumeRolePolicy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { Service: 'lambda.amazonaws.com' },
              Action: 'sts:AssumeRole',
            },
          ],
        }),
      },
      { provider, ...safety, ...legacyAlias('api-role') },
    )
  : undefined;
const logGroup = !adoptExisting
  ? new aws.cloudwatch.LogGroup(
      'api-logs',
      {
        name: `/aws/lambda/${functionName}`,
        retentionInDays: 7,
      },
      { provider, ...safety },
    )
  : undefined;
const executionPolicy = executionRole
  ? new aws.iam.RolePolicy(
      'execution-policy',
      {
        role: executionRole.name,
        policy: pulumi.all([table.arn, logGroup!.arn]).apply(([tableArn, logArn]) =>
          JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Effect: 'Allow',
                Action: [
                  'dynamodb:GetItem',
                  'dynamodb:PutItem',
                  'dynamodb:DeleteItem',
                  'dynamodb:Query',
                ],
                Resource: tableArn,
              },
              {
                Effect: 'Allow',
                Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
                Resource: `${logArn}:*`,
              },
            ],
          }),
        ),
      },
      { provider, ...safety, ...legacyAlias('api-policy') },
    )
  : undefined;

const api = new aws.lambda.Function(
  'api',
  {
    name: functionName,
    role: executionRole?.arn ?? externalRoleArn!,
    packageType: 'Zip',
    runtime: 'nodejs24.x',
    handler: 'index.handler',
    memorySize: 256,
    timeout: pushEnabled ? 60 : 15,
    architectures: ['x86_64'],
    ephemeralStorage: { size: 512 },
    loggingConfig: { logFormat: 'Text', logGroup: `/aws/lambda/${functionName}` },
    code: new pulumi.asset.FileArchive(lambdaCodePath),
    sourceCodeHash: createHash('sha256').update(readFileSync(lambdaCodePath)).digest('base64'),
    environment: { variables: pulumi.secret(environment) },
  },
  {
    provider,
    ...adoption(functionName),
    ...legacyAlias('api-function'),
    dependsOn: executionPolicy ? [executionPolicy] : [],
    additionalSecretOutputs: ['environment'],
    ignoreChanges: ['tags', 'tagsAll', 'vpcConfig', 'tracingConfig'],
  },
);

const devFunctionUrl = !hostingEnabled
  ? new aws.lambda.FunctionUrl(
      'dev-url',
      {
        functionName: api.name,
        authorizationType: 'NONE',
        invokeMode: 'BUFFERED',
      },
      { provider, ...adoption(functionName) },
    )
  : undefined;
if (devFunctionUrl) {
  new aws.lambda.Permission(
    'dev-url-access',
    {
      function: api.name,
      statementId: 'FunctionURLAllowPublicAccess',
      action: 'lambda:InvokeFunctionUrl',
      principal: '*',
      functionUrlAuthType: 'NONE',
    },
    { provider, ...adoption(`${functionName}/FunctionURLAllowPublicAccess`) },
  );
  new aws.lambda.Permission(
    'dev-url-invoke',
    {
      function: api.name,
      statementId: 'FunctionURLAllowInvokeAction',
      action: 'lambda:InvokeFunction',
      principal: '*',
      invokedViaFunctionUrl: true,
    },
    { provider, ...adoption(`${functionName}/FunctionURLAllowInvokeAction`) },
  );
}

if (hostingEnabled && googleSecretArn) {
  new aws.iam.RolePolicy(
    'google-oauth-secret-read',
    {
      role: executionRole?.name ?? externalRoleArn!.split('/').pop()!,
      policy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: 'secretsmanager:GetSecretValue',
            Resource: googleSecretArn,
          },
        ],
      }),
    },
    { provider },
  );
}

if (pushEnabled) {
  const rule = new aws.cloudwatch.EventRule(
    'maintenance-push',
    {
      name: `${resourcePrefix}-dev-maintenance-push`,
      scheduleExpression: 'rate(15 minutes)',
    },
    { provider },
  );
  const invoke = new aws.lambda.Permission(
    'allow-maintenance-push',
    {
      action: 'lambda:InvokeFunction',
      function: api.name,
      principal: 'events.amazonaws.com',
      sourceArn: rule.arn,
    },
    { provider },
  );
  new aws.cloudwatch.EventTarget(
    'maintenance-push-target',
    {
      rule: rule.name,
      arn: api.arn,
    },
    { provider, dependsOn: [invoke] },
  );
}

let dnsZone: aws.route53.Zone | undefined;
if (customDomainEnabled) {
  dnsZone = new aws.route53.Zone(
    'dns',
    {
      name: domainName!,
      comment: 'AutoKeep public DNS zone',
    },
    {
      provider,
      ...safety,
      ...(config.get('hostedZoneId') ? { import: config.get('hostedZoneId') } : {}),
    },
  );
}

export const databaseName = table.name;
export const databaseArn = table.arn;
export const apiName = api.name;
export const apiArn = api.arn;
export const region = 'us-east-1';
export const dnsZoneId = dnsZone?.zoneId ?? null;
export const dnsNameServers = dnsZone?.nameServers ?? null;

let hostingBucketName: pulumi.Output<string> | undefined;
let hostingApiUrl: pulumi.Output<string> | undefined;
let hostingCloudFrontUrl: pulumi.Output<string> | undefined;
let hostingDistributionId: pulumi.Output<string> | undefined;

if (hostingEnabled) {
  const webPath = resolve(process.cwd(), '../dist/web');
  if (!existsSync(webPath))
    throw new Error('Execute npm run build antes de ativar hostingEnabled.');

  const bucketName = pulumi.interpolate`${resourcePrefix}-${stack}-web-${accountId}`;
  const bucket = new aws.s3.BucketV2(
    'web',
    {
      bucket: bucketName,
      forceDestroy: false,
    },
    { provider, ...safety },
  );
  new aws.s3.BucketPublicAccessBlock(
    'web-public-access',
    {
      bucket: bucket.id,
      blockPublicAcls: true,
      blockPublicPolicy: true,
      ignorePublicAcls: true,
      restrictPublicBuckets: true,
    },
    { provider },
  );
  new aws.s3.BucketServerSideEncryptionConfigurationV2(
    'web-encryption',
    {
      bucket: bucket.id,
      rules: [{ applyServerSideEncryptionByDefault: { sseAlgorithm: 'AES256' } }],
    },
    { provider },
  );
  const originAccess = new aws.cloudfront.OriginAccessControl(
    'web-origin-access',
    {
      name: `${resourcePrefix}-${stack}-web`,
      description: 'Private S3 access for AutoKeep CloudFront distribution',
      originAccessControlOriginType: 's3',
      signingBehavior: 'always',
      signingProtocol: 'sigv4',
    },
    { provider },
  );

  const websiteFiles = staticFiles(webPath);
  const websiteObjects = websiteFiles.map((file) => {
    const key = relative(webPath, file).split(sep).join('/');
    return new aws.s3.BucketObjectv2(
      `web-${createHash('sha1').update(key).digest('hex').slice(0, 12)}`,
      {
        bucket: bucket.id,
        key,
        source: new pulumi.asset.FileAsset(file),
        contentType: mimeType(file),
        cacheControl: key === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      },
      { provider },
    );
  });

  const httpApi = new aws.apigatewayv2.Api(
    'http-api',
    {
      name: `${resourcePrefix}-${stack}-http`,
      protocolType: 'HTTP',
      description: 'AutoKeep application API',
    },
    { provider, ...safety },
  );
  const integration = new aws.apigatewayv2.Integration(
    'lambda-integration',
    {
      apiId: httpApi.id,
      integrationType: 'AWS_PROXY',
      integrationUri: migrateLegacyDev ? api.invokeArn : api.arn,
      payloadFormatVersion: '2.0',
      timeoutMilliseconds: 15000,
    },
    { provider, ...safety, ...legacyAlias('api-integration') },
  );
  const route = new aws.apigatewayv2.Route(
    'all-api-routes',
    {
      apiId: httpApi.id,
      routeKey: migrateLegacyDev ? 'ANY /api/{proxy+}' : '$default',
      target: pulumi.interpolate`integrations/${integration.id}`,
    },
    { provider, ...safety, ...legacyAlias('api-proxy') },
  );
  const stage = new aws.apigatewayv2.Stage(
    'default-stage',
    {
      apiId: httpApi.id,
      name: '$default',
      autoDeploy: true,
    },
    { provider, dependsOn: [route], ...safety, ...legacyAlias('api-stage') },
  );
  new aws.lambda.Permission(
    'allow-http-api',
    {
      action: 'lambda:InvokeFunction',
      function: api.name,
      principal: 'apigateway.amazonaws.com',
      sourceArn: pulumi.interpolate`arn:aws:execute-api:us-east-1:${accountId}:${httpApi.id}/*/*`,
      statementId: 'AllowAutoKeepHttpApiInvoke',
    },
    { provider, ...safety },
  );

  const spaRewrite = new aws.cloudfront.Function(
    'spa-rewrite',
    {
      name: `${resourcePrefix}-${stack}-spa-rewrite`,
      runtime: 'cloudfront-js-2.0',
      comment: 'Serve index.html for production client-side routes',
      publish: true,
      code: `function handler(event) {
  var request = event.request;
  if (!request.uri.includes('.')) request.uri = '/index.html';
  return request;
}`,
    },
    { provider, ...safety },
  );
  let validatedCertificateArn: pulumi.Input<string> | undefined;
  if (customDomainEnabled) {
    if (!dnsZone) throw new Error('O domínio customizado exige uma zona DNS.');
    const certificate = new aws.acm.Certificate(
      'web-certificate',
      {
        domainName: domainName!,
        validationMethod: 'DNS',
      },
      { provider, ...safety },
    );
    const validationRecord = new aws.route53.Record(
      'web-certificate-validation',
      {
        zoneId: dnsZone.zoneId,
        name: certificate.domainValidationOptions.apply((options) => options[0].resourceRecordName),
        type: certificate.domainValidationOptions.apply((options) => options[0].resourceRecordType),
        records: [
          certificate.domainValidationOptions.apply((options) => options[0].resourceRecordValue),
        ],
        ttl: 60,
      },
      { provider, ...safety },
    );
    const validation = new aws.acm.CertificateValidation(
      'web-certificate-validation',
      {
        certificateArn: certificate.arn,
        validationRecordFqdns: [validationRecord.fqdn],
      },
      { provider, ...safety },
    );
    validatedCertificateArn = validation.certificateArn;
  }

  const distribution = new aws.cloudfront.Distribution(
    'web-cdn',
    {
      enabled: true,
      comment: 'AutoKeep frontend and API',
      ...(customDomainEnabled ? { aliases: [domainName!] } : {}),
      defaultRootObject: 'index.html',
      priceClass: 'PriceClass_All',
      origins: [
        {
          domainName: pulumi.interpolate`${httpApi.id}.execute-api.us-east-1.amazonaws.com`,
          originId: 'http-api',
          customOriginConfig: {
            httpPort: 80,
            httpsPort: 443,
            originProtocolPolicy: 'https-only',
            originSslProtocols: ['TLSv1.2'],
          },
        },
        {
          domainName: bucket.bucketRegionalDomainName,
          originId: 'private-s3',
          originAccessControlId: originAccess.id,
        },
      ],
      defaultCacheBehavior: {
        targetOriginId: 'private-s3',
        viewerProtocolPolicy: 'redirect-to-https',
        allowedMethods: ['GET', 'HEAD', 'OPTIONS'],
        cachedMethods: ['GET', 'HEAD'],
        cachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6',
        compress: true,
        functionAssociations: [
          {
            eventType: 'viewer-request',
            functionArn: spaRewrite.arn,
          },
        ],
      },
      orderedCacheBehaviors: [
        {
          pathPattern: '/api/*',
          targetOriginId: 'http-api',
          viewerProtocolPolicy: 'redirect-to-https',
          allowedMethods: ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'],
          cachedMethods: ['GET', 'HEAD'],
          cachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          originRequestPolicyId: 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
          compress: true,
        },
      ],
      restrictions: { geoRestriction: { restrictionType: 'none' } },
      viewerCertificate: customDomainEnabled
        ? {
            acmCertificateArn: validatedCertificateArn!,
            sslSupportMethod: 'sni-only',
            minimumProtocolVersion: 'TLSv1.2_2021',
          }
        : { cloudfrontDefaultCertificate: true },
    },
    {
      provider,
      dependsOn: [...websiteObjects, stage],
      ...safety,
    },
  );

  new aws.s3.BucketPolicy(
    'web-policy',
    {
      bucket: bucket.id,
      policy: pulumi.all([bucket.arn, distribution.arn]).apply(([bucketArn, distributionArn]) =>
        JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Sid: 'AllowCloudFrontReadOnly',
              Effect: 'Allow',
              Principal: { Service: 'cloudfront.amazonaws.com' },
              Action: 's3:GetObject',
              Resource: `${bucketArn}/*`,
              Condition: { StringEquals: { 'AWS:SourceArn': distributionArn } },
            },
          ],
        }),
      ),
    },
    { provider, dependsOn: [distribution], ...safety },
  );

  if (customDomainEnabled) {
    new aws.route53.Record(
      'web-domain-alias',
      {
        zoneId: dnsZone!.zoneId,
        name: domainName!,
        type: 'A',
        aliases: [
          {
            name: distribution.domainName,
            zoneId: distribution.hostedZoneId,
            evaluateTargetHealth: false,
          },
        ],
      },
      { provider, ...safety },
    );
    new aws.route53.Record(
      'web-domain-alias-ipv6',
      {
        zoneId: dnsZone!.zoneId,
        name: domainName!,
        type: 'AAAA',
        aliases: [
          {
            name: distribution.domainName,
            zoneId: distribution.hostedZoneId,
            evaluateTargetHealth: false,
          },
        ],
      },
      { provider, ...safety },
    );
  }

  hostingBucketName = bucket.bucket;
  hostingApiUrl = httpApi.apiEndpoint;
  hostingCloudFrontUrl = pulumi.interpolate`https://${distribution.domainName}`;
  hostingDistributionId = distribution.id;
}

export const staticBucketName = hostingBucketName ?? null;
export const apiGatewayUrl = hostingApiUrl ?? null;
export const cloudFrontUrl = hostingCloudFrontUrl ?? null;
export const cloudFrontDistributionId = hostingDistributionId ?? null;
export const googleCallbackUrl = hostingEnabled
  ? appOrigin.apply((origin) => new URL('/api/auth/google/callback', origin).href)
  : null;

export const appUrl =
  devFunctionUrl?.functionUrl.apply((url) => url.replace(/\/$/, '')) ?? config.require('appOrigin');
