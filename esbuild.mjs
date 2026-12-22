// Bundles the extension (Node), the viewer script (browser) and, with --tests, the test files.
import * as esbuild from 'esbuild';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const production = process.argv.includes('--production');
const tests = process.argv.includes('--tests');

const common = {
  bundle: true,
  sourcemap: !production,
  minify: production,
  logLevel: 'info',
  legalComments: 'linked',
};

const builds = [
  {
    ...common,
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['vscode'],
  },
  {
    ...common,
    entryPoints: ['src/webview/main.ts'],
    outfile: 'dist/webview.js',
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
  },
];

if (tests) {
  rmSync('dist/test', { recursive: true, force: true });
  builds.push({
    ...common,
    sourcemap: true,
    entryPoints: readdirSync('test').filter((f) => f.endsWith('.test.ts')).map((f) => `test/${f}`),
    outdir: 'dist/test',
    outExtension: { '.js': '.cjs' },
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['vscode'],
  });
}

if (watch) {
  for (const options of builds) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  }
} else {
  const results = await Promise.all(builds.slice(0, 2).map((options) => esbuild.build({ ...options, metafile: true })));
  await Promise.all(builds.slice(2).map((options) => esbuild.build(options)));
  // Record which npm packages ship inside dist/, for THIRD-PARTY-NOTICES.md.
  const packages = new Set();
  for (const { metafile } of results) {
    for (const input of Object.keys(metafile.inputs)) {
      const match = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(input);
      if (match) {
        packages.add(match[1]);
      }
    }
  }
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/bundled-packages.json', JSON.stringify([...packages].sort(), null, 2) + '\n');
}
