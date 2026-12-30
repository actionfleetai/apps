// What a file needs, by following its imports. The build carries that into a
// Version's src/, and the tests check that imports go one way:
//
//   games → kit/engines → kit/rules, kit/web, kit/words
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The files that `file` names, from its own folder. `type`: only for the type checker, gone when it runs. */
export function importsOf(file: string): { file: string; type: boolean }[] {
  if (!/\.(ts|tsx|mjs)$/.test(file)) return [];
  const text = readFileSync(file, 'utf8');
  const found = [...text.matchAll(/^\s*(?:import|export)\s+(type\s)?(?:[\w\s{},*$]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm), ...text.matchAll(/\bimport(\s)?\(\s*['"](\.[^'"]+)['"]/g)];
  return found.map(([, type, name]) => ({ file: join(dirname(file), name!), type: !!type?.trim() }));
}

/** These files and all they lead to. Without `types`, only what is there when it runs. */
export function follow(files: string[], { types = true } = {}): string[] {
  const seen = new Set(files);
  for (const file of seen) for (const one of importsOf(file)) if ((types || !one.type) && existsSync(one.file)) seen.add(one.file);
  return [...seen];
}

/** Which part of the whole a file is in: `games/chess`, `kit/rules`, `kit/engines/patience`. */
export const partOf = (file: string): string => /.*\/((?:games|kit\/engines|kit)\/[^/]+)\//.exec(file)?.[1] ?? '';
