// Crate Pusher: one worker, some crates, and a mark for each. He can push one
// crate and pull none. A game is one level or a run of them; logic.ts knows
// the floor, and levels.ts has the levels that are not made on the spot.
import { choice, defineGame, div, flag, puzzleGame, range, refuse, rngOver, seeded, type Puzzle, type Refusal, type Values } from '../../kit/rules/index.ts';
import { LEVELS } from './levels.ts';
import { carry, filled, hopeless, invent, reach, read, solve, walk, ways, type Push, type Room } from './logic.ts';

export const COUNT = 16;
const options = {
  set: choice('Levels', [['first', 'First steps'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['random', 'Random']], 'first', 'Sixteen in each set. Random ones are made as you play.'),
  level: range('Begin at', 1, COUNT, 1, 'Later levels are harder, random ones too.'),
  run: choice('Then', [[1, 'Stop there'], [3, 'Two more'], [COUNT, 'All sixteen']], COUNT, 'How many levels make a game.'),
  undo: flag('Take back', true, 'Off: no way back, and it is over once the crates can no longer all come home.'),
};
type O = Values<typeof options>;

export type Action =
  /** Walks to a free cell; to the crate beside the worker, pushes it one cell on. */
  | { to: number }
  /** Takes the crate in one cell to another, walking round it as needed. */
  | { crate: number; to: number }
  | { do: 'back' }
  | { do: 'again' }
  | { do: 'next' }
  | { do: 'level'; n: number };

/** The crates, the worker, where he looks, and what was counted by then. */
interface Position {
  crates: number[];
  walker: number;
  /** 0 right, 1 down, 2 left, 3 up. */
  looks: number;
  pushes: number;
  moves: number;
}
export interface Yard extends Position {
  set: O['set'];
  /** The levels of this game, by number. */
  levels: number[];
  /** The one being played. */
  n: number;
  map: string;
  /** The fewest pushes there are. */
  least: number;
  /** For each of `levels`, the fewest pushes it was solved in; 0 while it is not. */
  done: number[];
  undo: boolean;
  past: Position[];
  /** Everything done so far, to end a game that goes nowhere. */
  acts: number;
  /** What random levels are made from. */
  seed: number[];
}
export interface YardView extends Position, Pick<Yard, 'set' | 'levels' | 'n' | 'map' | 'least' | 'done' | 'undo'> {
  solved: boolean;
  back: boolean;
  /** Cells of crates that can never come home from there. */
  stuck: number[];
}

const MOST_ACTS = 20_000;
const MOST_PAST = 400;
/** Positions looked through for a hint, and to see that a game without taking back is lost. */
const HINT = 7000;
const LOST = 4000;

/** The pushes in levels.ts, "23r3 41u", one by one. */
export function pushesOf(words: string, { steps }: Room): Push[] {
  return words.split(' ').flatMap((run) => {
    const [, cell, sign, times] = /^(\d+)([rdlu])(\d*)$/.exec(run)!;
    const way = 'rdlu'.indexOf(sign!);
    return Array.from({ length: Number(times || 1) }, (_, k): Push => [Number(cell) + steps[way]! * k, way]);
  });
}

function enter(yard: Yard, n: number): void {
  yard.n = n;
  if (yard.set === 'random') {
    const [a, b, c] = yard.seed as [number, number, number];
    const made = invent(n, rngOver(seeded(a, b, c, n)));
    yard.map = made.map;
    yard.least = made.pushes.length;
  } else {
    const [map, way] = LEVELS[yard.set][n - 1]!;
    yard.map = map;
    yard.least = pushesOf(way, read(map)).length;
  }
  const { crates, walker } = read(yard.map);
  Object.assign(yard, { crates, walker, looks: 1, pushes: 0, moves: 0, past: [] });
}

const solved = ({ map, crates }: Pick<Yard, 'map' | 'crates'>): boolean => {
  const { marks } = read(map);
  return crates.every((cell) => marks.includes(cell));
};
const position = ({ crates, walker, looks, pushes, moves }: Position): Position => ({ crates: [...crates], walker, looks, pushes, moves });
/** The next level that is still to do, or 0. */
const nextOf = ({ levels, n, done }: Pick<Yard, 'levels' | 'n' | 'done'>): number => {
  const here = levels.indexOf(n);
  return levels.find((_, k) => k > here && !done[k]) ?? levels.find((_, k) => !done[k]) ?? 0;
};

/** The worker goes along `cells`; a crate in the way goes ahead of him. */
function go(yard: Yard, room: Room, cells: number[]): number {
  let pushes = 0;
  for (const cell of cells) {
    const step = cell - yard.walker;
    yard.looks = room.steps.indexOf(step);
    const crate = yard.crates.indexOf(cell);
    if (crate >= 0) {
      yard.crates[crate] = cell + step;
      pushes++;
    }
    yard.walker = cell;
  }
  yard.pushes += pushes;
  yard.moves += cells.length;
  return pushes;
}

/** Where an action takes the worker, cell by cell, or why it cannot be. */
function plan({ crates, walker }: Position, room: Room, action: { to: number; crate?: number }): number[] | Refusal {
  const { to, crate } = action;
  if (!Number.isInteger(to) || to < 0 || to >= room.wall.length || room.wall[to]) return refuse('wall', 'There is a wall.');
  if (crate !== undefined) {
    if (!crates.includes(crate)) return refuse('crate', 'There is no crate.');
    const path = ways(room, crates, crate, walker).get(to);
    return path ? carry(room, crates, crate, walker, path)! : refuse('push', 'It cannot be pushed there.');
  }
  if (!crates.includes(to)) {
    if (to === walker) return refuse('here', 'You are there already.');
    const before = reach(room.steps, filled(room, crates), walker);
    return before[to]! < 0 ? refuse('way', 'There is no way through.') : walk(before, to);
  }
  const step = to - walker;
  if (!room.steps.includes(step)) return refuse('push', 'Choose where the crate should go.');
  return filled(room, crates)[to + step] ? refuse('push', 'It cannot be pushed that way.') : [to];
}

/** The first of these pushes, and those that go straight on, as one action. */
function together(pushes: readonly Push[], { steps }: Room): Action {
  const [crate, way] = pushes[0]!;
  let to = crate + steps[way]!;
  for (const [cell, on] of pushes.slice(1)) {
    if (cell !== to || on !== way) break;
    to += steps[way]!;
  }
  return { crate, to };
}
/** What is left of the solution in levels.ts, if the crates stand as they do somewhere along it. */
function rest({ set, n, crates, walker }: YardView, room: Room): readonly Push[] | null {
  if (set === 'random') return null;
  const pushes = pushesOf(LEVELS[set][n - 1]![1], room);
  const now = [...crates].sort((a, b) => a - b).join();
  const at = [...room.crates];
  const before = reach(room.steps, filled(room, crates), walker);
  for (const [k, [cell, way]] of pushes.entries()) {
    if ([...at].sort((a, b) => a - b).join() === now && before[cell - room.steps[way]!]! >= 0) return pushes.slice(k);
    at[at.indexOf(cell)] = cell + room.steps[way]!;
  }
  return null;
}

const crates: Puzzle<typeof options, Yard, Action, YardView> = {
  options,
  make({ set, level, run, undo }, rng) {
    const from = Math.min(level, COUNT + 1 - run);
    const levels = Array.from({ length: run }, (_, k) => from + k);
    const yard: Yard = {
      set, levels, n: 0, map: '', least: 0, done: levels.map(() => 0), undo, acts: 0, seed: [rng.next(), rng.next(), rng.next()],
      crates: [], walker: 0, looks: 1, pushes: 0, moves: 0, past: [],
    };
    enter(yard, level);
    return yard;
  },
  act(yard, action, ctx) {
    const keep = () => {
      if (yard.undo) yard.past = [...yard.past, position(yard)].slice(-MOST_PAST);
    };
    if ('do' in action) {
      if (action.do === 'back' || action.do === 'again') {
        if (!yard.undo) return refuse('undo', 'There is no way back in this game.');
        if (!yard.moves && !(action.do === 'back' && yard.past.length)) return refuse('undo', 'There is nothing to take back.');
      }
      if (action.do === 'back') {
        // Walking changes nothing, so a step back is a push back.
        const { crates, walker } = read(yard.map);
        Object.assign(yard, yard.past.pop() ?? { crates, walker, looks: 1, pushes: 0, moves: 0 });
        ctx.note('undo');
      } else if (action.do === 'again') {
        const { crates, walker } = read(yard.map);
        keep();
        Object.assign(yard, { crates, walker, looks: 1, pushes: 0, moves: 0 });
        ctx.note('undo');
      } else {
        const n = action.do === 'next' ? (solved(yard) ? nextOf(yard) : 0) : action.do === 'level' ? action.n : 0;
        if (!yard.levels.includes(n)) return refuse('level', 'That level is not part of this game.');
        // It would begin afresh when he comes back to it.
        if (!yard.undo && yard.pushes && !solved(yard)) return refuse('undo', 'There is no way back in this game. Solve this level first.');
        enter(yard, n);
        ctx.note('begin');
      }
    } else {
      if (solved(yard)) return refuse('solved', 'This level is solved.');
      const room = read(yard.map);
      const cells = plan(yard, room, action);
      if ('refuse' in cells) return cells;
      const home = (cell: number) => room.marks.includes(cell);
      const before = yard.crates.filter(home).length;
      const was = position(yard);
      const pushes = go(yard, room, cells);
      if (pushes && yard.undo) yard.past = [...yard.past, was].slice(-MOST_PAST);
      ctx.note(pushes ? 'slide' : 'walk', { cells });
      if (yard.crates.filter(home).length > before) ctx.note('score');
      if (solved(yard)) {
        const k = yard.levels.indexOf(yard.n);
        yard.done[k] = yard.done[k] ? Math.min(yard.done[k]!, yard.pushes) : yard.pushes;
        if (yard.done.includes(0)) ctx.note('chime');
      }
    }
    yard.acts++;
  },
  // Each crate to each cell it can reach, and every cell to walk to: the page works them out for itself.
  actions: () => null,
  state(yard) {
    if (!yard.done.includes(0)) return 'solved';
    if (yard.acts >= MOST_ACTS) return 'stuck';
    if (yard.undo || solved(yard)) return null;
    const room = read(yard.map);
    return hopeless(room, yard.crates).length || solve(room, yard.crates, yard.walker, LOST, 2) === null ? 'stuck' : null;
  },
  view(yard) {
    const { set, levels, n, map, least, done, undo, moves, past } = yard;
    return { set, levels, n, map, least, done, undo, ...position(yard), solved: solved(yard), back: undo && moves + past.length > 0, stuck: hopeless(read(map), yard.crates) };
  },
  progress({ levels, done, map, crates }) {
    if (levels.length > 1) return { done: done.filter(Boolean).length, of: levels.length };
    const { marks } = read(map);
    return { done: crates.filter((cell) => marks.includes(cell)).length, of: marks.length };
  },
  /** Follows a known solution, or looks for one. When there is none to be seen, the way on is back. */
  next(view) {
    if (view.solved) return { do: 'next' };
    const room = read(view.map);
    const known = rest(view, room);
    if (known) return together(known, room);
    const found = view.stuck.length ? null : solve(room, view.crates, view.walker, HINT, 2);
    if (Array.isArray(found)) return together(found, room);
    return view.back ? { do: 'back' } : null;
  },
  /** As people do, longer over each act where the way home is long, and before a new level; never quite the same. */
  pace: ({ moves, crates, least }, level) => div([5600, 3300, 1700][level - 1]! * (16 + least), 16) + ((moves * 137 + crates[0]! * 53) % 900) + (moves ? 0 : 2500 - level * 600),
  say(before, action) {
    if ('do' in action) return action.do === 'back' ? 'Took one back' : action.do === 'again' ? 'Restarted' : `Level ${action.do === 'level' ? action.n : nextOf(before)}`;
    const room = read(before.map);
    const cells = plan(before, room, action);
    if ('refuse' in cells) return '';
    const after = { ...before, ...position(before) };
    const arrows: string[] = [];
    for (const cell of cells) if (go(after, room, [cell])) arrows.push('→↓←↑'[after.looks]!);
    return arrows.join('');
  },
  // The board takes back by itself, so that it works in a race too.
  undo: false,
  daily: { options: { set: 'random', level: 9, run: 1 }, best: 'lowest' },
};

const base = puzzleGame(crates);
export const game = defineGame({
  ...base,
  over(state) {
    const result = base.over(state);
    if (!result) return null;
    const { done, acts } = state.boards[result.winners[0] ?? 0]!;
    if (!result.winners.length) return { winners: [], reason: acts >= MOST_ACTS ? 'Too many moves' : 'The crates can no longer all come home' };
    const pushes = done.reduce((sum, one) => sum + one, 0);
    // First home wins a race; only alone do pushes make a score.
    return { winners: result.winners, reason: `Solved with ${pushes} ${pushes === 1 ? 'push' : 'pushes'}`, ...(state.seats === 1 && { scores: [pushes] }) };
  },
});
