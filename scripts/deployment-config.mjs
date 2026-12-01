import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function deploymentStack(stack, prefix = process.env.PULUMI_STACK_PREFIX) {
  if (!['dev', 'prod'].includes(stack)) throw new Error('Use dev ou prod.');
  if (prefix && !/^[A-Za-z0-9_-]+\/autokeep$/.test(prefix))
    throw new Error('PULUMI_STACK_PREFIX deve ser SUA_ORGANIZACAO/autokeep.');
  return prefix ? `${prefix}/${stack}` : stack;
}

// Only migrate settings of the former adoption-only program. Managed stacks
// must keep their IAM role/log group in state and must never become adopted.
export function deploymentConfigMigration(config) {
  const value = (name) => config[`autokeep:${name}`]?.value;
  const updates = {};
  if (value('roleArn') && value('accountId') && value('adoptExisting') === undefined)
    updates.adoptExisting = 'true';
  if (value('customDomainEnabled') === 'true' && !value('domainName'))
    updates.domainName = new URL(value('appOrigin')).hostname;
  return updates;
}

export function refreshDeploymentConfig(stack) {
  const target = deploymentStack(stack);
  const run = (args, capture = false) => {
    const result = spawnSync('pulumi', [...args, '--stack', target, '--non-interactive'], {
      cwd: 'pulumi-start-aws',
      ...(capture ? { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] } : { stdio: 'inherit' }),
    });
    if (result.error || result.status !== 0)
      throw new Error(
        `Não foi possível recuperar a configuração de ${target}; verifique o backend e seu acesso à stack.`,
      );
    return result.stdout;
  };
  // Restores the configuration saved with the last successful deployment,
  // including encrypted values, into a gitignored stack settings file.
  run(['config', 'refresh', '--force']);
  const config = JSON.parse(run(['config', '--json'], true));
  for (const [key, value] of Object.entries(deploymentConfigMigration(config)))
    run(['config', 'set', `autokeep:${key}`, value]);
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    refreshDeploymentConfig(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
