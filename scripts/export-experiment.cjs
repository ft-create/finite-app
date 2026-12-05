'use strict';
// Export only the standalone brief and its static dependencies to the lab site.
// Usage: node scripts/export-experiment.cjs /path/to/export/finite
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sourceRoot = path.resolve(__dirname, '../public');
function exportExperiment(destination) {
  const output = path.resolve(destination);
  if (output === sourceRoot || output.startsWith(sourceRoot + path.sep)) throw new Error('Export outside the source public directory.');
  const files = ['designbrief/index.html', 'designbrief/preview.js', 'comparison.js', 'comparison.css', 'model/comparison.js', 'model/format.js', 'model/scale-reference.js', 'model/money-scale.js', 'icons/finite-mark.svg',
    // The Allotment identity the brief shows (mark, tile, wordmark, favicon) and its living element.
    'icons/finite-allotment.svg', 'icons/finite-allotment-tile.svg', 'icons/finite-allotment-mark.svg', 'icons/finite-allotment-wordmark.svg', 'allotment/allotment.mjs', ...fs.readdirSync(path.join(sourceRoot, 'art/scale')).filter(name => name.endsWith('.svg')).sort().map(name => 'art/scale/' + name)];
  // The comparisons use the same local 3D renderer as the app. Its chart
  // factory imports unit constants, even on the standalone comparison page.
  files.push('three/viewer.mjs','three/objects.mjs','three/chart-scenes.mjs','three/legacy-scenes.mjs',
    'vendor/three/three.module.js','vendor/three/three.core.js','vendor/three/LICENSE','vendor/three/package.json',
    'perspectives/data.mjs');
  const hashes = {};
  for (const file of files) {
    let content = fs.readFileSync(path.join(sourceRoot, file), 'utf8');
    if (file === 'designbrief/index.html') content = content.replace(/(src|href)="\/(?!\/)/g, '$1="/finite/');
    const target = path.join(output, file);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, content);
    hashes[file] = crypto.createHash('sha256').update(content).digest('hex');
  }
  fs.writeFileSync(path.join(output, 'bundle-manifest.json'), JSON.stringify({source: 'finite', rebuild: 'node scripts/export-experiment.cjs /path/to/export/finite', files: hashes}, null, 2) + '\n');
  return files;
}
if (require.main === module) {
  if (!process.argv[2]) throw new Error('Pass a destination directory outside this repository.');
  console.log('Exported ' + exportExperiment(process.argv[2]).length + ' files.');
}
module.exports = exportExperiment;
