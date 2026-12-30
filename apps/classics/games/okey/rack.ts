// The rack: two rows of nine places, with a tile or nothing in each. It is the
// player's own affair, so the rules know nothing of it.
import { arrange } from '../../kit/engines/melds/sets.ts';
import { rank, suit, type Card } from '../../kit/rules/cards.ts';
import { isWild, lawFor, meant, pairUp } from './tiles.ts';

export const ACROSS = 9;
/** By place: the tile there, or null. The upper row comes first. */
export type Places = (Card | null)[];
export type Sort = 'runs' | 'sets' | 'pairs';

/** A hand in groups: what is whole first, then the rest by colour or by number. */
export function sorted(hand: readonly Card[], sort: Sort, joker: number): Card[][] {
  const number = (tile: Card) => rank(meant(tile, joker)), colour = (tile: Card) => suit(meant(tile, joker));
  const { whole, dead } = sort === 'pairs' ? { whole: pairUp(hand, joker).pairs, dead: pairUp(hand, joker).dead } : { whole: arrange(hand, lawFor(joker)).melds.map((meld) => meld.cards), dead: arrange(hand, lawFor(joker)).dead };
  const of = sort === 'runs' ? colour : number;
  const rest = new Map<number, Card[]>();
  for (const tile of [...dead].sort((a, b) => of(a) - of(b) || number(a) - number(b) || colour(a) - colour(b) || a - b)) {
    const group = isWild(tile, joker) ? -1 : sort === 'pairs' ? 0 : of(tile);
    rest.set(group, [...(rest.get(group) ?? []), tile]);
  }
  // Numbers there is only one of go together.
  const groups = [...rest.values()], alone = sort === 'sets' ? groups.filter((group) => group.length < 2) : [];
  return [...whole, ...groups.filter((group) => !alone.includes(group)), ...(alone.length ? [alone.flat()] : [])];
}

/** Puts the groups on the rack, each in one row if they fit so, with as many gaps between them as there is room for. */
export function stand(groups: Card[][]): Places {
  const count = (list: Card[][]) => list.reduce((sum, group) => sum + group.length, 0);
  const gaps = (list: Card[][]) => Math.min(ACROSS - count(list), list.length - 1);
  let best: Card[][][] | null = null, most = -1;
  for (let pick = 0; pick < 1 << groups.length; pick++) {
    const rows = [1, 0].map((bit) => groups.filter((_, n) => ((pick >> n) & 1) === bit));
    if (rows.some((row) => count(row) > ACROSS)) continue;
    // Of two ways with as many gaps, the one that leaves more room below: a new tile goes there.
    const worth = (gaps(rows[0]!) + gaps(rows[1]!)) * 20 + count(rows[0]!);
    if (worth > most) [best, most] = [rows, worth];
  }
  const all = groups.flat();
  const rows = best ?? [[all.slice(0, ACROSS)], [all.slice(ACROSS)]];
  return rows.flatMap((row) => {
    let room = Math.max(0, gaps(row));
    const line: Places = [];
    row.forEach((group, n) => {
      if (n && room > 0) {
        line.push(null);
        room--;
      }
      line.push(...group);
    });
    return [...line, ...Array<null>(ACROSS - line.length).fill(null)];
  });
}

/** The same rack with the hand as it is now: what went leaves its place empty, what is new stands at the end. */
export function settle(places: Places, hand: readonly Card[]): Places {
  const now = places.map((tile) => (tile !== null && hand.includes(tile) ? tile : null));
  for (const tile of hand) if (!now.includes(tile)) now[now.lastIndexOf(null)] = tile;
  return now;
}

/** Moves a tile to a place. Where another stands, the row makes room; in a full row the two change places. */
export function put(places: Places, tile: Card, to: number): Places {
  const now = [...places], from = now.indexOf(tile), other = now[to]!;
  now[from] = null;
  if (now[to] !== null) {
    const row = Math.floor(to / ACROSS) * ACROSS;
    const free = Array.from({ length: ACROSS }, (_, n) => row + n).filter((n) => now[n] === null).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
    if (free === undefined) now[from] = other;
    else for (let n = free, step = Math.sign(to - free); n !== to; n += step) now[n] = now[n + step]!;
  }
  now[to] = tile;
  return now;
}

interface Block {
  /** Its first place, and how many. */
  at: number;
  length: number;
}
/** What stands side by side and is whole: sets and runs, and pairs when `pairs` are wanted. */
export function blocksIn(places: Places, joker: number, pairs: boolean): Block[] {
  const law = lawFor(joker);
  const whole = (tiles: Places): boolean => {
    if (tiles.includes(null)) return false;
    const hand = tiles as Card[];
    if (pairs) return hand.length === 2 && !pairUp(hand, joker).dead.length;
    if (hand.length < 3) return false;
    const { melds, dead } = arrange(hand, law);
    return !dead.length && melds.length === 1;
  };
  return [0, ACROSS].flatMap((row) => {
    // From the right: the most tiles that can be in a block from each place on.
    const best: { covers: number; blocks: Block[] }[] = Array(ACROSS + 1);
    best[ACROSS] = { covers: 0, blocks: [] };
    for (let n = ACROSS - 1; n >= 0; n--) {
      best[n] = best[n + 1]!;
      for (let length = 2; n + length <= ACROSS && places[row + n + length - 1] !== null; length++) {
        const then = best[n + length]!;
        if (then.covers + length > best[n]!.covers && whole(places.slice(row + n, row + n + length))) best[n] = { covers: then.covers + length, blocks: [{ at: row + n, length }, ...then.blocks] };
      }
    }
    return best[0]!.blocks;
  });
}
