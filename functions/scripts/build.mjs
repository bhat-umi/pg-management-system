import { build } from 'esbuild';

await build({
  entryPoints: {
    index: 'src/index.ts',
    'scripts/bootstrapSuperAdmin': 'src/scripts/bootstrapSuperAdmin.ts',
  },
  outdir: 'lib',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  packages: 'external',
  sourcemap: false,
  logLevel: 'info',
});
