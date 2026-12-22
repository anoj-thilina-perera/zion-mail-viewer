// Writes THIRD-PARTY-NOTICES.md from the licences of the packages bundled into dist/.
// Run with: node scripts/make-notices.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const bundled = ['postal-mime', '@kenjiuno/msgreader', '@kenjiuno/decompressrtf', 'rtf-stream-parser', 'iconv-lite', 'safer-buffer', 'dompurify'];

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
writeFileSync('THIRD-PARTY-NOTICES.md', out);
console.log(`Wrote notices for ${bundled.length} packages.`);
