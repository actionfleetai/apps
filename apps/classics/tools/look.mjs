// Plays a game in a real browser, at three sizes, and says what is wrong:
// errors, missing pictures, text that is hard to read, things off the screen,
// too small to tap or under the platform's own buttons. Takes a move back where
// that may be done, and says what does not go back. Saves pictures to look at,
// and one sheet of them all.
//   node tools/look.mjs chess [--preset=blitz] [--way=same] [--seats=4] [--skin=night]
//     [--size=phone,small,wide,side] [--level=1] [--taps=40] [--out=folder] [--fast]
// Without --preset, a phone sees every preset and every skin, and the others the first.
// Never more than LOOK_AT_ONCE of these run at a time on one machine (2).
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { closeSync, mkdtempSync, openSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { home } from './build.mjs';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const [id, ...rest] = process.argv.slice(2);
if (!id) throw new Error('node tools/look.mjs <game> [--preset=…]');
const flags = Object.fromEntries(rest.map((one) => /^--([a-z]+)(?:=(.*))?$/.exec(one)).filter(Boolean).map(([, name, value]) => [name, value ?? true]));
const out = flags.out ?? join(home, 'dist/look', id);
const info = JSON.parse(await readFile(join(home, 'games', id, 'game.json'), 'utf8'));

for (const [flag, list] of [['preset', info.presets.map((one) => one.id)], ['skin', info.skins]]) if (flags[flag] && !list.includes(flags[flag])) throw new Error(`--${flag}=${flags[flag]}: there are ${list.join(', ')}`);

const SIZES = { phone: { width: 390, height: 844, mobile: true }, small: { width: 360, height: 640, mobile: true }, wide: { width: 1280, height: 800, mobile: false }, side: { width: 844, height: 390, mobile: true } };
const sizes = flags.size ? flags.size.split(',') : ['phone', 'small', 'wide'];
for (const size of sizes) if (!SIZES[size]) throw new Error(`--size=${size}: there are ${Object.keys(SIZES).join(', ')}`);

// Few browsers at once: a machine full of agents has four cores.
async function slot() {
  for (;;) {
    for (let n = 0; n < Number(process.env.LOOK_AT_ONCE ?? 2); n++) {
      const file = join(tmpdir(), `classics-look-${n}.lock`);
      try {
        const lock = openSync(file, 'wx');
        writeFileSync(lock, String(process.pid));
        closeSync(lock);
        const free = () => { try { unlinkSync(file); } catch {} };
        process.on('exit', free);
        for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));
        return free;
      } catch {
        // Left behind by one that was killed.
        try { process.kill(Number(await readFile(file, 'utf8')), 0); } catch (error) { if (error.code === 'ESRCH') try { unlinkSync(file); } catch {} }
      }
    }
    await new Promise((done) => setTimeout(done, 700 + Math.random() * 600));
  }
}

const free = await slot();
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const builds = mkdtempSync(join(tmpdir(), 'classics-look-'));
process.on('exit', () => rmSync(builds, { recursive: true, force: true }));
const { server, url } = await serve({ out: builds, once: true });
const browser = await chromium.launch();
const wrong = new Map();
const note = (where, what) => wrong.set(what, [...(wrong.get(what) ?? []), where]);
const shots = [];
const visits = [];

