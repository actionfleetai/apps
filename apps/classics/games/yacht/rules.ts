// Yacht and its family: roll, keep, roll again, and fill a box of the sheet
// each turn. What is in the sheet is in boxes.ts.
import { choice, defineGame, refuse, type Values } from '../../kit/rules/index.ts';
import { endTurn, everyDie, firstTurn, standing, throwAgain, throwDice, type Mask, type Turns } from '../../kit/engines/dice/rules.ts';
import { rulesOf, type Box, type Rules } from './boxes.ts';
import { think } from './bot.ts';

const options = {
  rules: choice('Boxes', [['yacht', 'Yacht'], ['yatzy', 'Yatzy'], ['american', 'American']], 'yacht', 'Yacht has 12 boxes. Yatzy adds pairs and a bonus. American has a bonus, and stars for more fives of a kind.'),
  dice: choice('Dice', [[5, 'Five'], [6, 'Six']], 5, 'Six dice have twenty boxes, by the Yatzy rules.'),
  sheet: choice('Sheet', [['whole', 'All of it'], ['upper', 'Ones to sixes']], 'whole'),
  order: choice('Order', [['free', 'Any box'], ['down', 'Top to bottom']], 'free', 'Top to bottom: each turn fills the next box.'),
  rolls: choice('Rolls', [[3, 'Three'], [4, 'Four']], 3, 'How often you may roll in a turn.'),
};
export type O = Values<typeof options>;

/** Roll all but the kept dice, or fill a box. */
export type Move = { keep: Mask } | { score: string };
export interface State {
  o: O;
  turns: Turns;
  /** By seat: the points in each box, or -1 while it is free. */
  sheets: number[][];
  /** By seat: how many more fives of a kind there were. */
  stars: number[];
  /** As they lie. They stay until the next roll. */
  dice: number[];
  /** What was kept at the last roll. */
  keep: Mask;
  /** Rolls used in this turn. */
  used: number;
  /** Rolls in the whole game. */
  thrown: number;
  /** The box that was filled last. */
  last: { seat: number; box: number } | null;
}

export const upperSum = (rules: Rules, sheet: readonly number[]): number => rules.boxes.reduce((all, box, n) => (box.face && sheet[n]! > 0 ? all + sheet[n]! : all), 0);
const bonusOf = (rules: Rules, sheet: readonly number[]): number => (rules.bonus && upperSum(rules, sheet) >= rules.bonus.from ? rules.bonus.points : 0);

const allAlike = (dice: readonly number[]) => dice.every((die) => die === dice[0]);
/** What is in the box for all alike: -1 while it is free, and where there is none. */
const firstAll = (rules: Rules, sheet: readonly number[]): number => sheet[rules.boxes.findIndex((box) => box.id === 'all')] ?? -1;
/** A further five of a kind brings a star, if the first one was scored. */
export const isStar = (rules: Rules, sheet: readonly number[], dice: readonly number[]): boolean => rules.stars > 0 && allAlike(dice) && firstAll(rules, sheet) > 0;
/** A further five of a kind fills certain boxes, also when the first box was given up for nothing. */
const isJoker = (rules: Rules, sheet: readonly number[], dice: readonly number[]): boolean => rules.stars > 0 && allAlike(dice) && firstAll(rules, sheet) >= 0;
/** What the dice bring in a box that is open to them, without a star. */
export const worthIn = (rules: Rules, sheet: readonly number[], box: Box, dice: readonly number[]): number => (box.joker && isJoker(rules, sheet, dice) ? box.joker : box.score(dice));
/** The boxes that may be filled now. */
export function openBoxes(o: O, sheet: readonly number[], dice: readonly number[]): number[] {
  const free = sheet.flatMap((points, n) => (points < 0 ? [n] : []));
  if (o.order === 'down') return free.slice(0, 1);
  const rules = rulesOf(o);
  if (!isJoker(rules, sheet, dice)) return free;
  // First the box of its own number, then the lower half, and only then nothing in another number.
  const own = free.filter((n) => rules.boxes[n]!.face === dice[0]);
  const lower = free.filter((n) => !rules.boxes[n]!.face);
  return own.length ? own : lower.length ? lower : free;
}

