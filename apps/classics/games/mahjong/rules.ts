// Mahjong for three or four, in the manner of the Hong Kong old style: draw and
// throw away until you have four groups and a pair. What a hand is worth is in
// hands.ts, the computer player in mind.ts.
import { alike, choice, defineGame, flag, refuse, take, type PlayCtx } from '../../kit/rules/index.ts';
import { BASE } from './hands.ts';
import { think } from './mind.ts';
import { inPlay, sorted, worth, type End, type Move, type O, type Offer, type Open, type View } from './table.ts';
import { countsOf, FLOWERS, isFlower, isHonour, kindOf, nameOf, type Kind, type Tile } from './tiles.ts';

export const options = {
  length: choice('Length', [['hand', 'One hand'], ['east', 'East round'], ['full', 'Every round']], 'east', 'In a round each player deals once. A full game has a round for each wind.'),
  flowers: flag('Flowers', false, 'Eight more tiles, the flowers and seasons. You lay them down and draw again.'),
  least: choice('Lowest win', [[0, 'Any hand'], [1, '1 fan'], [3, '3 fan']], 0, 'What a hand has to be worth before you may win with it.'),
  chows: flag('Chows', true, 'Three in a row of one suit make a group. Off: only three or four alike.'),
  pairs: flag('Seven pairs', true, 'Seven pairs win too, for 4 fan.'),
  stay: flag('East stays', true, 'East deals again after winning, or when nobody wins: at most three hands running.'),
  pays: choice('Who pays', [['all', 'Everyone'], ['one', 'The discarder']], 'all', 'Everyone: whoever threw the tile pays double. The discarder: they pay for all.'),
  claim: choice('Time to claim', [[8, '8 s'], [15, '15 s'], [30, '30 s'], [0, 'No limit']], 15, 'How long the others wait for you to claim a tile. Choose no limit to share one device.'),
  help: flag('Help', true, 'Shows how near your hand is, what it waits for, and which tiles you can best do without.'),
};
export interface State extends Open {
  hands: Tile[][];
  /** The tile just drawn by the seat to move, or -1. */
  drawn: Tile;
  /** Its end is drawn from; what replaces a kong or a flower comes from its start. */
  wall: Tile[];
  /** For the tile on offer, by seat: what each may do with it, and what they said. */
  may: Move[][];
  said: (Move | null)[];
}
const PASS: Move = { pass: true };
export function tilesOf(o: Pick<O, 'flowers'>, seats: number): Tile[] {
  const all = Array.from({ length: o.flowers ? FLOWERS + 8 : FLOWERS }, (_, tile) => tile);
  return all.filter((tile) => isFlower(tile) || inPlay(kindOf(tile), seats));
}
// ---------- the course of a hand ----------

/** The seat takes a tile. Flowers are laid down, and another drawn for each. False when the wall is empty. */
function draw(at: State, seat: number, end: boolean, ctx: PlayCtx): boolean {
  let tile = end ? at.wall.shift() : at.wall.pop();
  while (tile !== undefined && isFlower(tile)) {
    at.flowers[seat]!.push(tile);
    ctx.note('chime', { seat, act: 'flower', tile });
    tile = at.wall.shift();
  }
  if (tile === undefined) return false;
  at.hands[seat]!.push(tile);
  at.drawn = tile;
  return true;
}
function turnTo(at: State, seat: number, after: Open['after'], ctx: PlayCtx): void {
  at.turn = seat;
  at.after = after;
  at.drawn = -1;
  if (after === 'claim') return;
  if (!draw(at, seat, after === 'kong', ctx)) finish(at, { seat: -1, from: -1, tile: -1, fan: 0, fans: [], won: Array(at.seats).fill(0) }, ctx);
  else ctx.note('drawn', { seat });
}

function deal(at: State, ctx: PlayCtx): void {
  const { o, seats } = at;
  const each = <T>(make: () => T): T[] => Array.from({ length: seats }, make);
  at.wall = ctx.rng.shuffle(tilesOf(o, seats));
  Object.assign(at, { hands: each(() => []), melds: each(() => []), flowers: each(() => []), rivers: each(() => []), thrown: [], offer: null, may: [], said: [], end: null, drawn: -1 });
  for (const hand of at.hands) hand.push(...at.wall.splice(-13));
  ctx.note('deal');
  // East first, each replaces the flowers they were dealt.
  for (let n = 0; n < seats; n++) {
    const seat = (at.dealer + n) % seats;
    const dealt = at.hands[seat]!.filter(isFlower);
    at.hands[seat] = at.hands[seat]!.filter((tile) => !isFlower(tile));
    for (const tile of dealt) {
      at.flowers[seat]!.push(tile);
      draw(at, seat, true, ctx);
    }
  }
  turnTo(at, at.dealer, 'draw', ctx);
}

