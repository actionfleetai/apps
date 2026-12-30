// Turns a game's folder into a Version's files: app.js, rules.js, style.css,
// worker.js and index.html. The repository's build uses it, and so does
// whoever remixes a Version, from its own `src/` (see REMIX.md there).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';

const plain = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** `source` holds `kit/` and `games/<id>/`; `alias` says where the SDK is, if it is not installed. */
export async function bundle({ source, id, out, alias = {} }) {
  const game = join(source, 'games', id);
  const entry = (contents) => ({ contents, resolveDir: game, loader: 'ts', sourcefile: 'entry.ts' });
  const common = { bundle: true, target: 'es2022', minify: true, legalComments: 'none', logLevel: 'warning', alias, nodePaths: [join(import.meta.dirname, '../../node_modules')] };
  await Promise.all([
    build({ ...common, stdin: entry("import { serve } from '../../kit/rules/index.ts';\nimport { game } from './rules.ts';\nserve(game);"), format: 'iife', outfile: join(out, 'rules.js') }),
    build({ ...common, stdin: entry("import { mount } from '../../kit/web/mount.tsx';\nimport view from './view.tsx';\nvoid mount(view);"), format: 'esm', jsx: 'automatic', jsxImportSource: 'preact', outfile: join(out, 'app.js') }),
  ]);
  const read = (file) => readFile(file, 'utf8').catch(() => '');
  const web = join(source, 'kit/web');
  await writeFile(join(out, 'worker.js'), await read(join(web, 'worker.js')));
  const info = JSON.parse(await read(join(out, 'game.json')));
  const styles = [join(web, 'tokens.css'), join(web, 'kit.css'), ...(info.engine ? [join(source, 'kit/engines', info.engine, 'style.css')] : []), join(game, 'style.css')];
  await writeFile(join(out, 'style.css'), (await Promise.all(styles.map(read))).join('\n'));
  const skin = JSON.parse((await read(join(out, 'art', info.skins[0], 'skin.json'))) || '{}');
  const page = await read(join(web, 'index.html'));
  await writeFile(join(out, 'index.html'), page.replaceAll('{{title}}', plain(info.title)).replaceAll('{{about}}', plain(info.about)).replaceAll('{{table}}', skin.colors?.table ?? '#24352c'));
}
