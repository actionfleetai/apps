// The computer player. It lists every position that its roll can lead to and
// takes the one it expects most of. What it knows of a position is a list of
// plain counts, `traits`: the race, points made, checkers alone and how many
// rolls hit them, walls, anchors. What each is worth was found by letting it
// play itself a hundred thousand games: see weights.ts. At Hard it also looks at all 21
// rolls of the answer.
import { div, type Rng } from '../../kit/rules/index.ts';
import { BAR, HOME, mayDouble, OFF, type Move, type State } from './board.ts';
import { playsOf, rearOf, sideOf, type Play, type Side } from './position.ts';
import { EVEN, RACE, MOVES_NEXT, WAITS } from './weights.ts';

type Level = 1 | 2 | 3;
/** Every roll, and how many of the 36 it is. */
const ROLLS = Array.from({ length: 6 }, (_, a) => Array.from({ length: a + 1 }, (_, b) => ({ a: a + 1, b: b + 1, ways: a === b ? 1 : 2 }))).flat();

/** Of 36 rolls, how many let the other side hit a checker that stands alone on `step`. */
export function shots(mine: Side, theirs: Side, step: number): number {
  // Their checker n steps away, and whether it may touch down in between.
  const near = (n: number) => step + n <= OFF && theirs[OFF - step - n]! > 0;
  const open = (n: number) => step + n < OFF && mine[step + n]! < 2;
  let sum = 0;
  for (const { a, b, ways } of ROLLS) {
    const hits = a !== b ? near(a) || near(b) || (near(a + b) && (open(a) || open(b)))
      : near(a) || (open(a) && (near(2 * a) || (open(2 * a) && (near(3 * a) || (open(3 * a) && near(4 * a))))));
    if (hits) sum += ways;
  }
  return sum;
}

/** What there is to say of a side while the two can still meet, as whole numbers. */
export function traits(mine: Side, theirs: Side): number[] {
  const rear = rearOf(mine);
  const held = (step: number): number => (mine[step]! > 1 ? 1 : 0);
  let gone = 0, risk = 0, open = 0, tall = 0, behind = 0, spare = 0;
  let wall = 0, run = 0, theirHome = 0;
  for (let step = HOME; step < OFF; step++) if (theirs[step]! > 1) theirHome++;
  const theirRear = OFF - rearOf(theirs);
  for (let step = 0; step < OFF; step++) {
    const count = mine[step]!;
    gone += step * count;
    if (count === 1 && step) {
      const hits = shots(mine, theirs, step);
      risk += hits * step;
      open += hits * theirHome;
    }
    if (count > 3 && step) tall += count - 3;
    if (step <= 6) behind += count;
    if (step > 12 && step < HOME && count !== 2) spare += count === 1 ? 1 : count - 2;
    // The longest wall in front of their last checker.
    run = step && count > 1 && step < theirRear ? run + 1 : 0;
    if (run > wall) wall = run;
  }
  const home: number[] = [19, 20, 21, 22, 23, 24].map(held);
  const made = home.reduce((sum, one) => sum + one, 0);
  let caught = 0;
  if (wall > 2) for (let step = 0; step <= 6; step++) caught += theirs[step]!;
  return [
    gone + mine[OFF]! * OFF, mine[OFF]!, mine[BAR]!, mine[BAR]! * theirHome, risk, open,
    ...home, held(18), held(17), held(16), held(15), held(14), held(13), held(12),
    held(1), held(2), held(3), held(4), held(5), held(6), held(7) + held(8) + held(9) + held(10) + held(11),
    behind, rear <= 6 ? 1 : 0, tall, mine[23]! + mine[24]!, spare,
    wall === 3 ? 1 : 0, wall === 4 ? 1 : 0, wall === 5 ? 1 : 0, wall >= 6 ? 1 : 0, caught * wall, made * made, made * theirs[BAR]!,
  ];
}
/** The same once they are past each other, and only the race is left. */
export function racing(mine: Side): number[] {
  let left = 0, bare = 0;
  for (let step = 0; step < OFF; step++) left += (OFF - step) * mine[step]!;
  for (let step = HOME; step < OFF; step++) if (!mine[step]) bare++;
  let away = 0;
  for (let step = 0; step < HOME; step++) away += mine[step]!;
  return [left, mine[OFF]!, bare, away, mine[24]!, mine[23]!, mine[22]!];
}
export const parted = (mine: Side, theirs: Side): boolean => rearOf(mine) + rearOf(theirs) > OFF;
/** How far one is ahead in the race, for its length: the same lead means more the shorter it is. */
export const lead = (mine: number, theirs: number): number => div((theirs - mine) * 100, 12 + div(mine + theirs, 6));

