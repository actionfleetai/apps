// A skin is a folder: `art/<skin>/skin.json` names every part of the game that
// can be seen or heard, and the file for each. To reskin a game, change the
// files, or copy the folder and add its name to `skins` in game.json. Nothing
// is built. A part a skin leaves out comes from the packs it is `from`, then
// from the game's first skin.
export interface Part {
  file: string;
  /** What it is, and how it must be drawn to fit. */
  about?: string;
  /** Pixels, across and down. */
  size?: [number, number];
}
export interface SkinFile {
  name: string;
  by?: string;
  license?: string;
  /** Packs shared by several games, such as a deck of cards: folders beside this one. */
  from?: string[];
  parts?: Record<string, Part>;
  /** CSS colours. Each becomes `--c-<name>`. */
  colors?: Record<string, string>;
  sounds?: Record<string, { file: string; about?: string }>;
  /** Up to four parts that show what it is like, for the list of skins. */
  show?: string[];
}
export interface Skin {
  id: string;
  name: string;
  by: string;
  license: string;
  show: string[];
  /** Every part, wherever it came from: its address, and the folder that has it. */
  parts: Record<string, Part & { url: string; pack: string }>;
  colors: Record<string, string>;
  sounds: Record<string, { url: string; about: string; pack: string }>;
}

const read = async (pack: string): Promise<SkinFile> => {
  const answer = await fetch(`art/${pack}/skin.json`);
  if (!answer.ok) throw new Error(`art/${pack}/skin.json: ${answer.status}`);
  return (await answer.json()) as SkinFile;
};
const files = new Map<string, Promise<SkinFile>>();
const fileOf = (pack: string): Promise<SkinFile> => {
  let file = files.get(pack);
  if (!file) files.set(pack, (file = read(pack)));
  return file;
};

/** One skin, with what it lacks filled in from its packs and from the game's first skin. */
export async function loadSkin(id: string, first: string): Promise<Skin> {
  const own = await fileOf(id);
  const names = [id, ...(own.from ?? [])];
  if (id !== first) names.push(first, ...((await fileOf(first)).from ?? []));
  names.push('sounds', 'faces');
  const skin: Skin = { id, name: own.name, by: own.by ?? '', license: own.license ?? '', show: own.show ?? [], parts: {}, colors: {}, sounds: {} };
  const loaded = await Promise.all([...new Set(names)].map(async (pack) => ({ pack, file: await fileOf(pack).catch((): SkinFile => ({ name: pack })) })));
  for (const { pack, file } of loaded) {
    for (const [name, part] of Object.entries(file.parts ?? {})) {
      // Its own colour and another skin's table do not go together: dark ink would lie on dark cloth.
      if (name === 'table' && own.colors?.table && pack !== id && !own.from?.includes(pack)) continue;
      skin.parts[name] ??= { ...part, pack, url: `art/${pack}/${part.file}` };
    }
    for (const [name, color] of Object.entries(file.colors ?? {})) skin.colors[name] ??= color;
    for (const [name, sound] of Object.entries(file.sounds ?? {})) skin.sounds[name] ??= { url: `art/${pack}/${sound.file}`, about: sound.about ?? '', pack };
  }
  return skin;
}

/** Fetches and unpacks every picture, so that none is missing when the game begins. */
export async function preload(skin: Skin): Promise<void> {
  await Promise.all(
    Object.values(skin.parts).map(async ({ url }) => {
      const image = new Image();
      image.src = url;
      await image.decode().catch(() => {});
      kept.set(url, image);
    }),
  );
}
const kept = new Map<string, HTMLImageElement>();

/** The colours on the page, for style.css: `var(--c-table)`. */
export function paint(skin: Skin, on: HTMLElement): void {
  for (const name of [...on.style]) if (name.startsWith('--c-')) on.style.removeProperty(name);
  for (const [name, color] of Object.entries(skin.colors)) on.style.setProperty(`--c-${name}`, color);
}
