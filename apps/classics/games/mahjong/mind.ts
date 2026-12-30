// The computer player. It weighs a few plans for the hand at once, such as
// "anything" or "one suit only": how many tiles each is away, how many would
// help, and what it would pay.
import { div, type BotAsk } from '../../kit/rules/index.ts';
import { awayFrom, BASE, flowerFan, helpful, type Aim } from './hands.ts';
import type { options } from './rules.ts';
import { unseenBy, windOf, type Meld, type Move, type View } from './table.ts';
import { countsOf, DRAGONS, isEnd, isHonour, kindOf, suitOf, WINDS, type Kind } from './tiles.ts';

type Ask = BotAsk<typeof options, Move>;

/** How likely a hand so many tiles away is to win, of 1000, with a dozen draws to come. */
const CHANCE = [1000, 420, 190, 80, 30, 11, 4, 1];

interface Plan extends Aim {
  suits: number;
  fan: number;
  /** Seven pairs and nothing else. */
  sevens?: true;
}
interface Mind {
  view: View;
  seat: number;
  level: number;
  unseen: number[];
  /** Tiles this seat will still draw, about. */
  draws: number;
}

/** What these melds and this hand could become. `closed` is with nothing claimed. */
function plansFor({ view, seat, level }: Mind, counts: readonly number[], melds: readonly Pick<Meld, 'chow' | 'kind'>[], closed: boolean): Plan[] {
  const { o } = view;
  const own = WINDS + windOf(view, seat), round = WINDS + view.round;
  let sure = closed ? 1 : 0;
  if (o.flowers) for (const one of flowerFan(view.flowers[seat]!, windOf(view, seat))) sure += one.fan;
  const worthIt = (kind: Kind) => (kind >= DRAGONS ? 1 : (kind === own ? 1 : 0) + (kind === round ? 1 : 0));
  for (const one of melds) if (!one.chow) sure += worthIt(one.kind);
  for (let kind = WINDS; kind < counts.length; kind++) if (counts[kind]! >= 3) sure += worthIt(kind);
  const aim: Aim = { groups: 4 - melds.length, chows: o.chows, pairs: o.pairs && !melds.length };
  const pungs = o.chows ? 0 : 3;
  const plans: Plan[] = [{ ...aim, suits: 15, fan: sure + pungs }];
  if (level === 1) return plans;
  const down = melds.reduce((all, one) => all | (1 << suitOf(one.kind)), 0);
  for (let suit = 0; suit < 3; suit++) {
    if (down & 7 & ~(1 << suit)) continue;
    plans.push({ ...aim, suits: 8 | (1 << suit), fan: sure + pungs + 3 });
    if (!(down & 8)) plans.push({ ...aim, suits: 1 << suit, fan: sure + pungs + 7 });
  }
  if (o.chows && melds.every((one) => !one.chow)) plans.push({ ...aim, chows: false, pairs: false, suits: 15, fan: sure + 3 });
  if (o.pairs && !melds.length) plans.push({ ...aim, suits: 15, fan: sure + 3, sevens: true });
  return plans;
}
function pairsAway(counts: readonly number[]): number {
  let two = 0;
  for (const count of counts) two += count >> 1;
  return Math.max(0, 7 - two);
}
const away = (counts: readonly number[], plan: Plan) => (plan.sevens ? pairsAway(counts) : awayFrom(counts, plan));

/** What a plan is worth with these tiles, one short of a whole hand. */
function hope(mind: Mind, counts: number[], plan: Plan): number {
  const { view, level, unseen, draws } = mind;
  const far = away(counts, plan);
  if (far > draws || far >= CHANCE.length) return 0;
  let help = 0;
  if (level === 1) help = 12;
  else if (plan.sevens) for (let kind = 0; kind < counts.length; kind++) help += counts[kind]! & 1 ? unseen[kind]! : 0;
  else for (const kind of helpful(counts, plan, far)) help += unseen[kind]!;
  if (!help) return 0;
  // Three good tiles left make a poor wait, a dozen a fine one.
  const usual = [1, 6, 16, 28, 40, 50, 60, 60][far]!;
  let chance = div(CHANCE[far]! * 16 * (help + 2), usual + 2);
  if (draws < 10) chance = div(chance * (draws + 2), 12);
  // Too cheap to win with: only drawing it oneself may help it over.
  if (plan.fan < view.o.least) chance = plan.fan + 1 >= view.o.least ? div(chance, 5) : div(chance, 40);
  // A hand twice as dear is not worth twice the wait.
  return chance * (BASE[Math.min(plan.fan, 10)]! + 4);
}
function best(mind: Mind, counts: number[], melds: readonly Pick<Meld, 'chow' | 'kind'>[], closed: boolean): number {
  let top = 0, all = 0;
  for (const plan of plansFor(mind, counts, melds, closed)) {
    const one = hope(mind, counts, plan);
    all += one;
    top = Math.max(top, one);
  }
  return top + div(all, 6);
}

