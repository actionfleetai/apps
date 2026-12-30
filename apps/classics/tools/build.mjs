// Builds games into dist/<id>/, each a whole Version, with its source beside
// it so that anyone can remix it.
//   node tools/build.mjs [chess …]      every game, if none is named
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bundle } from '../kit/remix/bundle.mjs';
import { follow, partOf } from '../kit/test/imports.ts';
import { copyFonts } from './fonts.mjs';

export const home = join(import.meta.dirname, '..');
export const games = async () => (await readdir(join(home, 'games'))).filter((id) => existsSync(join(home, 'games', id, 'game.json'))).sort();
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));

/** Packs every game has, whatever its skins are from. */
const ALWAYS = ['sounds', 'faces'];

/** Copies the game's own art, and of each pack it uses the files that pack names. Gives back the packs. */
async function art(id, info, out) {
  const from = join(home, 'games', id, 'art');
  await mkdir(join(out, 'art'), { recursive: true });
  for (const name of ['cover.webp', 'icon.webp']) if (existsSync(join(from, name))) await cp(join(from, name), join(out, 'art', name));
  const packs = new Set(ALWAYS);
  for (const skin of info.skins) {
    if (existsSync(join(from, skin))) await cp(join(from, skin), join(out, 'art', skin), { recursive: true });
    if (existsSync(join(from, skin, 'skin.json'))) for (const pack of (await json(join(from, skin, 'skin.json'))).from ?? []) packs.add(pack);
  }
  for (const pack of packs) {
    const kit = join(home, 'kit/art', pack);
    if (!existsSync(join(kit, 'skin.json'))) {
      if (!ALWAYS.includes(pack)) throw new Error(`${id}: there is no pack ${pack} in kit/art`);
      // An empty one, because the page asks for it.
      await mkdir(join(out, 'art', pack), { recursive: true });
      await writeFile(join(out, 'art', pack, 'skin.json'), JSON.stringify({ name: pack }));
      continue;
    }
    const skin = await json(join(kit, 'skin.json'));
    const files = ['skin.json', ...Object.values(skin.parts ?? {}).map((one) => one.file), ...Object.values(skin.sounds ?? {}).map((one) => one.file)];
    for (const file of files) {
      await mkdir(dirname(join(out, 'art', pack, file)), { recursive: true });
      await cp(join(kit, file), join(out, 'art', pack, file));
    }
  }
  return [...packs];
}

/** The parts of the kit that a game's imports lead to. */
async function partsOf(id) {
  const game = join(home, 'games', id);
  return [...new Set(follow((await readdir(game)).filter((file) => /\.tsx?$/.test(file)).map((file) => join(game, file))).map(partOf))].filter((part) => part.startsWith('kit/'));
}

/** Whose work is in it, and on what terms: some licences ask that their words go with every copy. The page shows it too. */
async function notices(info, out, parts, packs) {
  const words = [`What is in ${info.title}, and on what terms`];
  const add = (title, text) => words.push(`${title}\n${'='.repeat(title.length)}\n\n${text.trim()}`);
  const skins = [];
  for (const name of [...info.skins, ...packs]) {
    const skin = await json(join(out, 'art', name, 'skin.json')).catch(() => ({}));
    if (skin.license) skins.push(`art/${name}/: ${skin.name}, by ${skin.by}. ${skin.license}`);
  }
  for (const { file, license, from } of info.licenses ?? []) skins.push(`${file}: from ${from}. ${license}`);
  add('Pictures and sounds', skins.join('\n'));
  const own = [...parts, ...packs.flatMap((pack) => [`kit/art/${pack}`, `kit/art/${dirname(pack)}`])];
  for (const part of new Set(own)) {
    for (const file of ['LICENSES.txt', 'LICENSE.md']) if (existsSync(join(home, part, file))) add(part.replace('kit/', ''), await readFile(join(home, part, file), 'utf8'));
  }
  const module = (name) => readFile(join(home, 'node_modules', name, 'LICENSE'), 'utf8');
  add('Preact, in app.js', await module('preact'));
  add('Geist and Geist Mono, in fonts/', await module('@fontsource-variable/geist'));
  await writeFile(join(out, 'NOTICES.txt'), `${words.join('\n\n\n')}\n`);
}