/** What a seat may do with a tile someone threw away, or added to a pung. */
function claims(at: State, seat: number, { tile, from, kong }: Offer): Move[] {
  const hand = at.hands[seat]!;
  const kind = kindOf(tile);
  const out: Move[] = [];
  const won = worth(at, seat, [...hand, tile], { self: false, left: at.wall.length, robbed: kong });
  if (won && won.fan >= at.o.least) out.push({ win: true });
  // After the last tile there is none left to replace a kong with, and nobody to throw one away for.
  if (kong || !at.wall.length) return out;
  const counts = countsOf(hand);
  if (counts[kind]! >= 3) out.push({ kong: kind });
  if (counts[kind]! >= 2) out.push({ pung: true });
  if (at.o.chows && !isHonour(kind) && seat === (from + 1) % at.seats) {
    for (const low of [kind - 2, kind - 1, kind]) {
      if (low < 0 || ((low / 9) | 0) !== ((kind / 9) | 0) || low % 9 > 6) continue;
      if ([low, low + 1, low + 2].every((one) => one === kind || counts[one]! > 0)) out.push({ chow: low });
    }
  }
  return out;
}
/** Which claim goes first: a win, then three or four alike, then a chow. */
const force = (move: Move): number => (move.win ? 3 : move.pung || move.kong !== undefined ? 2 : move.chow !== undefined ? 1 : 0);

/** Those who were asked and have not answered. One whose claim could no longer count is asked all the same: to leave them out would tell that a better one was made. */
const asked = (at: State): number[] => at.may.flatMap((may, seat) => (may.length && !at.said[seat] ? [seat] : []));
/** The claim that stands: its seat, -1 when all have passed, or null while someone may still go before it. */
function settled(at: State): number | null {
  const { from } = at.offer!;
  const nth = (seat: number) => (seat - from + at.seats) % at.seats;
  const ahead = (a: number, forceA: number, b: number, forceB: number) => forceA > forceB || (forceA === forceB && nth(a) < nth(b));
  let best = -1;
  at.said.forEach((move, seat) => {
    if (move && force(move) && (best < 0 || ahead(seat, force(move), best, force(at.said[best]!)))) best = seat;
  });
  const waits = asked(at).some((seat) => best < 0 || ahead(seat, Math.max(...at.may[seat]!.map(force)), best, force(at.said[best]!)));
  return waits ? null : best;
}

/** Puts a tile before the others. True when someone may claim it, and so has to be asked. */
function put(at: State, offer: Offer, ctx: PlayCtx): boolean {
  at.offer = offer;
  at.may = at.hands.map((_, seat) => (seat === offer.from ? [] : claims(at, seat, offer)));
  at.said = at.hands.map(() => null);
  const who = asked(at);
  if (!who.length) return false;
  ctx.note('tap', { asked: true }, who);
  if (at.o.claim) ctx.wake(at.o.claim * 1000);
  return true;
}
function goOn(at: State, ctx: PlayCtx): void {
  const seat = settled(at);
  if (seat === null) return;
  ctx.wake(0);
  const offer = at.offer!;
  const move = seat < 0 ? PASS : at.said[seat]!;
  at.offer = null;
  at.may = [];
  at.said = [];
  if (move.win) return win(at, seat, offer.tile, offer.from, offer.kong, ctx);
  if (offer.kong) return turnTo(at, offer.from, 'kong', ctx);
  if (seat < 0) {
    at.rivers[offer.from]!.push(offer.tile);
    return turnTo(at, (offer.from + 1) % at.seats, 'draw', ctx);
  }
  const hand = at.hands[seat]!;
  const kind = kindOf(offer.tile);
  const need = move.chow !== undefined ? [0, 1, 2].map((n) => move.chow! + n).filter((one) => one !== kind) : Array(move.pung ? 2 : 3).fill(kind);
  const tiles = need.map((one: Kind) => {
    const tile = hand.find((held) => kindOf(held) === one)!;
    take(hand, tile);
    return tile;
  });
  const chow = move.chow !== undefined;
  at.melds[seat]!.push({ chow, kind: move.chow ?? kind, tiles: sorted([...tiles, offer.tile]), claimed: offer.tile, from: offer.from });
  const act = chow ? 'chow' : move.pung ? 'pung' : 'kong';
  ctx.note('capture', { seat, act, tile: offer.tile });
  turnTo(at, seat, act === 'kong' ? 'kong' : 'claim', ctx);
}

