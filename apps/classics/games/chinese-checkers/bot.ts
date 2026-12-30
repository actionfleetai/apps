// The computer player. It looks at whole turns, a chain of hops as one, and
// weighs how far everybody still has to go.
import { div, type BotAsk } from '../../kit/rules/index.ts';
import { sidesOf, goalOf, gridOf, handOf, hops, isHome, mayGo, nowOf, type Move, type O, type options, type State } from './position.ts';

/** Where a marble can be at the end of a turn, and the first hole on the way there: -1 to stay. */
interface Turn {
  from: number;
  to: number;
  first: number;
}
const WON = 100_000;

/** Every hole a marble can hop to, one hop after another. `most` is how many hops it looks ahead. */
function chains(o: O, cells: number[], from: number, been: number[], most: number, into: Turn[]): void {
  const who = cells[from]!;
  cells[from] = 0;
  const seen = [...been, from];
  let edge: Turn[] = [{ from, to: from, first: -1 }];
  for (let k = 0; k < most && edge.length; k++) {
    const further: Turn[] = [];
    for (const { to: at, first } of edge) {
      for (const to of hops(o, cells, at, seen)) {
        if (!mayGo(o, who - 1, at, to)) continue;
        seen.push(to);
        further.push({ from, to, first: first < 0 ? to : first });
      }
    }
    into.push(...further);
    edge = further;
  }
  cells[from] = who;
}

function turnsFor(o: O, cells: number[], seat: number, most: number): Turn[] {
  const owner = handOf(o, cells, seat);
  const all: Turn[] = [];
  for (let from = 0; from < cells.length; from++) {
    if (cells[from] !== owner + 1) continue;
    for (const to of gridOf(o).next[from]!) if (to >= 0 && !cells[to] && mayGo(o, owner, from, to)) all.push({ from, to, first: to });
    chains(o, cells, from, [], most, all);
  }
  return all;
}

/** The holes a seat's marbles make for: the free ones, or else those that others have to leave. */
function openFor(o: O, cells: number[], seat: number): number[] {
  const camp = gridOf(o).camps[goalOf(o, seat)]!;
  const free = camp.filter((at) => !cells[at]);
  return free.length ? free : camp.filter((at) => cells[at] !== seat + 1);
}
/** How far one marble is from done. */
function toDo(deep: number[], ways: number[], at: number, open: number[], rows: number): number {
  // Deeper in is better: it leaves the holes at the front to those who come later.
  if (deep[at]! < rows) return deep[at]! * 3;
  let near = 99;
  for (const to of open) if (ways[to]! < near) near = ways[to]!;
  // One left behind costs more than several a little behind.
  return 14 + near * 10 + near * near + deep[at]!;
}
/** How much a seat still has to do. `foe`: seen from outside, whoever stands in its way is no hindrance, or it would pay to stay at home and block. */
function work(o: O, cells: number[], seat: number, foe: boolean): number {
  if (isHome(o, cells, seat)) return 0;
  const { far, depth, rows } = gridOf(o);
  const deep = depth[goalOf(o, seat)]!;
  const open = foe ? gridOf(o).camps[goalOf(o, seat)]!.filter((at) => cells[at] !== seat + 1) : openFor(o, cells, seat);
  let sum = 0;
  for (let at = 0; at < cells.length; at++) if (cells[at] === seat + 1) sum += toDo(deep, far[at]!, at, open, rows);
  return sum;
}

/** What each level does: hops it sees in a chain, how many turns it follows at each turn ahead, whether it reckons with the others, and luck. */
const LEVELS = [
  { most: 2, wide: [], others: false, luck: 60 },
  { most: 9, wide: [8], others: false, luck: 8 },
  { most: 40, wide: [14, 6, 3], others: true, luck: 0 },
];
/** With so many between two of one's own turns, guessing at their replies does more harm than good: plans count for less instead. */
const CROWD = 4;
/** Turns each before the best stops reckoning with the others. Two of them can wait for ever, each unwilling to leave the other a bridge. */
const PATIENCE = 45;

