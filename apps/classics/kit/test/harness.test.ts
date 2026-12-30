// The checks that every game gets have to find what they look for: here is a
// small card game that does everything right, and again with one fault at a time.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineGame, range, refuse, type Game } from '../rules/index.ts';
import type { GameInfo } from '../web/info.ts';
import { staysHidden } from './hidden.ts';
import { compare, readRecord, record } from './record.ts';

interface State {
  hands: number[][];
  stock: number[];
  open: number[];
  /** Laid face down. */
  down: number[];
  turn: number;
}
type Move = { draw: true } | { open: number } | { down: number };
type View = Omit<State, 'hands' | 'stock' | 'down'> & { hand: number[]; counts: number[]; stock: number; down: number };
const options = { cards: range('Cards each', 2, 4, 3) };

/** Draw a card, or lay one down, open or not, until the stock and every hand are empty. */
const right = defineGame<typeof options, State, Move, View>({
  options,
  seats: [2, 3],
  setup(o, seats, ctx) {
    const stock = ctx.rng.shuffle(Array.from({ length: 20 }, (_, n) => n));
    return { hands: Array.from({ length: seats }, () => stock.splice(0, o.cards)), stock, open: [], down: [], turn: 0 };
  },
  turn: (state) => [state.turn],
  moves: ({ hands, stock }, seat) => [...(stock.length ? [{ draw: true as const }] : []), ...hands[seat]!.flatMap((card) => [{ open: card }, { down: card }])],
  play(state, seat, move, ctx) {
    const hand = state.hands[seat]!;
    if ('draw' in move) {
      if (!state.stock.length) return refuse('empty', 'There is nothing left to draw.');
      const card = state.stock.pop()!;
      hand.push(card);
      ctx.note('draw');
      ctx.note('mine', { card }, [seat]);
    } else {
      const card = 'open' in move ? move.open : move.down;
      if (!hand.includes(card)) return refuse('hand', 'You do not have that card.');
      hand.splice(hand.indexOf(card), 1);
      ('open' in move ? state.open : state.down).push(card);
      ctx.note('lay', 'open' in move ? { card } : {});
    }
    for (let n = 0; n < state.hands.length; n++) {
      state.turn = (state.turn + 1) % state.hands.length;
      if (state.stock.length || state.hands[state.turn]!.length) break;
    }
  },
  over: (state) => (state.stock.length || state.hands.some((hand) => hand.length) ? null : { winners: [], reason: 'All cards are down' }),
  view: ({ hands, stock, down, ...rest }, seat) => ({ ...rest, hand: seat === null ? [] : hands[seat]!, counts: hands.map((hand) => hand.length), stock: stock.length, down: down.length }),
  bot: (_view, { moves }) => moves![0]!,
  say: (_state, _seat, move) => ('draw' in move ? 'draws' : 'open' in move ? `${move.open}` : 'lays one down'),
  undo: 'solo',
  hidden: true,
  redeal(state, seat, rng) {
    const others = state.hands.filter((_, n) => n !== seat);
    const cards = rng.shuffle([...others.flat(), ...state.stock, ...state.down]);
    for (const list of [...others, state.stock, state.down]) list.splice(0, list.length, ...cards.splice(0, list.length));
    return state;
  },
});
const look = (game: Game<any, State, Move, View>) => () => assert.ok(staysHidden(game, { cards: 3 }, { seats: 3 }), 'never dealt anything again');

test('a game that tells nothing of what is hidden passes', look(right));

