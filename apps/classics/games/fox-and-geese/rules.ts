// Fox and geese, and the siege that grew out of it. Seat 0 has the geese and goes
// first; seat 1 has the fox, or both.
import { choice, defineGame, flag, refuse } from '../../kit/rules/index.ts';
import { choose } from './bot.ts';
import { DULL, FORT, FOX, GOOSE, grid, isJump, jumps, legal, POINTS, put, type Move, type State } from './field.ts';

const options = {
  geese: choice('Geese', [[13, '13'], [15, '15'], [17, '17'], [24, '24']], 13),
  foxes: choice('Foxes', [[1, 'One'], [2, 'Two']], 1),
  slants: choice('Slanting lines', [['all', 'For all'], ['fox', 'Fox only'], ['none', 'Not used']], 'all', 'Who may go along them.'),
  steps: choice('Geese go', [['any', 'Any way'], ['side', 'Never back'], ['ahead', 'Only ahead']], 'any'),
  must: flag('Fox must jump', false, 'If it can jump it has to, and goes on for as long as it can.'),
  goal: choice('Geese win by', [['trap', 'Trapping'], ['fort', 'Taking the fort']], 'trap', 'The fort is the nine points across from the geese. Trapping the fox wins too.'),
  place: flag('Fox picks its place', false, 'Before the first move, on any free point; in the fort, if there is one.'),
};

export const game = defineGame<typeof options, State, Move>({
  options,
  check: (o) =>
    o.geese === 24 && o.foxes === 1 ? 'Twenty-four geese need two foxes.'
    : o.goal === 'fort' && o.steps === 'any' ? 'On the way to the fort nobody goes back.'
    : null,
  seats: [2, 2],
  setup(o) {
    const cells = Array<number>(49).fill(0);
    // Three rows of the cross are 13 points. More geese stand at the ends of the rows below, or fill them.
    const flock = o.geese === 24 ? POINTS.filter((cell) => !FORT.includes(cell)) : [...POINTS.slice(0, 13), 21, 27, 28, 34].slice(0, o.geese);
    for (const at of flock) cells[at] = GOOSE;
    if (!o.place) for (const at of o.foxes === 2 ? [30, 32] : o.goal === 'fort' ? [31] : [24]) cells[at] = FOX;
    return { o, cells, geese: o.geese, turn: o.place ? 1 : 0, hand: o.place ? o.foxes : 0, chain: -1, seen: [], quiet: 0, last: { path: [], took: [] }, end: null };
  },
  turn: (state) => (state.end ? [] : [state.turn]),
  moves: legal,
  play(state, seat, move, ctx) {
    const wanted = legal(state).find((one) => one.from === move.from && one.to === move.to && one.stop === move.stop);
    if (!wanted) return state.o.must && seat === 1 && jumps(state).length ? refuse('jump', 'You can jump, so you must.') : refuse('move', 'That move is not allowed.');
    const took = put(state, wanted);
    if (wanted.stop) ctx.note('pass');
    else if (took >= 0) ctx.note('capture', { from: wanted.from, to: wanted.to, at: took });
    else ctx.note('place', wanted.from === undefined ? { at: wanted.to } : { from: wanted.from, to: wanted.to });
  },
  over: ({ end }) => end && { winners: end.won < 0 ? [] : [end.won], reason: end.reason },
  bot: (state, { level, rng }) => choose(state, level, rng),
  say(state, _seat, { from, to, stop }) {
    if (stop) return '';
    if (from === undefined) return grid.name(to!);
    return `${state.chain >= 0 ? '' : grid.name(from)}${isJump(from, to!) ? '×' : '–'}${grid.name(to!)}`;
  },
  undo: 'ask',
  draws: true,
  // Halfway to a draw that comes by itself. Before that, whoever is losing would only have to ask.
  agrees: ({ quiet }) => quiet * 2 >= DULL,
  clock: true,
});
