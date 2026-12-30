// Palace: play as high as what lies there or higher, or take the pile. First
// the hand, then the cards that lie face up, and last those that lie face down,
// which nobody has seen. Drawing, taking up and who is last are the engine's;
// the rows of cards and what the special cards do are here.
import { ACE, cardName, choice, div, flag, high, rank, suit, type Card, type PlayCtx, type Values } from '../../kit/rules/index.ts';
import {
  beatingGame, choices, discard, get, give, groups, isIn, lay, leave, lying, nextIn, refill, sets, takeUp,
  type Beating, type Move as Any, type Step, type Table, type View as Seen,
} from '../../kit/engines/shedding/beating.ts';

const TWO = 1, THREE = 2, SEVEN = 6, EIGHT = 7, TEN = 9;

const options = {
  rows: choice('Cards in a row', [[3, 'Three'], [4, 'Four']], 3, 'So many face down, as many face up on them, and as many in the hand.'),
  two: flag('Twos start again', true, 'A two goes on anything, and anything goes on it.'),
  ten: flag('Tens burn', true, 'A ten goes on anything. The pile leaves the game, and you play again.'),
  four: flag('Four alike burn', true, 'Four of a rank on top of each other burn the pile too, whoever played them.'),
  three: flag('Threes pass it on', false, 'A three goes on anything. The next player plays a three too, or takes the pile.'),
  seven: flag('Sevens under', false, 'After a seven the next card must be a seven or lower.'),
  eight: flag('Eights are glass', false, 'An eight goes on anything, and what lies under it still has to be beaten.'),
};
export type O = Values<typeof options>;
export interface Own {
  /** By seat: face down, seen by nobody. */
  down: Card[][];
  /** By seat: face up. */
  up: Card[][];
  /** Who has chosen their face-up cards. */
  ready: boolean[];
}
export type State = Table<O, Own>;
export type View = Seen<State>;
/** Exactly one of: cards of one rank; the pile; a card face down, by its place; and before play, the cards to lie face up. */
export interface Move extends Any {
  take?: true;
  down?: number;
  up?: Card[];
}

/** Two is low, ace is high. */
const order = (_at: unknown, card: Card): number => high(card);
/** What a special card can do. */
export type Does = 'reset' | 'pass' | 'under' | 'glass' | 'burn';
/** What a card does, or null. */
export function does(o: O, card: Card): Does | null {
  const of = rank(card);
  if (of === TWO && o.two) return 'reset';
  if (of === THREE && o.three) return 'pass';
  if (of === TEN && o.ten) return 'burn';
  if (of === SEVEN && o.seven) return 'under';
  return of === EIGHT && o.eight ? 'glass' : null;
}
/** It goes on anything. */
const always = (o: O, card: Card): boolean => ['reset', 'pass', 'glass', 'burn'].includes(does(o, card)!);

/** The card that has to be beaten: the top one that is not glass. Null when anything goes. */
export function target(at: Pick<State, 'o' | 'pile' | 'closed'>): Card | null {
  const card = lying(at).filter((one) => does(at.o, one) !== 'glass').at(-1);
  return card === undefined || does(at.o, card) === 'reset' ? null : card;
}
export function goes(at: Pick<State, 'o' | 'pile' | 'closed'>, card: Card): boolean {
  const on = target(at);
  if (on === null) return true;
  // Only another three passes a three on, whatever else a card does.
  if (does(at.o, on) === 'pass') return rank(card) === rank(on);
  if (always(at.o, card)) return true;
  return does(at.o, on) === 'under' ? high(card) <= high(on) : high(card) >= high(on);
}

/** Where a seat plays from now. */
export function from(at: { hands: readonly (readonly unknown[])[]; own: Own }, seat: number): 'hand' | 'up' | 'down' {
  return at.hands[seat]!.length ? 'hand' : at.own.up[seat]!.length ? 'up' : 'down';
}
/** The cards it may choose from, when it can see them. */
const able = (at: State, seat: number): Card[] => ({ hand: at.hands[seat]!, up: at.own.up[seat]!, down: [] })[from(at, seat)];

/** Everyone first chooses which of their cards lie face up. */
const choosing: Step<State, Move> = {
  phase: 'choose',
  start: () => {},
  turn: (at) => at.own.ready.flatMap((ready, seat) => (ready ? [] : [seat])),
  moves: (at, seat) => choices([...at.own.up[seat]!, ...at.hands[seat]!], at.o.rows).map((up) => ({ up })),
  play(at, seat, move, ctx) {
    const { own } = at, shown = own.up[seat]!;
    const all = [...shown, ...at.hands[seat]!];
    own.up[seat] = [...move.up!];
    own.ready[seat] = true;
    at.hands[seat] = [];
    // Everyone has seen the cards that go into the hand from the table.
    for (const card of all) if (!move.up!.includes(card)) get(at, seat, [card], shown.includes(card) ? -1 : undefined);
    ctx.note('place', { seat });
  },
  // The best cards lie face up: they are for the end.
  likes: (at) => (move) => move.up!.reduce((sum, card) => sum + keep(at.o, card), 0),
};

/** How gladly a card is kept for later, from 0 to 30. */
const keep = (o: O, card: Card): number => ({ burn: 30, reset: 26, pass: 24, glass: 22, under: 9 })[does(o, card)!] ?? high(card);

/** Cards from a hand or a row are laid on the pile. */
function put(at: State, seat: number, cards: Card[], ctx: PlayCtx): void {
  lay(at, { by: seat, cards });
  at.did[seat] = '';
  ctx.note('discard', { seat, cards });
  const top = lying(at).slice(-4);
  const burns = does(at.o, cards[0]!) === 'burn' || (at.o.four && top.length === 4 && top.every((card) => rank(card) === rank(cards[0]!)));
  if (burns) {
    at.did[seat] = 'burn';
    discard(at, ctx);
    ctx.note('thud');
  }
  refill(at, [seat], at.o.rows, ctx);
  leave(rules, at, [seat], ctx);
  if (!burns || !isIn(at, seat)) at.turn = nextIn(at, seat);
}

