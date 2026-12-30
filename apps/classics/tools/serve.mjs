// Serves games on this machine without the platform: alone, against the
// computer and on one device. A change to a file is built on the next load.
//   node tools/serve.mjs [port]         then open the address it prints
import { createServer } from 'node:http';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { buildGame, games, home } from './build.mjs';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', mp3: 'audio/mpeg', woff2: 'font/woff2', md: 'text/plain', txt: 'text/plain' };

async function newest(folder) {
  let last = 0;
  for (const one of await readdir(folder, { recursive: true, withFileTypes: true })) if (one.isFile()) last = Math.max(last, (await stat(join(one.parentPath, one.name))).mtimeMs);
  return last;
}

/** Serves `/<id>/…` from builds in `out`. Gives back the server and its address. */
export async function serve({ port = 0, out = join(home, 'dist'), once = false } = {}) {
  const built = new Map();
  const fresh = async (id) => {
    const from = once && built.has(id) ? 0 : Math.max(await newest(join(home, 'games', id)), await newest(join(home, 'kit')));
    if (!built.has(id) || from > built.get(id).at) built.set(id, { at: Date.now(), done: buildGame(id, { out: join(out, id), quick: true }) });
    await built.get(id).done;
  };
  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://here');
      if (pathname === '/') {
        response.writeHead(200, { 'content-type': 'text/html' });
        return response.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Classics</title><body style="font:16px/2 system-ui;columns:12em">${(await games()).map((id) => `<a href="/${id}/">${id}</a><br>`).join('')}`);
      }
      const [, id, ...rest] = pathname.split('/');
      if (!/^[a-z0-9-]+$/.test(id) || !(await games()).includes(id)) throw new Error('no such game');
      if (!rest.length) return response.writeHead(302, { location: `/${id}/` }).end();
      const file = normalize(rest.join('/') || 'index.html');
      if (file.startsWith('..')) throw new Error('outside');
      if (file === 'index.html') await fresh(id);
      const body = await readFile(join(out, id, file));
      response.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      response.end(body);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' || /no such|outside/.test(error.message) ? 404 : 500, { 'content-type': 'text/plain' });
      response.end(String(error.message));
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

if (process.argv[1] === import.meta.filename) {
  const { url } = await serve({ port: Number(process.argv[2]) || 0 });
  console.log(url);
}