/** 1000 / (1 + e^-x) for x from 0 by quarters. */
const CURVE = [500, 562, 622, 679, 731, 777, 818, 852, 881, 905, 924, 940, 953, 963, 971, 977, 982, 986, 989, 991, 993, 995, 996, 997, 998];
export function curve(x: number): number {
  if (x < 0) return 1000 - curve(-x);
  const at = div(x, 250);
  return at >= CURVE.length - 1 ? 999 : CURVE[at]! + div((CURVE[at + 1]! - CURVE[at]!) * (x - at * 250), 250);
}
const sum = (traits: number[], worth: readonly number[]): number => traits.reduce((all, one, n) => all + one * worth[n]!, 0);

/**
 * What a side may expect when the other is to roll, in thousandths: 0 is a
 * gammon lost, 250 a game lost, 750 a game won, 1000 a gammon won.
 */
export function worth(mine: Side, theirs: Side): number {
  if (rearOf(mine) === OFF) return theirs[OFF] ? 750 : 1000;
  if (parted(mine, theirs)) {
    const my = racing(mine), their = racing(theirs);
    return 250 + div(curve(div(sum(my, RACE.waits) - sum(their, RACE.rolls) + lead(my[0]!, their[0]!) * RACE.lead + RACE.even, 100)), 2);
  }
  return curve(div(sum(traits(mine, theirs), WAITS) - sum(traits(theirs, mine), MOVES_NEXT) + EVEN, 100));
}

const diceOf = (a: number, b: number): number[] => (a === b ? [a, a, a, a] : [a, b]);

/** What the side to roll may expect, over every roll it can have, each played as well as can be seen at once. */
function awaits(mine: Side, theirs: Side): number {
  let all = 0;
  for (const { a, b, ways } of ROLLS) {
    let best = 0;
    for (const play of playsOf(mine, theirs, diceOf(a, b))) best = Math.max(best, worth(play.mine, play.theirs));
    all += best * ways;
  }
  return div(all, 36);
}

/** How many of the best positions Hard looks into. */
const DEEP = 6;

export function think(at: State, moves: Move[], level: Level, rng: Rng): Move {
  if (moves.length < 2 || (level === 1 && rng.chance(1, 3))) return rng.pick(moves);
  const steps = at.steps[at.turn]!;
  const noise = [120, 25, 0][level - 1]!;
  let plays: (Play & { value: number })[] = playsOf(sideOf(steps), sideOf(at.steps[1 - at.turn]!), at.left).map((play) => ({ ...play, value: worth(play.mine, play.theirs) + rng.below(noise + 1) }));
  plays.sort((one, other) => other.value - one.value);
  if (level === 3 && !parted(plays[0]!.mine, plays[0]!.theirs)) {
    // What is far behind at first sight does not catch up.
    plays = plays.slice(0, DEEP).filter(({ value }) => value > plays[0]!.value - 60);
    if (plays.length > 1) plays = plays.map((play) => ({ ...play, value: 1000 - awaits(play.theirs, play.mine) })).sort((one, other) => other.value - one.value);
  }
  const { from, by } = plays[0]!.hops[0]!;
  return moves.find((move) => steps[move.piece!] === from && move.by === by) ?? moves[0]!;
}

/** What the side that is about to roll may expect. */
function ahead(at: State, seat: number): number {
  const mine = sideOf(at.steps[seat]!), theirs = sideOf(at.steps[1 - seat]!);
  const seen = awaits(mine, theirs);
  // While they can still meet, games played out are won half as clearly again as `worth` dares to say.
  return parted(mine, theirs) ? seen : Math.max(0, Math.min(1000, 500 + div((seen - 500) * 3, 2)));
}

/** Whether to double: from about two wins in three. Easy waits too long, and doubles when it is as good as won. */
export function offers(at: State, level: Level): boolean {
  const { x, o, turn } = at;
  // With the other side one point short, a game lost is the match lost: nothing more is at stake.
  if (o.points > 1 && x.score[1 - turn]! + x.cube >= o.points) return true;
  const chance = ahead(at, turn);
  // Ahead so far that a gammon is likely, it plays on for that, if a gammon counts.
  if (chance > 840 && !(o.jacoby && x.cube === 1)) return false;
  return chance >= [720, 640, 610][level - 1]!;
}
/** Whether to take a double: one win in four is enough, since giving up is a loss for certain. */
export function answer(at: State, seat: number, level: Level): boolean {
  const { x, o } = at;
  if (o.points > 1 && x.score[1 - seat]! + x.cube >= o.points) return true;
  return 1000 - ahead(at, at.turn) >= [270, 340, 350][level - 1]!;
}