/** What can be seen to be wrong with the screen as it is. */
const inspect = () => {
  const found = [];
  const wide = document.documentElement.clientWidth, high = innerHeight;
  if (document.documentElement.scrollWidth > wide + 1) found.push(`the page scrolls sideways, ${document.documentElement.scrollWidth - wide} px`);
  for (const one of document.querySelectorAll('[data-missing]')) found.push(`no part named "${one.dataset.missing}" in the skin`);
  const name = (el) => `${el.className?.toString().split(' ').slice(0, 2).join('.') || el.localName}${el.getAttribute('aria-label') ? ` "${el.getAttribute('aria-label').slice(0, 40)}"` : ''}`;
  const scrolls = (el) => { for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowX + getComputedStyle(up).overflowY) && (up.scrollWidth > up.clientWidth || up.scrollHeight > up.clientHeight)) return true; return false; };
  const play = document.querySelector('.play');
  const sheet = document.querySelector('.sheet');
  // The platform draws its App button and its thread over the page.
  for (const el of (sheet ?? document.querySelector('.table'))?.querySelectorAll('[data-can], button:not(:disabled)') ?? []) {
    const r = el.getBoundingClientRect();
    if (!r.width || scrolls(el)) continue;
    if (r.left < 54 && r.top < 54) found.push(`${name(el)} is under the App button, top left`);
    if (r.right > wide - 164 && r.bottom > high - (wide <= 700 ? 66 : 58)) found.push(`${name(el)} is under the thread button, bottom right`);
  }
  if (!play || sheet) return found;
  // The skin's text on its table, or on the darkest and the lightest part of the picture there.
  const canvas = Object.assign(document.createElement('canvas'), { width: 6, height: 6 }).getContext('2d', { willReadFrequently: true });
  const painted = (fill) => {
    canvas.fillStyle = fill;
    canvas.fillRect(0, 0, 6, 6);
  };
  const light = () => {
    const data = canvas.getImageData(0, 0, 6, 6).data;
    const one = (n) => (data[n] / 255 <= 0.04045 ? data[n] / 255 / 12.92 : ((data[n] / 255 + 0.055) / 1.055) ** 2.4);
    return Array.from({ length: 36 }, (_, n) => 0.2126 * one(n * 4) + 0.7152 * one(n * 4 + 1) + 0.0722 * one(n * 4 + 2));
  };
  const colours = getComputedStyle(document.querySelector('.table'));
  painted(colours.color);
  const [ink] = light();
  painted(colours.backgroundColor);
  const under = document.querySelector('.table-top');
  if (under?.naturalWidth) canvas.drawImage(under, 0, 0, 6, 6);
  const contrast = Math.min(...light().map((one) => (Math.max(one, ink) + 0.05) / (Math.min(one, ink) + 0.05)));
  if (contrast < 4.5) found.push(`skin "${window.classics.skin.name}": its ink on its table is ${contrast.toFixed(1)}:1, and has to be 4.5:1`);
  const box = play.getBoundingClientRect();
  if (document.querySelector('.table').scrollHeight > high + 1) found.push('the table is higher than the screen');
  for (const el of play.querySelectorAll('.view *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden' || el.closest('svg') || scrolls(el)) continue;
    if (el.getAnimations({ subtree: false }).length || el.closest('.card,.piece,.die')?.getAnimations().length) continue;
    if (r.left < -2 || r.right > wide + 2) found.push(`${name(el)} is off the side of the screen`);
    else if (r.bottom > box.bottom + 3 || r.top < box.top - 12) found.push(`${name(el)} does not fit the height: ${Math.round(Math.max(r.bottom - box.bottom, box.top - r.top))} px over`);
  }
  for (const el of document.querySelectorAll('[data-can]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || el.closest('.others,.home')) continue;
    const least = document.querySelectorAll('.spot').length > 120 ? 17 : 24;
    if (Math.min(r.width, r.height) < least) found.push(`${name(el).replace(/ ".*/, '')} is only ${Math.round(r.width)} × ${Math.round(r.height)} px to tap`);
  }
  const words = document.querySelector('.view');
  for (const el of words?.querySelectorAll('*') ?? []) {
    if (el.children.length || !el.textContent.trim() || el.closest('svg')) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 9.5) found.push(`text of ${size.toFixed(1)} px: "${el.textContent.trim().slice(0, 20)}"`);
  }
  return found;
};

/** Every piece, card and die on the table and where it lies, once nothing moves any more; and what still does. */
const lying = async () => {
  const play = document.querySelector('.play');
  const moving = () => play.getAnimations({ subtree: true }).filter((one) => one.playState === 'running' && one.effect.getComputedTiming().endTime !== Infinity);
  const until = Date.now() + 3000;
  // A game may set something down a moment after the move.
  do await new Promise((done) => setTimeout(done, 350)); while (moving().length && Date.now() < until);
  const left = [...moving().map((one) => one.effect.target), ...play.querySelectorAll('[data-held], .fly > [aria-hidden][style*="fixed"]')];
  const pieces = [...play.querySelectorAll('.view .part, .view .piece-text, .view [data-fly]')].map((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { name: el.dataset.part ?? el.dataset.fly ?? el.textContent.trim(), at: [left, top, width, height] };
  });
  return { pieces: pieces.filter((one) => one.at[2]), left: left.map((el) => el.dataset.part ?? el.dataset.fly ?? el.className) };
};
/** Pieces of one list that have none like them in the other, in the same place. */
const astray = (some, others) => {
  const rest = [...others];
  return some.filter(({ name, at }) => {
    const n = rest.findIndex((one) => one.name === name && one.at.every((x, k) => Math.abs(x - at[k]) <= 2));
    if (n >= 0) rest.splice(n, 1);
    return n < 0;
  });
};