test('each way to tell what is hidden is found', () => {
  const noted = (tell: (state: State, move: Move) => unknown): Game<any, State, Move, View> => ({ ...right, play: (state, seat, move, ctx) => (ctx.note('told', tell(state, move)), right.play(state, seat, move, ctx)) });
  const faults: [RegExp, Game<any, State, Move, View>][] = [
    [/sees another table/, { ...right, view: (state, seat) => ({ ...right.view!(state, seat), next: state.stock.at(-1) }) as View }],
    [/whoever watches/, { ...right, view: (state, seat) => right.view!(state, seat ?? 0) }],
    [/list of moves/, { ...right, moves: (state, seat) => right.moves(state, seat)!.filter((move) => !('draw' in move) || state.stock.at(-1)! % 2 === 0 || !state.hands[seat]!.length) }],
    [/is refused, and why/, { ...right, play: (state, seat, move, ctx) => ('open' in move && state.stock.includes(move.open) ? refuse('stock', 'That one is still in the stock.') : right.play(state, seat, move, ctx)) }],
    [/a note of/, noted((state, move) => ('draw' in move ? state.stock.at(-1) : 0))],
    [/which look the same/, noted((_state, move) => ('down' in move ? move.down : 0))],
    [/a note of/, { ...right, say: (state, seat, move) => ('draw' in move ? `draws ${state.stock.at(-1)}` : right.say(state, seat, move)) }],
    [/never dealt anything/, { ...right, redeal: (state) => state }],
  ];
  for (const [why, game] of faults) assert.throws(look(game), why, String(why));
});

test('a recorded game tells when the rules, a variant or the puzzle of the day change', () => {
  const folder = mkdtempSync(join(tmpdir(), 'classics-record-'));
  try {
    const game = { ...right, seats: [1, 3] as const, daily: { best: 'fastest' as const } };
    const info = { presets: [{ id: 'three', name: 'Three' }, { id: 'four', name: 'Four', options: { cards: 4 } }] } as unknown as GameInfo;
    assert.equal(readRecord(folder), null);
    record(game, info, folder, {}, undefined);
    const old = readRecord(folder)!;
    assert.deepEqual(compare(game, info, old, undefined), []);
    assert.equal(old.presets.three!.end!.reason, 'All cards are down');
    // Other words, and another order of moves, are the same game.
    compare({ ...game, say: () => 'plays', moves: (state, seat) => game.moves(state, seat)!.reverse() }, info, old, undefined);
    const added = { ...info, presets: [...info.presets, { id: 'two', name: 'Two', about: '', options: { cards: 2 } }] };
    assert.deepEqual(compare(game, added, old, undefined), ['two']);

    const fails = (why: RegExp, now: Partial<typeof game>, about = info) => assert.throws(() => compare({ ...game, ...now }, about, old, undefined), why, String(why));
    fails(/from move 1 on/, { setup: (o, seats, ctx) => ({ ...game.setup(o, seats, ctx), turn: 1 }) });
    fails(/it ended with/, { over: (state) => (game.over(state) ? { winners: [0], reason: 'All cards are down' } : null) });
    fails(/"four" is gone/, {}, { ...info, presets: info.presets.slice(0, 1) });
    fails(/give it an id of its own/, {}, { ...info, presets: [info.presets[0]!, { ...info.presets[1]!, options: { cards: 2 } }] });
    fails(/no option "cards"/, { options: {} as typeof options });
    const shuffled = (o: any, seats: number, ctx: any) => (seats === 1 && ctx.rng.next(), game.setup(o, seats, ctx));
    fails(/another puzzle/, { setup: shuffled });
    compare({ ...game, setup: shuffled, daily: { best: 'fastest', edition: 2 } }, info, old, undefined);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('the game that is recorded is a long one, where the rarer rules come into play', () => {
  const folder = mkdtempSync(join(tmpdir(), 'classics-record-'));
  // One move in three ends it: most games are over before the fifth.
  const walk = (far: number): Game<any, { steps: number; end: boolean }, string, unknown> => ({
    options: {},
    seats: [1, 1],
    undo: 'solo',
    setup: () => ({ steps: 0, end: false }),
    turn: () => [0],
    moves: () => ['left', 'right', 'stop'],
    play: (state, _seat, move) => (move === 'stop' ? void (state.end = true) : void (state.steps += state.steps > 4 ? far : 1)),
    over: (state) => (state.end ? { winners: [0], reason: 'Home' } : null),
    bot: () => 'stop',
    say: (_state, _seat, move) => move,
  });
  const info = { presets: [{ id: 'walk', name: 'Walk', seats: 1 }] } as unknown as GameInfo;
  try {
    record(walk(1), info, folder, {}, undefined);
    assert.throws(() => compare(walk(2), info, readRecord(folder)!, undefined), /from move \d+ on/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
