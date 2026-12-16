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
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  banner: { js: header },
  loader: { '.css': 'text' },
  legalComments: 'none'
});