async function visit(size, preset, { way, first, skin = flags.skin ?? null }) {
  const here = visits.find((one) => one[0] === size && one[1] === preset && (one[2].skin ?? null) === (skin === flags.skin ? null : skin)) ?? visits[0];
  const { mobile, ...viewport } = SIZES[size];
  const called = skin && skin !== flags.skin ? `${preset.id}-${skin}` : preset.id;
  const where = `${size}/${called}`;
  const context = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, colorScheme: 'dark' });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => note(where, `error: ${error.message.slice(0, 200)}`));
  page.on('console', (message) => message.type() === 'error' && !/404/.test(message.text()) && note(where, `console: ${message.text().slice(0, 200)}`));
  page.on('response', (answer) => answer.status() >= 400 && note(where, `${answer.status()}: ${new URL(answer.url()).pathname.split('/').slice(2).join('/')}`));
  const shoot = async (name) => {
    const file = join(out, `${size}-${called}-${name}.png`);
    await page.screenshot({ path: file });
    shots.push({ file, size, order: visits.indexOf(here) });
  };
  const check = async () => {
    for (const what of await page.evaluate(inspect)) note(where, what);
  };
  const table = () => page.evaluate(() => {
    const view = window.classics?.source?.view;
    return view ? { undo: view.may.undo, open: !document.querySelector('.curtain') && !!document.querySelector('[aria-label="Take back"]'), phase: view.phase, yours: view.yourTurn, n: view.n, alone: view.seats.length === 1, reason: view.result?.reason, paused: !!view.paused } : null;
  });
  try {
    const setup = { preset: preset.id, way, level: Number(flags.level ?? 1), seats: Number(flags.seats ?? 0), seat: '0', options: {} };
    await page.addInitScript(([prefix, setup, skin]) => {
      if (localStorage.getItem(`${prefix}setup`)) return;
      localStorage.setItem(`${prefix}setup`, JSON.stringify(setup));
      if (skin) localStorage.setItem(`${prefix}settings`, JSON.stringify({ skin }));
    }, [`classics-${id}:`, setup, skin]);
    await page.goto(`${url}/${id}/`);
    await page.locator('.play-now').waitFor();
    await page.waitForTimeout(250);
    if (first) {
      await shoot('0-start');
      await check();
    }
    await page.locator('.play-now').click();
    await page.locator('.table').waitFor();
    await page.waitForTimeout(900);
    await shoot('1-begin');
    await check();
    /** The move that the computer would play in your place. */
    const answer = () => page.evaluate(async () => {
      const { rules, source } = window.classics;
      const view = source.view;
      if (!view?.yourTurn) return;
      let move = await rules.ask({ ask: 'hint', view: view.game, seat: view.seat, options: view.options, moves: view.moves }).catch(() => null);
      if (move === null && view.moves?.length) move = view.moves[Math.floor(Math.random() * view.moves.length)];
      if (move !== null) {
        const said = await source.send('move', { move, n: view.n });
        if (!said.ok && said.refusal !== 'stale' && said.refusal !== 'turn') console.error(`the hint ${JSON.stringify(move)} was refused: ${said.message}`);
      }
    });
    const yours = async () => {
      for (let k = 0; k < 40; k++) {
        const now = await table();
        if (!now || now.phase === 'over') return null;
        if (now.yours) return now;
        await page.waitForTimeout(100);
      }
      return null;
    };
    /** Plays a move, presses "Take back" and looks whether all is as it was. False when a throw of dice or the end of the game stands in the way. */
    const takeBack = async () => {
      if (!(await yours())?.open) return false;
      const before = await page.evaluate(lying);
      await answer();
      if (!(await yours())?.undo) return false;
      await page.getByRole('button', { name: 'Take back' }).click();
      await page.waitForFunction(() => window.classics.source.view.last.notes[0]?.kind === 'undo');
      const after = await page.evaluate(lying);
      const gone = astray(before.pieces, after.pieces), more = astray(after.pieces, before.pieces);
      const names = (list) => [...new Set(list.map((one) => one.name))].slice(0, 4).join(', ');
      if (gone.length) note(where, `a move was taken back, and ${gone.length} pieces are not where they were: ${names(gone)}`);
      else if (more.length) note(where, `a move was taken back, and ${more.length} pieces are left over: ${names(more)}`);
      if (after.left.length) note(where, `a move was taken back, and something still hangs in the air: ${after.left.slice(0, 3).join(', ')}`);
      if (gone.length + more.length + after.left.length) await shoot('t-taken-back');
      return true;
    };
    let back = !skin && (await takeBack());
    // Taps: anything that says it can be tapped, at random, as a child would.
    let taps = 0;
    let stuck = 0;
    let bare = 0;
    const most = Number(flags.taps ?? (first ? 40 : 14));
    for (let k = 0; k < most * 3 && taps < most; k++) {
      const now = await table();
      if (!now || now.phase === 'over') break;
      if (!now.yours && !now.paused) {
        await page.waitForTimeout(150);
        if (++stuck > 80) break;
        continue;
      }
      stuck = 0;
      const able = page.locator('.play [data-can]:visible');
      const count = await able.count();
      if (!count) {
        await page.waitForTimeout(120);
        if (++bare === 20) note(where, 'it is your turn, and nothing can be tapped');
        continue;
      }
      bare = 0;
      await able.nth(Math.floor(Math.random() * count)).click({ timeout: 1500, force: true }).catch(() => {});
      taps++;
      if (taps === 9) {
        await page.waitForTimeout(450);
        await shoot('2-tapped');
        await check();
      }
    }
    // Then the computer plays for you, to the end.
    const from = Date.now();
    let mid = false;
    let tries = 0;
    const longest = flags.fast ? 6_000 : first ? 30_000 : 8_000;
    const begun = (await table())?.n ?? 0;
    for (;;) {
      const now = await table();
      if (!now || now.phase === 'over' || Date.now() - from > longest) break;
      if (now.yours) {
        if (!skin && !back && tries < 5 && now.n - begun > tries * 4) {
          tries++;
          back = await takeBack();
        } else await answer();
        await page.waitForTimeout(now.alone ? 30 : 60);
      } else await page.waitForTimeout(100);
      if (!mid && ((await table())?.n ?? 0) - begun > (now.alone ? 12 : 14)) {
        mid = true;
        await page.waitForTimeout(700);
        await shoot('3-middle');
        await check();
      }
    }
    const last = await table();
    await page.waitForTimeout(500);
    await shoot('4-end');
    if (last?.phase === 'over') {
      await page.locator('.sheet').waitFor({ timeout: 4000 }).catch(() => note(where, 'the game is over and no result shows'));
      await page.waitForTimeout(350);
      if (first) await shoot('5-result');
      await check();
    }
    console.log(`${where}: ${taps} taps, ${last?.n ?? 0} moves, ${last?.phase === 'over' ? `over: ${last.reason}` : 'not over yet'}${back ? ', and one taken back' : ''}`);
  } catch (error) {
    note(where, `stopped: ${error.message.split('\n')[0]}`);
    await shoot('x-stopped').catch(() => {});
  } finally {
    await context.close();
  }
}