const RANKS = ['an ace', 'a two', 'a three', 'a four', 'a five', 'a six', 'a seven', 'an eight', 'a nine', 'a ten', 'a jack', 'a queen', 'a king'];

const rules: Beating<typeof options, State, Move> = {
  options,
  seats: [2, 6],
  // One pack, as long as a few cards are left to draw.
  pack: (o, seats) => Array.from({ length: 3 * o.rows * seats > 48 ? 104 : 52 }, (_, n) => div(n, 52) * 64 + (n % 52)),
  order,
  own: () => ({ down: [], up: [], ready: [] }),
  deal(at) {
    const row = () => at.hands.map(() => at.stock.splice(-at.o.rows));
    at.own = { down: row(), up: row(), ready: at.hands.map(() => false) };
    at.hands = row();
  },
  steps: [choosing],
  // Whoever holds the lowest card that does nothing special. Of equal ones clubs are the lowest, then diamonds.
  begin(at) {
    const lowest = at.hands.map((hand) => Math.min(9999, ...hand.filter((card) => !does(at.o, card)).map((card) => 4 * high(card) + suit(card))));
    at.turn = lowest.indexOf(Math.min(...lowest));
  },
  moves(at, seat) {
    const plays: Move[] = from(at, seat) === 'down' ? at.own.down[seat]!.map((_, down) => ({ down })) : sets(able(at, seat), high).filter(({ cards }) => goes(at, cards[0]!)).map(({ cards }) => ({ cards }));
    return !at.closed && from(at, seat) !== 'down' ? [...plays, { take: true }] : plays;
  },
  why(at, seat, move) {
    if (move.take) return !at.closed ? 'Turn over one of your cards.' : 'There is nothing to take.';
    if (!Array.isArray(move.cards)) return '';
    const cards = able(at, seat);
    if (!move.cards.every((card) => cards.includes(card))) return 'You cannot play that card now.';
    const on = target(at);
    if (on === null || move.cards.every((card) => goes(at, card))) return 'Play cards of one rank.';
    if (does(at.o, on) === 'pass') return 'Only a three passes a three on.';
    if (does(at.o, on) === 'under') return 'After a seven, play a seven or lower.';
    return `Play ${RANKS[rank(on)]}${rank(on) === ACE ? '' : ' or higher'}.`;
  },
  play(at, seat, move, ctx) {
    if (move.take) {
      takeUp(at, seat, ctx);
      at.did[seat] = 'take';
      at.turn = nextIn(at, seat);
    } else if (move.down !== undefined) {
      const [card] = at.own.down[seat]!.splice(move.down, 1) as [Card];
      const fits = goes(at, card);
      ctx.note('flip', { seat, card, fits });
      if (fits) return put(at, seat, [card], ctx);
      get(at, seat, [card], -1);
      takeUp(at, seat, ctx);
      at.did[seat] = 'take';
      at.turn = nextIn(at, seat);
    } else {
      const cards = move.cards!;
      if (from(at, seat) === 'hand') give(at, seat, cards);
      else at.own.up[seat] = at.own.up[seat]!.filter((card) => !cards.includes(card));
      put(at, seat, cards, ctx);
    }
  },
  longest: 200,
  // A card turned over blind cannot be unseen.
  undo: 'never',
  left: (at, seat) => at.hands[seat]!.length + at.own.up[seat]!.length + at.own.down[seat]!.length,
  places: (at) => [...at.own.down, ...at.own.up],
  hide(view) {
    view.own.down = view.own.down.map((row) => row.map(() => null as unknown as Card));
  },
  say(before, seat, move) {
    if (move.up) return 'Is ready';
    if (move.take) return `Takes ${lying(before).length}`;
    return move.cards ? move.cards.map(cardName).join(' ') : `Turns ${cardName(before.own.down[seat]![move.down!]!)}`;
  },
  // Low cards first, all of a rank, and the special ones when nothing else goes.
  likes(at, seat) {
    const pile = lying(at).length;
    const held = groups(able(at, seat), high);
    return (move) => {
      if (move.take) return -70 - 3 * pile;
      if (move.down !== undefined) return 0;
      const card = move.cards![0]!, special = always(at.o, card);
      const all = held.find((one) => one.power === high(card))!.cards.length;
      // A tall pile is worth a special card: it burns, or the next player has to take it.
      const away = ['burn', 'pass'].includes(does(at.o, card)!) || (at.o.four && move.cards!.length === 4);
      // Two of a special card at once are a waste.
      const many = special ? -8 * (move.cards!.length - 1) : 4 * move.cards!.length - (move.cards!.length < all ? 3 : 0);
      return many - keep(at.o, card) + (away ? Math.min(20, 2 * pile) : 0);
    };
  },
  pace: (at, seat) => (at.phase === 'choose' ? 700 : at.did[seat] === 'burn' ? 1500 : 1100),
};
const made = beatingGame<typeof options, State, Move>(rules);
export const game: typeof made = {
  ...made,
  // Easy plays any card that goes every other time, and else like Medium. Were it more careless, or
  // took the pile without need, games would hardly end.
  bot(view, ask) {
    if (ask.level > 1) return made.bot(view, ask);
    const plays = ask.moves!.filter((move) => !move.take);
    return plays.length && ask.rng.chance(1, 2) ? ask.rng.pick(plays) : made.bot(view, { ...ask, level: 2 });
  },
};
