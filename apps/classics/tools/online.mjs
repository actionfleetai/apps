// Two Members play games online, on a real host on this machine: one opens a
// table, the other joins by its link; both see the same game, and it is played
// to its end by the rules' own hints, on two phones. Then the puzzle of the day,
// if there is one, by one of them.
//   node tools/online.mjs [chess …]      every game, if none is named
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { games, home } from './build.mjs';
import { host } from './host.mjs';

const asked = process.argv.slice(2).filter((one) => !one.startsWith('--'));
const list = asked.length ? asked : await games();
const out = join(home, 'dist/online');
await mkdir(out, { recursive: true });
const at = await host();
let failed = 0;
const signIn = async (page, address) => {
  await page.goto(`${address}_af/signin?return=/`);
  await page.waitForFunction(() => window.classics && window.actionfleet, null, { timeout: 20_000 });
  await page.waitForFunction(async () => !!(await window.actionfleet.ready).member, null, { timeout: 20_000 });
};
/** Plays for whoever this page is, while it is their turn. */
const step = (page) => page.evaluate(async () => {
  const { rules, source } = window.classics;
  const view = source?.view;
  if (!view || view.phase !== 'play') return view?.phase ?? 'none';
  if (!view.yourTurn) return 'waits';
  let move = await rules.ask({ ask: 'hint', view: view.game, seat: view.seat, options: view.options, moves: view.moves }).catch(() => null);
  if (move === null && view.moves?.length) move = view.moves[0];
  if (move === null) return 'nothing';
  const said = await source.send('move', { move, n: view.n });
  // The other may have played first, or ended it.
  return said.ok || ['stale', 'turn', 'phase'].includes(said.refusal) ? 'played' : `refused: ${said.message}`;
});
try {
  const bea = await at.member('Bea', await at.invite());
  for (const id of list) {
    const wrong = [];
    const watch = (page, who) => {
      const hear = (error) => wrong.push(`${who}: ${String(error.message ?? error).slice(0, 160)}`);
      page.on('pageerror', hear);
      return () => page.off('pageerror', hear);
    };
    const quiet = [watch(at.owner, 'Ana'), watch(bea, 'Bea')];
    const from = Date.now();
    at.owner.setDefaultTimeout(12_000);
    bea.setDefaultTimeout(12_000);
    try {
      const landed = await at.land(id);
      if (!/Launched/.test(landed)) wrong.push(`landing said: ${landed.slice(0, 200)}`);
      const address = at.address(id);
      await Promise.all([signIn(at.owner, address), signIn(bea, address)]);
      const online = at.owner.getByRole('radio', { name: 'Online', exact: true });
      if (await online.count()) {
        await online.click();
        await at.owner.locator('.play-now').click();
        await at.owner.waitForURL(/\?t=/);
        await at.owner.locator('.seating').waitFor();
        const link = at.owner.url();
        // The table is in Bea's list too, on the start screen.
        await bea.locator('.rows button', { hasText: 'Join' }).first().waitFor();
        await bea.goto(link);
        await bea.getByRole('button', { name: 'Sit down and play' }).click();
        await bea.waitForFunction(() => window.classics.source.view.seats.some((seat) => seat.you));
        // A table for more fills up with computer players.
        while (await at.owner.locator('.seating').count()) {
          const add = at.owner.getByRole('button', { name: 'Add computer' }).first();
          if (await add.count()) await add.click({ timeout: 600 }).catch(() => {});
          await at.owner.waitForTimeout(150);
        }
        await Promise.all([at.owner, bea].map((page) => page.locator('.table').waitFor()));
        let last = '';
        for (let n = 0; Date.now() - from < 45_000; n++) {
          const said = await Promise.all([step(at.owner), step(bea)]);
          last = said.join(', ');
          const bad = said.find((one) => one.startsWith('refused') || one === 'nothing');
          if (bad) wrong.push(`${bad} after ${n} rounds`);
          if (bad || said.includes('over')) break;
          if (n === 6) await Promise.all([at.owner.screenshot({ path: join(out, `${id}-ana.png`) }), bea.screenshot({ path: join(out, `${id}-bea.png`) })]);
          if (!said.includes('played')) await at.owner.waitForTimeout(80);
        }
        const views = await Promise.all([at.owner, bea].map((page) => page.evaluate(() => ({ n: window.classics.source.view.n, phase: window.classics.source.view.phase, reason: window.classics.source.view.result?.reason ?? '' }))));
        if (views[0].n < 2) wrong.push(`only ${views[0].n} moves were played (${last})`);
        if (views.every((view) => view.phase === 'over')) {
          // Each has it in their own record, kept by the host.
          for (const [page, who] of [[at.owner, 'Ana'], [bea, 'Bea']]) {
            await page.waitForTimeout(300);
            await page.goto(address);
            await page.locator('.numbers').first().waitFor({ timeout: 6_000 }).catch(() => wrong.push(`${who}'s game was not counted`));
          }
        }
        console.log(wrong.length ? 'FAIL' : 'PASS', id, `${views[0].n} moves, ${views[0].phase}${views[0].reason && `: ${views[0].reason}`}`, `${Math.round((Date.now() - from) / 1000)} s`);
      } else {
        await at.owner.locator('.play-now').click();
        await at.owner.locator('.table').waitFor();
        console.log(wrong.length ? 'FAIL' : 'PASS', id, 'for one player', `${Math.round((Date.now() - from) / 1000)} s`);
      }
      await at.owner.goto(address);
      await at.owner.locator('.play-now').waitFor();
      const today = at.owner.locator('.today button');
      if (await today.count()) {
        await today.click();
        await at.owner.locator('.table').waitFor();
        const began = Date.now();
        let said = '';
        while (Date.now() - began < 25_000 && said !== 'over') {
          said = await step(at.owner);
          if (said.startsWith('refused') || said === 'nothing') break;
        }
        const end = await at.owner.evaluate(() => window.classics.source.view.result);
        if (!end) wrong.push(`the puzzle of the day was not finished: ${said}`);
        else if (end.winners.length) {
          await at.owner.goto(address);
          await at.owner.getByRole('heading', { name: 'Today’s best' }).waitFor({ timeout: 6_000 }).catch(() => wrong.push('the day’s board does not show who solved it'));
        }
        console.log(wrong.length ? 'FAIL' : 'PASS', id, 'puzzle of the day', end?.reason ?? '', `${Math.round((Date.now() - began) / 1000)} s`);
      }
    } catch (error) {
      wrong.push(error.message.split('\n')[0]);
      console.log('FAIL', id);
      await at.owner.screenshot({ path: join(out, `${id}-stopped.png`) }).catch(() => {});
    }
    for (const stop of quiet) stop();
    for (const one of wrong) console.log(`  ${one}`);
    if (wrong.length) failed++;
  }
} finally {
  await at.stop();
}
console.log(failed ? `${failed} of ${list.length} failed` : `All ${list.length} play online. Pictures: ${out}`);
process.exitCode = failed ? 1 : 0;
