// SPDX-License-Identifier: GPL-3.0-only
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// --out <file> writes somewhere else. --overlay <dir> prefers files found in that folder (dir/src/..., dir/assets/...).
const option = name => { const i = process.argv.indexOf(name); return i < 0 ? '' : process.argv[i + 1]; };
const overlay = option('--overlay');
const locate = file => { const o = overlay && path.resolve(overlay, file); return o && fs.existsSync(o) ? o : path.join(__dirname, file); };
const read = file => fs.readFileSync(locate(file), 'utf8');
// Every scan in assets/tex (webp) and mesh in assets/bin (bin) is embedded under its folder/name.
function embed(folder, extension) {
  const keys = new Set();
  for (const base of [__dirname, overlay && path.resolve(overlay)].filter(Boolean)) {
    const top = path.join(base, folder);
    if (fs.existsSync(top)) for (const f of fs.readdirSync(top, { recursive: true })) if (String(f).endsWith(extension)) keys.add(String(f).split(path.sep).join('/'));
  }
  const out = {};
  for (const key of [...keys].sort()) out[key.slice(0, -extension.length)] = fs.readFileSync(locate(folder + '/' + key)).toString('base64');
  return JSON.stringify(out);
}
const modules = [
  'materials', 'look', 'sky', 'shadows', 'ice', 'snow', 'solids', 'sledlook', 'foliage', 'spray', 'post',
  'engine', 'mapdata', 'channel', 'poi', 'inspect', 'building-model',
  'landings', 'shore-profile', 'grove', 'terrain', 'places', 'sled', 'replay', 'dynamics',
  'timing', 'guide'
];
const shell = read('src/shell.html').replace('{{THREE}}', () => read('vendor/three.min.js'));
const atlas = fs.readFileSync(locate('assets/winter.webp')).toString('base64');
const ui = read('src/interface.inc').replace('{{WINTER_ATLAS}}', () => atlas);
const preamble = "'use strict';\nconst fullRide=true;\nconst BRIDGE_AO=" + read('assets/bridge.json') + ';\nconst TEX=' + embed('assets/tex', '.webp') + ';\nconst BIN=' + embed('assets/bin', '.bin') + ';\n';
const game = preamble + modules.map(name => read('src/' + name + '.js')).join('\n') + '\n';
const output = shell + game + ui;
const target = option('--out') ? path.resolve(option('--out')) : path.join(__dirname, 'Red-River-Run-9.html');
new vm.Script(output.split('<script>').pop().split('</script>')[0]);
if (process.argv.includes('--check')) {
  if (read('Red-River-Run-9.html') !== output) throw Error('Run node build.cjs to refresh the offline game.');
  console.log('The HTML matches the source.');
} else {
  fs.writeFileSync(target, output);
  console.log('Built ' + path.basename(target) + ' ' + (output.length / 1e6).toFixed(1) + ' MB');
}
