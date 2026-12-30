// The computer player. Within a turn it counts every way the dice can fall;
// what a box will still be worth later it takes from the averages in pars.ts.
import type { Rng } from '../../kit/rules/index.ts';
import { bestKeep, share } from '../../kit/engines/dice/chance.ts';
import { everyDie } from '../../kit/engines/dice/rules.ts';
import { rulesOf, type Rules } from './boxes.ts';
import { isStar, openBoxes, upperSum, worthIn, type Move, type State } from './rules.ts';

/** Hundredths of a point. */
const POINT = 100;

/** What the rest of a sheet will bring, about: its free boxes, and the chance of the bonus. */
function toCome(rules: Rules, sheet: readonly number[]): number {
  let left = 0;
  for (const points of sheet) if (points < 0) left++;
  const all = rules.boxes.length - 1;
  let worth = 0;
  // The upper half: what it has, what it will still bring, and how far that may be out.
  let upper = upperSum(rules, sheet) * POINT;
  let most = upper;
  let spread = 0;
  rules.boxes.forEach((box, n) => {
    if (sheet[n]! >= 0) return;
    // With few turns to come a box is rarely filled as well as over a whole game.
    const [one, many] = box.par;
    const par = one + share((many - one) * (left - 1), all);
    worth += par;
    if (box.face) {
      upper += par;
      most += box.face * 6 * POINT;
      spread += box.face * box.face;
    }
  });
  if (rules.bonus) {
    const from = rules.bonus.from * POINT;
    if (upperSum(rules, sheet) * POINT >= from) worth += rules.bonus.points * POINT;
    else if (most >= from && spread) {
      const by = Math.floor(Math.sqrt(spread)) * POINT;
      // In hundredths: even when it comes out just at the bonus.
      const chance = Math.max(2, Math.min(98, 50 + share((upper - from) * SLOPE, by)));
      worth += rules.bonus.points * chance;
    }
  }
  return worth;
}
const SLOPE = 40;

/** What the dice are worth to a sheet once rolling stops, and the box for it. */
function bestBox(state: State, sheet: readonly number[], dice: readonly number[], ahead: boolean): { box: number; worth: number } {
  const rules = rulesOf(state.o);
  const star = isStar(rules, sheet, dice) ? rules.stars * POINT : 0;
  let best = { box: -1, worth: -Infinity };
  for (const box of openBoxes(state.o, sheet, dice)) {
    const points = worthIn(rules, sheet, rules.boxes[box]!, dice);
    let worth = points * POINT + star;
    if (ahead) {
      const after = [...sheet];
      after[box] = points;
      worth += toCome(rules, after);
    }
    if (worth > best.worth) best = { box, worth };
  }
  return best;
}

export function think(state: State, asked: 1 | 2 | 3, rng: Rng): Move {
  if (!state.used) return { keep: 0 };
  // Medium now and then plays like easy. Else it would be as good as hard from top to bottom, where each turn stands alone.
  const level = asked === 2 && rng.chance(1, 4) ? 1 : asked;
  const { o, dice } = state;
  const sheet = state.sheets[state.turns.seat]!;
  // Easy looks only at the points of this turn, and medium half the time. Easy also looks one roll ahead at most, and often stops too soon.
  const ahead = level === 3 || (level === 2 && rng.chance(1, 2));
  const left = level === 1 ? (rng.chance(1, 3) ? 0 : Math.min(1, o.rolls - state.used)) : o.rolls - state.used;
  const { keep } = bestKeep(dice, left, (all) => bestBox(state, sheet, all, ahead).worth);
  if (keep !== everyDie(o.dice)) return { keep };
  return { score: rulesOf(o).boxes[bestBox(state, sheet, dice, ahead).box]!.id };
}
