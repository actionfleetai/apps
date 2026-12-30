// game.json: everything about a game that is words and numbers, read as the
// page opens. A remixer changes it without a build.
import type { Value } from '../rules/options.ts';

export interface Preset {
  id: string;
  name: string;
  about: string;
  options?: Record<string, Value>;
  clock?: { base: number; plus: number };
  seats?: number;
}
export interface GameInfo {
  id: string;
  title: string;
  /** One short line. */
  about: string;
  /** Where it goes in the catalogue: board, cards, dice, puzzle, words or solitaire. */
  kind: string;
  tags: string[];
  /** Folders in art/, the first shown first. */
  skins: string[];
  how: { title: string; text: string }[];
  /** The variants: each is only a name for a set of options. */
  presets: Preset[];
  /** The folder in kit/engines/ that its rules are made with, if they are. */
  engine?: string;
  /** Files that were not made here: whose they are, and on what terms. `from` is a name and an address. */
  licenses?: { file: string; license: string; from: string }[];
}
