import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const entry = 'src/polytone.user.ts';
const source = await readFile(entry, 'utf8');
const header = source.match(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==$/m)?.[0];
if (!header || !header.includes('@version')) throw new Error('Missing userscript metadata');

await build({
  entryPoints: [entry],
  outfile: 'polytone.user.js',
  bundle: true,
  // Safari Userscripts runs the body via Function('{GM,GM_info}', code).
  // Keep strict mode inside our own function since that wrapper destructures its argument.
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  banner: { js: `${header}\n(() => {\n"use strict";` },
  footer: { js: '})();' },
  loader: { '.css': 'text' },
  legalComments: 'none'
});