/** The source a remixer builds from: this game, each part of the kit that its imports lead to, and the rules SDK. */
async function source(id, info, out, parts) {
  const to = join(out, 'src');
  await cp(join(home, 'games', id), join(to, 'games', id), { recursive: true, filter: (file) => !/\/games\/[^/]+\/(art|art\.\w+|game\.json|__pycache__)$/.test(file) });
  for (const part of ['kit/remix', ...parts]) await cp(join(home, part), join(to, part), { recursive: true, filter: (file) => !/\.test\.ts$/.test(file) });
  await mkdir(join(to, 'sdk'), { recursive: true });
  await cp(join(home, '../../shared/rules/src/index.ts'), join(to, 'sdk/rules.ts'));
  await rm(join(to, 'kit/remix/REMIX.md'), { force: true });
  await cp(join(home, 'kit/remix/build.mjs'), join(to, 'build.mjs'));
  await rm(join(to, 'kit/remix/build.mjs'), { force: true });
  await writeFile(join(to, 'package.json'), `${JSON.stringify({ name: `${id}-remix`, private: true, type: 'module', scripts: { build: `node build.mjs ${id}`, start: `node build.mjs ${id} --serve`, test: `node --test games/${id}/test.ts`, record: `node games/${id}/test.ts --record` }, dependencies: { '@actionfleet/rules': 'file:./sdk-rules', esbuild: '^0.28.2', preact: '^10.0.0' } }, null, 2)}\n`);
  await mkdir(join(to, 'sdk-rules'), { recursive: true });
  await cp(join(to, 'sdk/rules.ts'), join(to, 'sdk-rules/index.ts'));
  await rm(join(to, 'sdk'), { recursive: true });
  await writeFile(join(to, 'sdk-rules/package.json'), `${JSON.stringify({ name: '@actionfleet/rules', version: '0.0.0', type: 'module', exports: './index.ts' }, null, 2)}\n`);
  const words = await readFile(join(home, 'kit/remix/REMIX.md'), 'utf8');
  await writeFile(join(out, 'REMIX.md'), words.replaceAll('{{id}}', id).replaceAll('{{title}}', info.title).replaceAll('{{skins}}', info.skins.map((skin) => `\`art/${skin}/\``).join(', ')));
}

/** Builds one game; `out` is its folder. `quick` leaves out what only a remixer needs. */
export async function buildGame(id, { out = join(home, 'dist', id), quick = false } = {}) {
  const info = await json(join(home, 'games', id, 'game.json'));
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(join(home, 'games', id, 'game.json'), join(out, 'game.json'));
  const parts = await partsOf(id);
  await notices(info, out, parts, await art(id, info, out));
  await bundle({ source: home, id, out });
  await copyFonts(join(out, 'fonts'));
  if (!quick) await source(id, info, out, parts);
  return out;
}

export async function weigh(folder) {
  let sum = 0;
  for (const one of await readdir(folder, { recursive: true, withFileTypes: true })) if (one.isFile()) sum += (await stat(join(one.parentPath, one.name))).size;
  return sum;
}

/** The most a game's own pictures may weigh, in bytes: a phone fetches them before the first move. */
const MOST_ART = 700 * 1024;

/** What a finished game has, and this one has not yet. Only said: a game in the making builds all the same. */
async function missing(id) {
  const folder = join(home, 'games', id);
  const { game } = await import(join(folder, 'rules.ts'));
  const { presets } = await json(join(folder, 'record.json')).catch(() => ({ presets: {} }));
  const heavy = existsSync(join(folder, 'art')) ? await weigh(join(folder, 'art')) : 0;
  const fresh = (await json(join(folder, 'game.json'))).presets.filter((one) => presets[one.id] === undefined).map((one) => one.id);
  return [
    ...(heavy > MOST_ART ? [`${Math.ceil((heavy - MOST_ART) / 1024)} KB less art: its own is ${Math.ceil(heavy / 1024)} KB, and 700 KB is the most`] : []),
    ...(fresh.length ? [`no recorded game of ${fresh.join(', ')}. Once it is done: node games/${id}/test.ts --record`] : []),
    ...(game.hidden && !game.redeal ? ['no `redeal` in rules.ts, so nothing checks that what is hidden stays hidden'] : []),
  ];
}

if (process.argv[1] === import.meta.filename) {
  const asked = process.argv.slice(2);
  for (const id of asked.length ? asked : await games()) {
    const out = await buildGame(id);
    console.log(id, `${Math.round((await weigh(out)) / 1024)} KB`, out);
    for (const what of await missing(id)) console.log(`  missing: ${what}`);
  }
}
