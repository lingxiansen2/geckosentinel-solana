import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const aliasPlugin = {
  name: 'tsconfig-alias',
  setup(build) {
    build.onResolve({ filter: /^@\// }, (args) => {
      const subPath = args.path.slice(2);
      const base = path.join(rootDir, 'src', subPath);
      return { path: `${base}.ts` };
    });
  },
};

await esbuild.build({
  entryPoints: [path.join(rootDir, 'mcp/server.ts')],
  outfile: path.join(rootDir, 'dist/mcp/server.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  banner: { js: '#!/usr/bin/env node' },
  plugins: [aliasPlugin],
});

await esbuild.build({
  entryPoints: [path.join(rootDir, 'bin/geckosentinel-cli.ts')],
  outfile: path.join(rootDir, 'dist/cli.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
  banner: { js: '#!/usr/bin/env node' },
  plugins: [aliasPlugin],
});

console.log('Built dist/mcp/server.mjs and dist/cli.mjs');
