// A whole Actionfleet on this machine: the real host on a fresh Postgres
// database, with the games landed on it, for playing online before anything is
// published. The platform is another repository, which is not public: a built
// checkout of it beside this one, or where FLEET says, and a local Postgres.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { home } from './build.mjs';
import { landGame } from './land.mjs';

export const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const run = promisify(execFile);
const root = resolve(process.env.FLEET ?? join(home, '../../../fleet'));
const ADMIN = process.env.E2E_POSTGRES ?? 'postgresql://af:af@127.0.0.1:5432/postgres';
// A person lands these, and af lets no agent act as one: not even the one running this.
const person = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDE|CODEX|ANTIGRAVITY|GEMINI_CLI|AI_AGENT$|AGENT$|AF_)/.test(name)));

export async function host({ port = 19500 + Math.floor(Math.random() * 400) } = {}) {
  const name = `af_classics_${Date.now().toString(36)}`;
  execFileSync('psql', [ADMIN, '-q', '-c', `create database ${name}`]);
  const db = new URL(ADMIN);
  db.pathname = `/${name}`;
  const platform = `http://localhost:${port}`;
  const env = { ...process.env, PORT: String(port), DATABASE_URL: db.toString(), PUBLIC_ORIGIN: platform, ADMIN_PORT: String(port + 1000), SHELL_DIR: `${root}/shell/dist`, RUNTIME_DIR: `${root}/runtime/dist`, LOG: 'warn,afhost=info' };
  const child = spawn(process.env.AFHOST_BIN ?? `${root}/target/debug/afhost`, [], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  let log = '';
  const code = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', () => reject(new Error(`the host stopped: ${log.slice(-600)}`)));
    child.stdout.on('data', (chunk) => {
      log = (log + chunk).slice(-20_000);
      const found = /\/join\/([a-z0-9]+)/.exec(log);
      if (found && log.includes('afhost is up')) resolve(found[1]);
    });
  });
  // up.mjs ends on a signal by itself, and drops the database first.
  const browser = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false });
  const folder = mkdtempSync(join(tmpdir(), 'classics-home-'));
  let token = '';
  const af = async (...args) => (await run(process.env.AF_BIN ?? `${root}/target/debug/af`, args, { env: { ...person, HOME: folder, AF_URL: platform, AF_TOKEN: token, AF_AS: '', AF_ON: '' }, cwd: root })).stdout.trim();
  /** A new Member in a browser of their own. */
  const member = async (called, link, screen = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ...screen });
    const page = await context.newPage();
    await page.goto(link);
    await page.locator('input').first().fill(called);
    await page.locator('button.primary').first().click();
    await page.waitForFunction(() => localStorage.getItem('af.accounts'));
    return page;
  };
  const stop = async () => {
    await browser.close();
    child.removeAllListeners('exit');
    const gone = new Promise((resolve) => child.on('exit', resolve));
    child.kill();
    await gone;
    execFileSync('psql', [ADMIN, '-q', '-c', `drop database if exists ${name} with (force)`]);
    rmSync(folder, { recursive: true, force: true });
  };
  // A host that cannot be used is not left running, nor its database.
  const owner = await member('Ana', `${platform}/join/${code}`).catch(async (error) => {
    await stop();
    throw error;
  });
  // Read from the browser, not from the page: the page goes on by itself once it has joined.
  const kept = (await owner.context().storageState()).origins.flatMap((origin) => origin.localStorage).find((item) => item.name === 'af.accounts');
  token = JSON.parse(kept.value).at(-1).token;
  return {
    platform, browser, af, member, owner,
    invite: async () => /https?:\/\/\S+\/join\/[a-z0-9]+/.exec(await af('invite'))[0],
    address: (id) => `http://${id}.localhost:${port}/`,
    land: (id) => landGame(id, { af }),
    stop,
  };
}
