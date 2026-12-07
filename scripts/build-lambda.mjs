import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const output = 'dist/lambda';
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
rmSync('dist/autokeep-lambda.zip', { force: true });
await build({
  entryPoints: ['lambda/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  outfile: `${output}/index.js`,
});
if (process.platform === 'win32') {
  execFileSync('tar.exe', ['-a', '-cf', 'dist/autokeep-lambda.zip', '-C', output, 'index.js']);
} else {
  execFileSync('zip', ['-q', resolve('dist/autokeep-lambda.zip'), 'index.js'], {
    cwd: output,
  });
}
console.log('Pacote Lambda: dist/autokeep-lambda.zip');
