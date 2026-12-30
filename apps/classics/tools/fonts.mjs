// Geist and Geist Mono, open source under the OFL, served by the host itself.
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

/** Copies them, and their licence, into a folder. */
export async function copyFonts(to) {
  await mkdir(to, { recursive: true });
  for (const name of ['geist', 'geist-mono']) {
    const from = dirname(require.resolve(`@fontsource-variable/${name}/package.json`));
    await copyFile(join(from, 'files', `${name}-latin-wght-normal.woff2`), join(to, `${name}.woff2`));
    await copyFile(join(from, 'LICENSE'), join(to, `${name}-LICENSE.txt`));
  }
}
