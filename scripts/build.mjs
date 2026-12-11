import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
const renderer = await build({
  absWorkingDir: root, entryPoints: ['src/renderer.js'], outfile: 'renderer.js',
  bundle: true, format: 'iife', platform: 'browser', target: ['chrome120', 'safari17'],
  minify: true, legalComments: 'external', metafile: true, write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const rendererSource = renderer.outputFiles.find(file => file.path.endsWith('/renderer.js')).text;
const rendererLegal = (renderer.outputFiles.find(file => file.path.endsWith('.LEGAL.txt'))?.text || '').replace(/[ \t]+$/gm, '');
const result = await build({
  metafile: true, absWorkingDir: root, entryPoints: ['src/client.jsx'], outfile: 'dist/client.js',
  bundle: true, format: 'cjs', platform: 'browser', target: ['chrome120', 'safari17'],
  external: ['react'], loader: { '.css': 'text' }, minify: true, legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{
    name: 'isolated-mermaid-renderer',
    setup(plugin) {
      plugin.onResolve({ filter: /^#mermaid-renderer$/ }, () => ({ path: 'renderer-source', namespace: 'renderer' }));
      plugin.onLoad({ filter: /.*/, namespace: 'renderer' }, () => ({ contents: `export default ${JSON.stringify(rendererSource)}`, loader: 'js' }));
    },
  }],
  banner: { js: `window.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)},factory(require){const module={exports:{}};const exports=module.exports;` },
  footer: { js: 'return module.exports;}});\n// Renderer licenses: see client.js.LEGAL.txt and ../THIRD_PARTY_LICENSES.txt' },
});
await writeFile(new URL('../dist/client.js.LEGAL.txt', import.meta.url), rendererLegal);
const notices = [rendererLegal];
const inputs = [...Object.keys(renderer.metafile.inputs), ...Object.keys(result.metafile.inputs)];
const packageRoots = new Set(inputs.map(path => path.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]).filter(Boolean));
for (const packageRoot of [...packageRoots].sort()) {
  const directory = new URL(`../${packageRoot}/`, import.meta.url);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && /^(licen[cs]e|copying|notice)(\.|$)/i.test(entry.name)) {
      notices.push(`\n===== ${packageRoot} / ${entry.name} =====\n${await readFile(new URL(entry.name, directory), 'utf8')}`);
    }
  }
}
await writeFile(new URL('../THIRD_PARTY_LICENSES.txt', import.meta.url), notices.join('\n').replace(/[ \t]+$/gm, ''));
console.log('Built Mermaid client with a sandboxed, offline rendering document.');
