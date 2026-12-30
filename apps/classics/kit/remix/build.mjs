// Builds this Version again from src/, after a change to its rules or its
// view: npm run build. With --serve it then serves it here: npm start.
import { join } from 'node:path';
import { context } from 'esbuild';
import { bundle } from './kit/remix/bundle.mjs';

const [id, serve] = process.argv.slice(2);
const top = join(import.meta.dirname, '..');
await bundle({ source: import.meta.dirname, id, out: top });
if (serve) {
  const { port } = await (await context({})).serve({ servedir: top, host: 'localhost', port: 8000 });
  console.log(`http://localhost:${port}`);
} else console.log('built');
