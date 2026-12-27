const { execFileSync } = require('node:child_process');
const { readdirSync, accessSync, mkdirSync } = require('node:fs');
const { name, version } = require('../package.json');

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'])
  .toString()
  .trim();
const local = execFileSync('git', ['status', '--porcelain']).length > 0;
mkdirSync('releases', { recursive: true });
const archive = `releases/${name}-${version}-${commit}${local ? '-local' : ''}.zip`;
const files = ['app.js', 'package.json', 'package-lock.json'];
for (const path of readdirSync('dist', { recursive: true })) {
  if (
    path.endsWith('.js') ||
    path === 'device-catalog/data/catalog-priority.json'
  ) {
    files.push(`dist/${path}`);
  }
}
accessSync('dist/main.js');
accessSync('dist/device-catalog/data/catalog-priority.json');
execFileSync('zip', ['-q', '-X', '-FS', archive, ...files]);
execFileSync('unzip', ['-tq', archive]);
console.log(archive);