/** How much a tile thrown away now is likely to cost: only a careful player asks. */
function danger({ view, seat, unseen }: Mind, kind: Kind): number {
  let cost = 0;
  for (let other = 0; other < view.seats; other++) {
    if (other === seat) continue;
    const melds = view.melds[other]!;
    const threat = [4, 9, 24, 60, 90][melds.length]! + (view.wall < 24 ? 14 : 0);
    // What they let go by since they last threw one away does not complete their hand.
    const since = view.thrown.slice(view.thrown.map((one) => one.seat).lastIndexOf(other) + 1);
    if (since.some((one) => kindOf(one.tile) === kind)) continue;
    let risk = isHonour(kind) ? [0, 2, 9, 12, 12][unseen[kind]!]! : unseen[kind] === 0 ? 5 : isEnd(kind) ? 8 : 12;
    if (view.rivers[other]!.some((tile) => kindOf(tile) === kind)) risk = div(risk, 4);
    // All their melds in one suit: they collect it.
    const suits = new Set(melds.map((one) => suitOf(one.kind)).filter((suit) => suit < 3));
    const one = melds.length > 1 && suits.size === 1;
    if (one && (isHonour(kind) || suits.has(suitOf(kind)))) risk *= 2;
    if (one && !isHonour(kind) && !suits.has(suitOf(kind))) risk = div(risk, 3);
    cost += threat * risk;
  }
  return cost;
}

/** The best tile to throw away, and what is left then. */
function throwAway(mind: Mind, held: readonly number[], melds: readonly Pick<Meld, 'chow' | 'kind'>[], closed: boolean, noise: (n: number) => number): { kind: Kind; worth: number } {
  const counts = [...held];
  let kind = -1, top = -Infinity;
  for (let one = 0; one < counts.length; one++) {
    if (!counts[one]) continue;
    counts[one]--;
    let worth = best(mind, counts, melds, closed);
    counts[one]++;
    // Of tiles that are as useless, the lonely wind goes first.
    worth = worth * 4 + (isHonour(one) ? 2 : isEnd(one) ? 1 : 0);
    if (mind.level === 3) worth -= danger(mind, one);
    if (mind.level < 3) worth += noise(mind.level === 1 ? div(worth, 2) + 400 : div(worth, 5) + 20);
    if (worth > top) [kind, top] = [one, worth];
  }
  return { kind, worth: div(top, 4) };
}

export function think(view: View, { seat, level, moves, rng }: Ask): Move | null {
  const able = moves!;
  if (able.length <= 1) return able[0] ?? null;
  const wins = able.find((move) => move.win);
  if (wins) return wins;
  const { offer } = view;
  const tiles = view.drawn < 0 ? view.hand : [...view.hand, view.drawn];
  const melds = view.melds[seat]!;
  const closed = melds.every((one) => one.from < 0);
  // Only a good player counts what lies on the table.
  const mind: Mind = { view, seat, level, unseen: unseenBy(level === 3 ? view : { ...view, rivers: [], melds: [], offer: null }, tiles), draws: div(view.wall, view.seats) + 1 };
  const noise = (n: number) => rng.below(Math.max(1, n));
  const counts = countsOf(tiles);

  if (offer) {
    // Taking back the tile from a kong is only ever to win.
    const kind = kindOf(offer.tile);
    const calls = able.filter((move) => !move.pass);
    if (level === 1) return rng.chance(1, 2) ? rng.pick(calls) : { pass: true };
    let choice: Move = { pass: true };
    let most = div(best(mind, counts, melds, closed) * (level === 3 ? 21 : 23), 20);
    for (const move of calls) {
      const rest = [...counts];
      const low = move.chow;
      if (low !== undefined) for (const one of [low, low + 1, low + 2]) rest[one] -= one === kind ? 0 : 1;
      else rest[kind] -= move.pung ? 2 : 3;
      const more = [...melds, { chow: low !== undefined, kind: low ?? kind }];
      const worth = move.kong !== undefined ? best(mind, rest, more, false) : throwAway({ ...mind, level: 2 }, rest, more, false, () => 0).worth;
      if (worth > most) [choice, most] = [move, worth];
    }
    return choice;
  }

  if (level === 1 && rng.chance(1, 4)) return rng.pick(able.filter((move) => move.discard !== undefined));
  const out = throwAway(mind, counts, melds, closed, noise);
  for (const move of able) {
    // A kong costs the freedom to use the tiles otherwise, and brings another draw.
    if (move.kong === undefined) continue;
    const added = melds.some((one) => one.kind === move.kong && !one.chow);
    const rest = [...counts];
    rest[move.kong] = 0;
    const worth = best(mind, rest, added ? melds : [...melds, { chow: false, kind: move.kong }], closed);
    if (worth >= out.worth) return move;
  }
  const same = able.filter((move) => move.discard !== undefined && kindOf(move.discard) === out.kind);
  // The one just drawn goes back first: that tells the others least.
  return same.find((move) => move.discard === view.drawn) ?? same[0]!;
}
