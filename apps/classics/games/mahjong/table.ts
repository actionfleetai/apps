// A hand of mahjong as everyone may see it, and what can be told from that:
// for the rules, the computer player and the help on the page.
import type { Values } from '../../kit/rules/index.ts';
import { awayFrom, helpful, worthOf, type Aim, type Fan, type Group } from './hands.ts';
import type { options } from './rules.ts';
import { countsOf, isHonour, kindOf, suitOf, type Kind, type Tile } from './tiles.ts';

export type O = Values<typeof options>;

/** Exactly one of these. A chow names its lowest kind, a kong its kind. */
export interface Move {
  discard?: Tile;
  win?: true;
  kong?: Kind;
  pung?: true;
  chow?: Kind;
  pass?: true;
  /** Deal the next hand. */
  next?: true;
}
export interface Meld extends Group {
  tiles: Tile[];
  /** The tile that was claimed, and from which seat; -1 when nobody threw it. */
  claimed: Tile;
  from: number;
}
/** A tile that others may claim now. */
export interface Offer {
  tile: Tile;
  from: number;
  /** It was added to a pung: only a win can take it. */
  kong: boolean;
}
export interface End {
  /** Who won, or -1 when the wall ran out. */
  seat: number;
  /** Who threw the winning tile, or -1 when it was drawn. */
  from: number;
  tile: Tile;
  fan: number;
  fans: Fan[];
  /** By seat: points won or paid. */
  won: number[];
}
/** What everyone at the table can see. */
export interface Open {
  o: O;
  seats: number;
  scores: number[];
  /** The round's wind: 0 east. */
  round: number;
  /** East. */
  dealer: number;
  /** How often this dealer has dealt again. */
  stayed: number;
  /** Which hand this is, from 0. */
  no: number;
  turn: number;
  /** How the seat to move came to its last tile. After a claim it may only throw one away. */
  after: 'draw' | 'kong' | 'claim';
  melds: Meld[][];
  flowers: Tile[][];
  /** What each threw away and nobody claimed. */
  rivers: Tile[][];
  /** All thrown away or claimed so far, in order: who has passed on what. */
  thrown: { seat: number; tile: Tile }[];
  offer: Offer | null;
  end: End | null;
}
export interface View extends Open {
  /** Your tiles, sorted, without the one just drawn. */
  hand: Tile[];
  drawn: Tile;
  wall: number;
  /** How many tiles each holds. */
  counts: number[];
  /** Every hand, once this one is over. */
  hands: Tile[][] | null;
}

/** With three, the characters from 2 to 8 stay out, so that the wall is not too long. */
export const inPlay = (kind: Kind, seats: number): boolean => seats === 4 || kind < 19 || kind > 25;
export const windOf = ({ dealer, seats }: Pick<Open, 'dealer' | 'seats'>, seat: number): number => (seat - dealer + seats) % seats;
export const sorted = (tiles: readonly Tile[]): Tile[] => [...tiles].sort((a, b) => a - b);
/** What a seat with these melds is after. */
export const aimOf = (o: O, melds: readonly Meld[]): Aim => ({ groups: 4 - melds.length, chows: o.chows, pairs: o.pairs && !melds.length });
const isClosed = (melds: readonly Meld[]) => melds.every((one) => one.from < 0);

/** What a complete hand is worth, or null when it is not. `tiles` is all the seat holds, `left` how many the wall has. */
export function worth(at: Open, seat: number, tiles: readonly Tile[], { self, left, robbed = false }: { self: boolean; left: number; robbed?: boolean }): { fan: number; fans: Fan[] } | null {
  const { o } = at;
  const counts = countsOf(tiles);
  if (awayFrom(counts, aimOf(o, at.melds[seat]!))) return null;
  return worthOf(counts, at.melds[seat]!, {
    own: windOf(at, seat), round: at.round, self, robbed, kong: self && at.after === 'kong', last: !left,
    flowers: o.flowers ? at.flowers[seat]! : null, closed: isClosed(at.melds[seat]!), chows: o.chows, pairs: o.pairs,
  });
}

/** What a waiting hand waits for: how many are not to be seen, and the fan of a win with one thrown away, and with one drawn. */
export function waitsOf(at: Open, seat: number, tiles: readonly Tile[]): { kind: Kind; left: number; fan: number; drawn: number }[] {
  const counts = countsOf(tiles);
  const aim = aimOf(at.o, at.melds[seat]!);
  if (awayFrom(counts, aim) !== 1) return [];
  const unseen = unseenBy(at, tiles);
  // Any later draw is an ordinary one, whatever this turn began with.
  const fanOf = (kind: Kind, self: boolean) => worth({ ...at, after: 'draw' }, seat, [...tiles, kind * 4], { self, left: 1 })?.fan ?? 0;
  return helpful(counts, aim, 1).filter((kind) => inPlay(kind, at.seats)).map((kind) => ({ kind, left: unseen[kind]!, fan: fanOf(kind, false), drawn: fanOf(kind, true) }));
}
/** How many tiles of each kind a player who holds these cannot see. */
export function unseenBy(at: Open, tiles: readonly Tile[]): number[] {
  const seen = countsOf([...tiles, ...at.rivers.flat(), ...at.melds.flat().flatMap((one) => one.tiles), ...(at.offer && !at.offer.kong ? [at.offer.tile] : [])]);
  return seen.map((count, kind) => (inPlay(kind, at.seats) ? 4 - count : 0));
}

export interface Chance {
  kind: Kind;
  away: number;
  help: number;
}
/** What throwing each kind away leaves: how far the hand is then, and how many tiles would bring it nearer. */
export function outlook(at: Open, seat: number, tiles: readonly number[]): Chance[] {
  const counts = countsOf(tiles);
  const aim = aimOf(at.o, at.melds[seat]!);
  const unseen = unseenBy(at, tiles);
  return counts.flatMap((count, kind) => {
    if (!count) return [];
    counts[kind]--;
    const far = awayFrom(counts, aim);
    const help = helpful(counts, aim, far).reduce((all, one) => all + unseen[one]!, 0);
    counts[kind]++;
    return [{ kind, away: far, help }];
  });
}
/** The kinds to throw away that leave the hand nearest and the most ways open. Near is no use when all that would help is gone. */
export function widest(chances: readonly Chance[]): Kind[] {
  const alive = chances.filter((one) => one.help);
  const from = alive.length ? alive : chances;
  const near = Math.min(...from.map((one) => one.away));
  const most = Math.max(...from.map((one) => (one.away === near ? one.help : 0)));
  return from.filter((one) => one.away === near && one.help === most).map((one) => one.kind);
}
/** The few to mark for a beginner. Early on nearly every tile leaves as many ways open: then those with the least beside them in the hand. */
export function spare(chances: readonly Chance[], tiles: readonly Tile[]): Kind[] {
  const counts = countsOf(tiles);
  const beside = (kind: Kind, step: number) => {
    const other = kind + step;
    return !isHonour(kind) && other >= 0 && suitOf(other) === suitOf(kind) ? counts[other]! : 0;
  };
  const ties = (kind: Kind) => counts[kind]! * 4 + (beside(kind, -1) + beside(kind, 1)) * 2 + beside(kind, -2) + beside(kind, 2);
  const kinds = widest(chances);
  const least = Math.min(...kinds.map(ties));
  return kinds.filter((kind) => ties(kind) === least);
}