/** Kongs a seat can make in its turn: four in the hand, or the fourth of a pung on the table. */
function kongs(at: State, seat: number): Kind[] {
  if (at.after === 'claim' || !at.wall.length) return [];
  const counts = countsOf(at.hands[seat]!);
  return counts.flatMap((count, kind) => (count === 4 || (count && at.melds[seat]!.some((one) => !one.chow && one.kind === kind)) ? [kind] : []));
}
function win(at: State, seat: number, tile: Tile, from: number, robbed: boolean, ctx: PlayCtx): void {
  const { o, seats } = at;
  if (from >= 0) at.hands[seat]!.push(tile);
  // The tile that was robbed is no longer the kong's.
  if (robbed) for (const one of at.melds[from]!) if (one.kind === kindOf(tile) && take(one.tiles, tile)) break;
  const { fan, fans } = worth(at, seat, at.hands[seat]!, { self: from < 0, left: at.wall.length, robbed })!;
  const base = BASE[fan]!;
  const won = at.scores.map((_, n) => (n === seat ? 0 : from < 0 ? -2 * base : o.pays === 'one' ? (n === from ? -seats * base : 0) : n === from ? -2 * base : -base));
  won[seat] = won.reduce((all, one) => all - one, 0);
  finish(at, { seat, from, tile, fan, fans, won }, ctx);
}
function finish(at: State, end: End, ctx: PlayCtx): void {
  at.end = end;
  at.drawn = end.seat === at.turn && end.from < 0 ? end.tile : -1;
  at.scores = at.scores.map((score, seat) => score + end.won[seat]!);
  if (end.seat < 0) ctx.note('thud', { act: 'wall' });
  else ctx.note('score', { seat: end.seat, act: 'win', fan: end.fan });
}

/** Who deals after this hand: 'over' when that was the last. */
export function afterwards(at: Open): { dealer: number; round: number; stayed: number } | 'over' {
  const { o, seats, end, dealer, round, stayed } = at;
  if (o.length === 'hand') return 'over';
  if (o.stay && stayed < 2 && (end!.seat < 0 || end!.seat === dealer)) return { dealer, round, stayed: stayed + 1 };
  if (dealer < seats - 1) return { dealer: dealer + 1, round, stayed: 0 };
  return round + 1 < (o.length === 'east' ? 1 : seats) ? { dealer: 0, round: round + 1, stayed: 0 } : 'over';
}

function legal(at: State, seat: number): Move[] {
  if (at.end) return [{ next: true }];
  if (at.offer) return [...at.may[seat]!, PASS];
  const hand = at.hands[seat]!;
  const out: Move[] = sorted(hand).map((tile) => ({ discard: tile }));
  if (at.after !== 'claim') {
    const won = worth(at, seat, hand, { self: true, left: at.wall.length });
    if (won && won.fan >= at.o.least) out.push({ win: true });
  }
  return [...out, ...kongs(at, seat).map((kind) => ({ kong: kind }))];
}

