// Writes THIRD-PARTY-NOTICES.md from the licences of the packages bundled into dist/ (run the build first).
// Run with: node scripts/make-notices.mjs  (add --check to only check the file is up to date)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const bundled = JSON.parse(readFileSync('dist/bundled-packages.json', 'utf8'));

let out = '# Third-party notices\n\nZion Mail Viewer includes the following open-source packages. Their licences are reproduced below.\n';
for (const name of bundled) {
  const dir = join('node_modules', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const licenceFile = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  if (!licenceFile) {
    throw new Error(`No licence file in ${name}`);
  }
  const homepage = pkg.homepage || (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url) || '';
  out += `\n## ${name} ${pkg.version}\n\nLicence: ${pkg.license}${homepage ? ` · ${homepage.replace(/^git\+/, '').replace(/\.git$/, '')}` : ''}\n\n\`\`\`text\n${readFileSync(join(dir, licenceFile), 'utf8').trim()}\n\`\`\`\n`;
}
if (process.argv.includes('--check')) {
  if (readFileSync('THIRD-PARTY-NOTICES.md', 'utf8') !== out) {
    console.error('THIRD-PARTY-NOTICES.md is out of date: run node scripts/make-notices.mjs');
    process.exit(1);
  }
  console.log('THIRD-PARTY-NOTICES.md is up to date.');
} else {
  writeFileSync('THIRD-PARTY-NOTICES.md', out);
  console.log(`Wrote notices for ${bundled.length} packages.`);
}