function moves(state: State): Move[] {
  const { o, turns, used } = state;
  if (!used) return [{ keep: 0 }];
  const { boxes } = rulesOf(o);
  const out: Move[] = openBoxes(o, state.sheets[turns.seat]!, state.dice).map((n) => ({ score: boxes[n]!.id }));
  if (used < o.rolls) for (let keep = 0; keep < everyDie(o.dice); keep++) out.push({ keep });
  return out;
}

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) => (o.dice === 6 && o.rules !== 'yatzy' ? 'Six dice are played with the Yatzy boxes.' : null),
  seats: [1, 6],
  setup: (o, seats) => ({
    o, turns: firstTurn(seats), sheets: Array.from({ length: seats }, () => rulesOf(o).boxes.map(() => -1)), stars: Array(seats).fill(0),
    dice: Array(o.dice).fill(0), keep: 0, used: 0, thrown: 0, last: null,
  }),
  turn: (state) => [state.turns.seat],
  moves,
  play(state, seat, move, ctx) {
    const { o, turns } = state;
    if ('keep' in move) {
      if (state.used >= o.rolls) return refuse('rolls', 'No rolls are left. Fill a box.');
      if (!Number.isInteger(move.keep) || move.keep < 0 || move.keep >= everyDie(o.dice)) return refuse('keep', 'Keep some of the dice, and roll at least one.');
      if (!state.used && move.keep) return refuse('keep', 'The first roll is with all the dice.');
      state.dice = state.used ? throwAgain(ctx.rng, state.dice, move.keep) : throwDice(ctx.rng, o.dice);
      state.keep = move.keep;
      state.used++;
      state.thrown++;
      return ctx.note('roll');
    }
    if (!state.used) return refuse('roll', 'Roll the dice first.');
    const rules = rulesOf(o);
    const sheet = state.sheets[seat]!;
    const n = rules.boxes.findIndex((box) => box.id === move.score);
    if (n < 0) return refuse('box', 'There is no such box.');
    if (sheet[n]! >= 0) return refuse('box', 'That box is filled.');
    if (!openBoxes(o, sheet, state.dice).includes(n)) return refuse('box', o.order === 'down' ? 'Fill the boxes from top to bottom.' : 'Five alike once more go in the box of its own number, or else in the lower half.');
    const points = worthIn(rules, sheet, rules.boxes[n]!, state.dice);
    const star = isStar(rules, sheet, state.dice);
    const before = bonusOf(rules, sheet);
    sheet[n] = points;
    const bonus = bonusOf(rules, sheet) - before;
    if (star) state.stars[seat]!++;
    state.last = { seat, box: n };
    state.used = 0;
    state.keep = 0;
    ctx.note(points ? 'place' : 'thud', { box: rules.boxes[n]!.id, points });
    if (bonus || star || (points && rules.boxes[n]!.id === 'all')) ctx.note('chime');
    endTurn(turns, points + bonus + (star ? rules.stars : 0), { rounds: rules.boxes.length });
  },
  over: ({ turns }) => (turns.done ? standing(turns.scores, 'Every box is filled') : null),
  bot: (state, { level, rng }) => think(state, level, rng),
  // The dice tumble first, and then others want to see them.
  pace: (state) => (state.used ? 1500 : 900),
  say(state, seat, move) {
    if ('keep' in move) return '';
    const rules = rulesOf(state.o);
    const box = rules.boxes.find((one) => one.id === move.score)!;
    const sheet = state.sheets[seat]!;
    return `${box.label} ${worthIn(rules, sheet, box, state.dice)}${isStar(rules, sheet, state.dice) ? ' ★' : ''}`;
  },
  // Taken back, the same dice would come again, and be known.
  undo: 'never',
});