export const claimWords = (move: Move, kind: Kind): string => (move.win ? 'Mahjong' : move.chow !== undefined ? 'Chow' : move.pung ? `Pung of ${nameOf(kind)}` : move.kong !== undefined ? `Kong of ${nameOf(move.kong)}` : '');

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [3, 4],
  setup(o, seats, ctx) {
    const at = { o, seats, scores: Array(seats).fill(0), round: 0, dealer: 0, stayed: 0, no: 0 } as unknown as State;
    deal(at, ctx);
    return at;
  },
  // Between two hands anyone may deal the next.
  turn: (at) => (at.end ? at.hands.map((_, seat) => seat) : at.offer ? asked(at) : [at.turn]),
  moves: legal,
  play(at, seat, move, ctx) {
    if (!legal(at, seat).some((one) => alike(one, move))) {
      if (move.win) {
        const won = worth(at, seat, at.offer ? [...at.hands[seat]!, at.offer.tile] : at.hands[seat]!, { self: !at.offer, left: at.wall.length });
        return refuse('win', won ? `This hand has ${won.fan} fan, and needs ${at.o.least}.` : 'The hand is not complete.');
      }
      return refuse('move', at.offer ? 'You cannot do that with this tile.' : move.discard !== undefined ? 'That tile is not in your hand.' : 'You cannot do that now.');
    }
    if (move.next) {
      Object.assign(at, afterwards(at));
      at.no++;
      return deal(at, ctx);
    }
    if (at.offer) {
      at.said[seat] = move;
      return goOn(at, ctx);
    }
    const hand = at.hands[seat]!;
    if (move.win) return win(at, seat, at.drawn, -1, false, ctx);
    if (move.kong !== undefined) {
      const mine = hand.filter((tile) => kindOf(tile) === move.kong);
      const pung = at.melds[seat]!.find((one) => !one.chow && one.kind === move.kong);
      for (const tile of mine) take(hand, tile);
      at.drawn = -1;
      ctx.note('capture', { seat, act: 'kong', tile: mine[0]! });
      if (!pung) at.melds[seat]!.push({ chow: false, kind: move.kong, tiles: sorted(mine), claimed: -1, from: -1 });
      else {
        pung.tiles.push(mine[0]!);
        if (!put(at, { tile: mine[0]!, from: seat, kong: true }, ctx)) goOn(at, ctx);
        return;
      }
      return turnTo(at, seat, 'kong', ctx);
    }
    const tile = move.discard!;
    take(hand, tile);
    at.drawn = -1;
    at.thrown.push({ seat, tile });
    ctx.note('stone', { seat, tile });
    if (!put(at, { tile, from: seat, kong: false }, ctx)) goOn(at, ctx);
  },
  wake(at, ctx) {
    if (!at.offer) return;
    // Whoever has not answered passes.
    for (const seat of asked(at)) at.said[seat] = PASS;
    goOn(at, ctx);
  },
  over(at) {
    if (!at.end || afterwards(at) !== 'over') return null;
    const { scores, end, o } = at;
    if (o.length === 'hand') return end.seat < 0 ? { winners: [], reason: 'The wall is empty, and nobody won', scores } : { winners: [end.seat], reason: `Mahjong with ${end.fan} fan`, scores };
    const most = Math.max(...scores);
    const winners = scores.flatMap((score, seat) => (score === most ? [seat] : []));
    return { winners: winners.length === at.seats ? [] : winners, reason: o.length === 'east' ? 'The East round is over' : 'Every round has been played', scores };
  },
  view(at, seat) {
    const { hands, wall, may, said, drawn, ...open } = at;
    const mine = seat === null ? [] : hands[seat]!;
    const fresh = seat === at.turn ? drawn : -1;
    return {
      ...open,
      hand: sorted(mine.filter((tile) => tile !== fresh)),
      drawn: fresh,
      wall: wall.length,
      counts: hands.map((hand) => hand.length),
      hands: at.end ? hands.map(sorted) : null,
    };
  },
  bot: (view, ask) => think(view, ask),
  pace: (at) => (at.end ? 25_000 : at.offer ? 650 : at.after === 'claim' ? 1300 : 1000),
  say(before, seat, move) {
    if (move.next) return '';
    if (!before.offer) return move.discard !== undefined ? nameOf(kindOf(move.discard)).replace(/^./, (one) => one.toUpperCase()) : claimWords(move, 0);
    // An answer is secret until it counts.
    const said = [...before.said];
    said[seat] = move;
    return settled({ ...before, said }) === seat ? claimWords(move, kindOf(before.offer.tile)) : '';
  },
  undo: 'never',
  hidden: true,
  redeal(at, seat, rng) {
    if (at.end) {
      rng.shuffle(at.wall);
      return at;
    }
    // Who may claim a tile is known: it is their turn. So they keep what they claim it with.
    const known = (n: number) => n === seat || (at.may[n]?.length ?? 0) > 0;
    for (let tries = 0; tries < 50; tries++) {
      const loose = rng.shuffle([...at.wall, ...at.hands.filter((_, n) => !known(n)).flat()]);
      const other: State = { ...at, wall: [], hands: [] };
      // Flowers never stay in a hand.
      const plain = loose.filter((tile) => !isFlower(tile));
      other.hands = at.hands.map((hand, n) => (known(n) ? hand : plain.splice(0, hand.length)));
      other.wall = rng.shuffle([...plain, ...loose.filter(isFlower)]);
      if (at.drawn >= 0 && !known(at.turn)) other.drawn = other.hands[at.turn]!.at(-1)!;
      if (!at.offer || at.hands.every((_, n) => known(n) || n === at.offer!.from || !claims(other, n, at.offer!).length)) return other;
    }
    return at;
  },
});