export function think(view: State, { level, rng }: BotAsk<typeof options, Move>): Move {
  const { turn: me } = view;
  const o = nowOf(view);
  const cells = [...view.cells];
  const sides = sidesOf(o);
  const { most, wide, luck, others: heeds } = LEVELS[(view.turns < PATIENCE * o.seats ? level : Math.min(level, 2)) - 1]!;
  const replies = heeds && o.seats < CROWD;
  const crowded = heeds && !replies;
  const others = sides.filter((side) => side !== sides[me]).length;

  /** How things stand for this side. */
  const worth = (): number => {
    let mine = 0;
    let theirs = 0;
    for (let seat = 0; seat < o.seats; seat++) {
      if (sides[seat] === sides[me]) mine += work(o, cells, seat, false);
      else theirs += work(o, cells, seat, true);
    }
    return div(theirs, others) - mine;
  };
  const go = ({ from, to }: Turn) => {
    const who = cells[from]!;
    cells[from] = 0;
    cells[to] = who;
  };
  const back = ({ from, to }: Turn) => {
    const who = cells[to]!;
    cells[to] = 0;
    cells[from] = who;
  };
  /** The turns that bring a seat furthest at once, the best first. */
  const ranked = (seat: number, turns: Turn[], keep: number): Turn[] => {
    const owner = handOf(o, cells, seat);
    const { far, depth, rows } = gridOf(o);
    const deep = depth[goalOf(o, owner)]!;
    const open = openFor(o, cells, owner);
    const left = new Map<number, number>();
    const at = (hole: number) => {
      let worth = left.get(hole);
      if (worth === undefined) left.set(hole, (worth = toDo(deep, far[hole]!, hole, open, rows)));
      return worth;
    };
    return turns
      .map((turn) => ({ turn, gain: at(turn.from) - at(turn.to) }))
      .sort((a, b) => b.gain - a.gain)
      .slice(0, keep)
      .map(({ turn }) => turn);
  };
  /** Whether a side is through. */
  const through = (side: number): boolean => sides.every((one, seat) => one !== side || isHome(o, cells, seat));
  /** What the turns after this one can bring, `deep` turns of our own from now. */
  const follow = (deep: number): number => {
    // Sooner is better, or it would put off for ever what it can do next time as well.
    if (through(sides[me]!)) return WON - deep * 1000;
    if (deep > wide.length) return worth();
    const now = crowded ? worth() : 0;
    const done: Turn[] = [];
    let lost = false;
    if (replies) {
      for (let k = 1; k < o.seats && !lost; k++) {
        const seat = (me + k) % o.seats;
        const [reply] = ranked(seat, turnsFor(o, cells, seat, most), 1);
        if (!reply) continue;
        go(reply);
        done.push(reply);
        lost = sides[seat] !== sides[me] && through(sides[seat]!);
      }
    }
    let best = -Infinity;
    for (const turn of lost ? [] : ranked(me, turnsFor(o, cells, me, most), wide[deep] ?? 1)) {
      go(turn);
      best = Math.max(best, follow(deep + 1));
      back(turn);
    }
    if (best === -Infinity) best = worth() - (lost ? WON - deep * 1000 : 0);
    for (const turn of done.reverse()) back(turn);
    // What is sure now counts as much as all that may still come of it: by then the others have moved the marbles it hoped to hop over.
    return crowded ? div(best + now, 2) : best;
  };

  let turns: Turn[];
  if (view.hopping) {
    const been = view.paths[me]!;
    const at = been.at(-1)!;
    turns = [{ from: at, to: at, first: -1 }];
    chains(o, cells, at, been, most, turns);
  } else turns = turnsFor(o, cells, me, most);
  if (!turns.length) return { pass: true };

  let best = turns[0]!;
  let top = -Infinity;
  for (const turn of ranked(me, rng.shuffle(turns), wide[0] ?? turns.length)) {
    go(turn);
    const value = follow(1) + (luck ? rng.below(luck) : 0);
    back(turn);
    if (value > top) {
      top = value;
      best = turn;
    }
  }
  return best.first < 0 ? { stop: true } : { from: best.from, to: best.first };
}
