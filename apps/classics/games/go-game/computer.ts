// The computer player: it tries moves by playing thousands of games to the end
// (Monte Carlo tree search), starting from what a player knows at a glance:
// take, save, cut, do not fill your own eyes, begin in the corners. On a big
// board it can try little, so there what it knows at a glance decides more.
import { div, type Rng } from '../../kit/rules/index.ts';
import { ALONE, Goban, Luck, owners, playOut, SAFE, TAKES } from './goban.ts';

export interface Ask {
  n: number;
  /** 0 empty, 1 black, 2 white. */
  cells: readonly number[];
  /** Whose move: 1 or 2. */
  colour: number;
  /** The last point played, or -1. */
  last: number;
  ko: number;
  /** Stones taken so far, Black's first. */
  taken: readonly number[];
  /** Black needs more points than this, in half points, on a board counted by area. */
  bar: number;
  /** Stones to take to win, or 0 to play for points. */
  goal: number;
  /** The cells that may be played now. */
  open: readonly number[];
  level: 1 | 2 | 3;
}

/** Games to try, by level, on boards up to 9, 13 and 19 across. */
const GAMES = [[50, 30, 20], [420, 200, 90], [1600, 800, 400]] as const;
/** The same as parts of 2 when the first capture wins: those games are short, so there is time for more, and more is what tells the levels apart. */
const SHORT = [2, 1, 4] as const;
/** Moves worth trying at one place, the most promising first. */
const WIDTH = [81, 60, 32] as const;
/** After so many visits a move's own answers are looked at. */
const GROW = 4;
/** How far a first glance is believed, as visits. */
const TRUST = 25;

/** What each move looks like before anything is tried, from 0 to 1000. */
function glance(g: Goban, p: number, colour: number, last: number): number {
  const { cells, n, wide } = g;
  const to = g.after(p, colour);
  let worth = 480;
  if (to === ALONE) worth -= 330;
  if (to === TAKES) worth += 170;
  let own = 0, foe = 0;
  for (let k = 0; k < 8; k += 2) {
    const q = p + g.ring[k]!;
    const one = cells[q]!;
    if (one !== 1 && one !== 2) continue;
    const h = g.chain(q);
    if (one === colour) {
      own++;
      if (g.short(h)) worth += to >= SAFE ? 200 + Math.min(80, g.size[h]! * 15) : 0;
    } else {
      foe++;
      if (g.short(h)) worth += Math.min(150, g.size[h]! * 30);
      else if (to === SAFE && g.liberties(q, 3).length === 2) worth += 70;
    }
  }
  if (to >= SAFE && g.shape(p, colour)) worth += 75;
  if (last) {
    const far = Math.abs((p % wide) - (last % wide)) + Math.abs(((p / wide) | 0) - ((last / wide) | 0));
    if (far <= 2) worth += 60;
    else if (far <= 4) worth += 25;
  }
  // Out in the open: third and fourth line, never the first.
  const col = (p % wide) - 1, row = ((p / wide) | 0) - 1;
  const x = Math.min(col, n - 1 - col), y = Math.min(row, n - 1 - row);
  const line = Math.min(x, y);
  if (!own && !foe) {
    let near = 0;
    const reach = n > 13 ? 3 : 2;
    for (let dy = -reach; dy <= reach; dy++) {
      const at = row + dy;
      if (at < 0 || at >= n) continue;
      for (let dx = -reach; dx <= reach; dx++) {
        if (col + dx < 0 || col + dx >= n) continue;
        const one = cells[p + dy * wide + dx]!;
        if (one) near += one === colour ? 2 : 1;
      }
    }
    if (line === 0) worth -= near ? 140 : 300;
    else if (line === 1) worth -= near ? 40 : 200;
    if (!near && n > 9) {
      if (line === 2 || line === 3) worth += 60;
      // A corner is the cheapest place to make a home.
      if (x >= 2 && y >= 2 && x <= 4 && y <= 4 && x + y <= 7) worth += 170;
      else if (line > 4) worth -= 60;
    } else if (!near && line >= 2) worth += 50 + (line === Math.max(x, y) ? 20 : 0);
  } else if (own === 4 || (own >= 3 && line === 0)) worth -= 200;
  return Math.max(20, Math.min(980, worth));
}

// The tree, in flat lists: each entry is a move, its answers are a run of entries.
const ROOM = 220_000;
let tree: { move: Int16Array; from: Int32Array; many: Int16Array; seen: Int32Array; sum: Int32Array; like: Int32Array; likeSum: Int32Array } | null = null;

