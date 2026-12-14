import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const {outputFiles} = await build({
  absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
  entryPoints: {
    'site.bundle': 'imgs/site.js',
    'hero-scene.bundle': 'assets/hero-scene.js'
  },
  outdir: 'imgs',
  loader: { '.svg': 'dataurl' },
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'linked'
});

// Keep index.html editable and self-contained; only the marked blocks are generated.
const page = new URL('../index.html', import.meta.url);
let html = await readFile(page, 'utf8');
for (const file of outputFiles) {
  const name = basename(file.path);
  if (name === 'hero-scene.bundle.js') {
    const license = await readFile(new URL('../node_modules/three/LICENSE', import.meta.url), 'utf8');
    await writeFile(file.path, `/*! Three.js: see ${name}.LEGAL.txt */\n${file.text}`);
    await writeFile(`${file.path}.LEGAL.txt`, license);
    continue;
  }
  if (name !== 'site.bundle.css' && name !== 'site.bundle.js') {
    await writeFile(file.path, file.contents);
    continue;
  }
  const tag = name.endsWith('.css') ? 'style' : 'script';
  const start = `<${tag} data-bundle="site">`;
  const end = `</${tag}>`;
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  if (from < 0 || to < 0 || file.text.includes(end)) throw new Error(`Invalid inline ${tag} block`);
  html = html.slice(0, from + start.length) + '\n' + file.text + html.slice(to);
}
await writeFile(page, html);