try {
  const way = flags.way ?? 'computer';
  for (const size of sizes) {
    const presets = flags.preset ? info.presets.filter((one) => one.id === flags.preset) : size === 'phone' ? info.presets : info.presets.slice(0, 1);
    for (const [n, preset] of presets.entries()) visits.push([size, preset, { way, first: n === 0 }]);
  }
  if (!flags.skin && !flags.preset) for (const skin of info.skins.slice(1)) visits.push([sizes[0], info.presets[0], { way, first: false, skin }]);
  // Three pages at a time. The longest come first.
  const queue = [...visits].sort((a, b) => Number(b[2].first) - Number(a[2].first));
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) await visit(...queue.shift());
  }));
} finally {
  await browser.close();
  server.close();
  free();
}
if (shots.length) {
  shots.sort((a, b) => a.order - b.order || (a.file < b.file ? -1 : 1));
  const phones = shots.filter((one) => SIZES[one.size].width < 700).map((one) => one.file);
  const wides = shots.filter((one) => SIZES[one.size].width > 700).map((one) => one.file);
  if (phones.length) execFileSync('montage', [...phones, '-label', '%t', '-resize', '390x', '-tile', '6x', '-geometry', '+8+8', '-background', '#888', join(out, 'sheet-phone.png')], { stdio: 'ignore' });
  if (wides.length) execFileSync('montage', [...wides, '-label', '%t', '-resize', '900x', '-tile', '2x', '-geometry', '+8+8', '-background', '#888', join(out, 'sheet-wide.png')], { stdio: 'ignore' });
}
console.log(`\nPictures: ${out}`);
if (wrong.size) {
  console.log(`\nWrong (${wrong.size}):`);
  for (const [what, where] of wrong) console.log(`- ${what}  [${[...new Set(where)].join(', ')}]`);
  process.exitCode = 1;
} else console.log('\nNothing wrong was found. Now look at the pictures.');