/** Where to play, as a cell, or -1 to pass. */
export function choose(ask: Ask, rng: Rng): number {
  const { n, colour, goal, level } = ask;
  const size = n <= 9 ? 0 : n <= 13 ? 1 : 2;
  const start = Goban.of(n, ask.cells, ask.ko);
  start.taken[1] = ask.taken[0]!;
  start.taken[2] = ask.taken[1]!;
  const luck = Luck.from(rng);
  const last = ask.last < 0 ? 0 : start.point(ask.last);
  const foe = 3 - colour;

  // What is good now by reading it out: running that works, and taking that cannot be run from.
  const extra = new Map<number, number>();
  const add = (p: number, worth: number) => extra.set(p, (extra.get(p) ?? 0) + worth);
  const heads = new Set<number>();
  for (const cell of ask.cells.keys()) if (ask.cells[cell]) heads.add(start.chain(start.point(cell)));
  for (const h of heads) {
    const many = start.size[h]!;
    if (start.short(h)) {
      const p = start.liberty(h);
      if (start.cells[h] === foe) {
        if (start.legal(p, colour) && start.taken[colour]! + many >= (goal || 1e9)) return start.cell(p);
        add(p, 60 + Math.min(200, many * 40));
      } else add(p, start.caught(h) ? -420 : 120 + Math.min(220, many * 40));
    } else if (level > 1) {
      const ways = start.liberties(h, 3);
      if (ways.length !== 2) continue;
      // Two liberties: does it die in a ladder, from one side or the other?
      for (const way of ways) {
        if (!start.legal(way, foe === start.cells[h] ? colour : foe)) continue;
        const next = new Goban(n).copy(start);
        next.play(way, 3 - start.cells[h]!);
        if (next.cells[h] && !next.caught(h)) continue;
        const worth = 60 + Math.min(160, many * 35);
        if (start.cells[h] === foe) add(way, worth);
        else for (const one of ways) add(one, worth >> 1);
      }
    }
  }

  // In a capture game, whether the other side could take all it needs right after this move. It is better to pass than to make one.
  const loses = (p: number): boolean => {
    if (!goal || start.after(p, colour) !== ALONE) return false;
    const next = new Goban(n).copy(start);
    next.play(p, colour);
    const h = next.chain(p);
    return next.legal(next.liberty(h), foe) && next.taken[foe]! + next.size[h]! >= goal;
  };

  tree ??= { move: new Int16Array(ROOM), from: new Int32Array(ROOM), many: new Int16Array(ROOM), seen: new Int32Array(ROOM), sum: new Int32Array(ROOM), like: new Int32Array(ROOM), likeSum: new Int32Array(ROOM) };
  const { move, from, many, seen, sum, like, likeSum } = tree;
  let used = 1;
  from[0] = 0;
  many[0] = 0;
  seen[0] = 0;
  const entry = (p: number, worth: number) => {
    move[used] = p;
    from[used] = 0;
    many[used] = 0;
    seen[used] = 0;
    sum[used] = 0;
    like[used] = TRUST;
    likeSum[used] = worth * TRUST;
    used++;
  };
  const grow = (at: number, g: Goban, who: number, before: number, only: readonly number[] | null) => {
    const list: { p: number; worth: number }[] = [];
    const look = (p: number) => {
      if (g.legal(p, who) && !g.eye(p, who) && !(only && loses(p))) list.push({ p, worth: glance(g, p, who, before) });
    };
    if (only) for (const cell of only) look(g.point(cell));
    else for (let k = 0; k < g.frees; k++) look(g.free[k]!);
    if (only) for (const one of list) one.worth = Math.max(10, Math.min(995, one.worth + (extra.get(one.p) ?? 0) + (luck.next() & 15)));
    if (list.length > WIDTH[size]!) list.sort((a, b) => b.worth - a.worth || a.p - b.p);
    const width = Math.min(list.length, WIDTH[size]!);
    if (used + width > ROOM) return;
    from[at] = used;
    many[at] = width;
    for (let k = 0; k < width; k++) entry(list[k]!.p, list[k]!.worth);
  };
  grow(0, start, colour, last, ask.open);
  if (!many[0]) return -1;

  const sums = new Int32Array(start.cells.length);
  const g = new Goban(n);
  const first = new Uint8Array(start.cells.length);
  const path = new Int32Array(n * n * 3 + 2);
  const games = div(GAMES[level - 1]![size]! * (goal === 1 ? SHORT[level - 1]! : 2), 2);
  for (let game = 0; game < games; game++) {
    g.copy(start);
    first.fill(0);
    let at = 0, who = colour, before = last, deep = 0, won = 0;
    path[deep++] = 0;
    while (many[at]) {
      const all = 32 - Math.clz32(seen[at]! + 1);
      let best = -1, top = -1;
      for (let one = from[at]!, end = one + many[at]!; one < end; one++) {
        if (at && !g.legal(move[one]!, who)) continue;
        const tried = seen[one]!, liked = like[one]!;
        // What came of this move at any time counts for much at first, and for little later.
        const share = div(liked * 1000, liked + tried + div(liked * tried, 2000));
        const score = div(share * div(likeSum[one]! * 16, liked) + (1000 - share) * (tried ? div(sum[one]! * 16, tried) : 0), 1000) + (Math.sqrt(div(all * 900_000, tried + 2)) | 0);
        if (score > top) {
          top = score;
          best = one;
        }
      }
      if (best < 0) break;
      const p = move[best]!;
      if (g.play(p, who) && goal && g.taken[who]! >= goal) won = who;
      at = best;
      path[deep++] = at;
      before = p;
      who = 3 - who;
      if (won) break;
      if (!many[at] && seen[at]! >= GROW) grow(at, g, who, before, null);
    }
    if (!won) playOut(g, who, before, luck, goal, first);
    const black = owners(g, sums);
    // Black's part of 1000. Winning is most of it; by how much is a little, so that it never plays carelessly.
    let value: number;
    if (goal && (g.taken[1]! >= goal || g.taken[2]! >= goal)) value = g.taken[1]! >= goal ? 1000 : 0;
    else {
      const lead = black * 2 - ask.bar;
      // On a big board there are too few games to tell a win from a loss: there the points themselves are the guide.
      value = size ? Math.max(0, Math.min(1000, 500 + lead * 2)) : lead > 0 ? 850 + Math.min(150, lead * 2) : lead < 0 ? 150 - Math.min(150, -lead * 2) : 500;
    }
    // Back up the path. The seat to move at depth d is colour, foe, colour…
    for (let d = deep - 1; d >= 0; d--) {
      const here = path[d]!;
      const mover = d & 1 ? foe : colour;
      const good = mover === 1 ? value : 1000 - value;
      seen[here]!++;
      if (d) sum[here]! += 1000 - good;
      for (let one = from[here]!, end = one + many[here]!; one < end; one++) {
        if (first[move[one]!] !== mover) continue;
        like[one]!++;
        likeSum[one]! += good;
      }
      if (d) first[move[here]!] = 3 - mover;
    }
  }

  const ranked = Array.from({ length: many[0]! }, (_, k) => from[0]! + k).sort((a, b) => seen[b]! - seen[a]! || likeSum[b]! - likeSum[a]!);
  // A move is worth making if it matters who plays there. If none of the best does, the game is done.
  const after = (p: number, who: number) => {
    const then = new Int32Array(sums.length);
    for (let k = 0; k < 24; k++) {
      g.copy(start);
      g.play(p, who);
      playOut(g, 3 - who, p, luck, goal, first);
      owners(g, then);
    }
    return then;
  };
  const side = colour === 1 ? 1 : -1;
  // When the other side has passed it may stop at that. Else it plays on until nearly every game says the same.
  const sure = ask.last < 0 && heads.size > 0 ? 65 : 86;
  const clear = (p: number) => start.cells[p] === 3 || Math.abs(sums[p]!) * 100 >= games * sure;
  const matters = (p: number) => {
    if (goal || !clear(p) || ![0, 2, 4, 6].every((k) => clear(p + start.ring[k]!)) || !start.legal(p, foe)) return true;
    const mine = after(p, colour), theirs = after(p, foe);
    return [0, ...start.ring.filter((_, k) => k < 8 && k % 2 === 0)].some((d) => start.cells[p + d] !== 3 && (mine[p + d]! - theirs[p + d]!) * side > 24);
  };
  const live: number[] = [];
  for (const one of ranked.slice(0, level > 1 ? 6 : 12)) {
    if (matters(move[one]!)) live.push(one);
    if (live.length && level > 1) break;
  }
  if (!live.length) return -1;
  // Easy plays any of its better ideas, not the best one.
  const pick = level === 1 && rng.chance(3, 4) ? rng.below(live.length) : 0;
  return start.cell(move[live[pick]!]!);
}
