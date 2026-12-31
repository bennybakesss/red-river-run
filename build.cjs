// SPDX-License-Identifier: GPL-3.0-only
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const modules = [
  'engine', 'mapdata', 'channel', 'poi', 'inspect', 'building-model',
  'landings', 'shore-profile', 'terrain', 'places', 'sled', 'dynamics',
  'timing', 'guide'
];
const shell = read('src/shell.html').replace('{{THREE}}', () => read('vendor/three.min.js'));
const atlas = fs.readFileSync(path.join(__dirname, 'assets/winter.webp')).toString('base64');
const ui = read('src/interface.inc').replace('{{WINTER_ATLAS}}', () => atlas);
const preamble = "'use strict';\nconst fullRide=true;\nconst BRIDGE_AO=" + read('assets/bridge.json') + ';\n';
const game = preamble + modules.map(name => read('src/' + name + '.js')).join('\n') + '\n';
const output = shell + game + ui;
const target = path.join(__dirname, 'Red-River-Run-9.html');
new vm.Script(output.split('<script>').pop().split('</script>')[0]);
if (process.argv.includes('--check')) {
  if (read('Red-River-Run-9.html') !== output) throw Error('Run node build.cjs to refresh the offline game.');
  console.log('The HTML matches the source.');
} else {
  fs.writeFileSync(target, output);
  console.log('Built Red-River-Run-9.html');
}
