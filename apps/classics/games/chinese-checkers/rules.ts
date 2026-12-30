// Chinese checkers: star halma, and the square game it came from. Everybody
// takes their marbles to the corner opposite, by single steps or by hopping
// over any marble, whoever's it is, as often in one turn as there is one to hop.
import { alike, defineGame, refuse } from '../../kit/rules/index.ts';
import { gridOf, goalOf, homeCount, isHome, legal, nowOf, onward, options, sidesOf, homeOf, withSeats, type Move, type State } from './position.ts';
import { think } from './bot.ts';

export type { Move, State } from './position.ts';

/** Turns each before it is called off. A game between people takes 30 to 60. */
const ROUNDS = 120;

/** The end of a turn: whose it is next, and whether that was the last. */
function finish(state: State): void {
  state.hopping = false;
  state.turns++;
  const { cells } = state;
  const o = nowOf(state);
  const sides = sidesOf(o);
  const mine = state.turn;
  state.turn = (mine + 1) % o.seats;
  // Whoever moved comes first, should the same marble fill the point for two.
  for (const seat of sides.map((_, n) => (mine + n) % o.seats)) {
    const winners = sides.flatMap((side, n) => (side === sides[seat] ? [n] : []));
    if (!winners.every((n) => isHome(o, cells, n))) continue;
    const all = winners.every((n) => homeCount(o, cells, n) === o.marbles);
    const place = o.board === 'star' ? 'point' : 'corner';
    state.end = { winners, reason: all ? 'All marbles home' : `The ${place} opposite is full` };
    return;
  }
  if (state.turns < ROUNDS * o.seats) return;
  const { depth } = gridOf(o);
  // Rows still to go count, not marbles home: whoever only sat still and blocked is the furthest behind.
  const left = sides.map((side) => cells.reduce((sum, who, at) => (who && sides[who - 1] === side ? sum + depth[goalOf(o, who - 1)]![at]! : sum), 0));
  const best = Math.min(...left);
  const winners = left.flatMap((one, seat) => (one === best ? [seat] : []));
  const even = winners.length === o.seats;
  state.end = { winners: even ? [] : winners, reason: `Nobody finished in ${ROUNDS} turns each${even ? ', and all are as far along' : ': the furthest along wins'}` };
}

const isMove = (move: Move): move is { from: number; to: number } => 'from' in move;

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.marbles === 15 && (o.six || o.partners) ? '15 marbles each is for two players.'
    : o.board === 'square' && (o.six || o.partners) ? 'The square board is for two players.'
    : null,
  seats: (o) => (o.six ? [6, 6] : o.partners ? [4, 4] : o.board === 'square' || o.marbles === 15 ? [2, 2] : [2, 4]),
  sides: (o, seats) => sidesOf(withSeats(o, seats)),
  setup(chosen, seats) {
    const o = withSeats(chosen, seats);
    const { spots, camps } = gridOf(o);
    const cells = spots.map(() => 0);
    for (let seat = 0; seat < o.seats; seat++) for (const at of camps[homeOf(o, seat)]!) cells[at] = seat + 1;
    return { o, cells, turn: 0, hopping: false, paths: Array.from({ length: o.seats }, () => []), turns: 0, end: null };
  },
  turn: (state) => [state.turn],
  moves: legal,
  play(state, seat, move, ctx) {
    if (!legal(state).some((one) => alike(one, move))) return refuse('move', state.hopping ? 'Hop on with the same marble, or stop.' : 'That marble cannot go there.');
    if (!isMove(move)) {
      if (!state.hopping) state.paths[seat] = [];
      return finish(state);
    }
    const { from, to } = move;
    const { cells, o } = state;
    const owner = cells[from]! - 1;
    if (!state.hopping) state.paths[seat] = [from];
    cells[to] = cells[from]!;
    cells[from] = 0;
    state.paths[seat]!.push(to);
    const hop = !gridOf(o).next[from]!.includes(to);
    ctx.note(hop ? 'stone' : 'slide', { from, to });
    const { depth, rows } = gridOf(o);
    const far = depth[goalOf(o, owner)]!;
    if (far[to]! < rows && far[from]! >= rows) ctx.note('score', { seat: owner });
    state.hopping = hop;
    if (!hop || !onward(state).length) finish(state);
  },
  over: ({ o, cells, end }) => end && { ...end, scores: Array.from({ length: o.seats }, (_, seat) => homeCount(o, cells, seat)) },
  bot: think,
  pace: (state) => (state.hopping ? 360 : state.o.seats > 3 ? 480 : 620),
  say(state, _seat, move) {
    if ('pass' in move) return 'passes';
    if (!isMove(move)) return '';
    const { names, next } = gridOf(state.o);
    return `${names[move.from]}${next[move.from]!.includes(move.to) ? '–' : '→'}${names[move.to]}`;
  },
  undo: 'ask',
  clock: true,
});
