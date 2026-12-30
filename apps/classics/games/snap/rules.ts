// Snap. Cards are turned onto one pile, by the clock or by hand, and the first
// to snap when the top two match takes it. Everyone plays at once: whoever the
// host hears first was first.
import { alike, cardName, choice, deal, defineGame, div, flag, isJoker, JACK, pack, rank, refuse, suit, type Card, type PlayCtx, type Refusal, type Result, type Values } from '../../kit/rules/index.ts';

const options = {
  match: choice('Snap on', [['rank', 'Same rank'], ['suit', 'Same suit'], ['either', 'Either']], 'rank', 'What the top two cards must share.'),
  turning: choice('Cards are turned', [['fast', 'Fast'], ['usual', 'Usual'], ['slow', 'Slow'], ['hand', 'By hand']], 'usual', 'By the clock, or each player turns their own.'),
  target: choice('Play for', [['all', 'All the cards'], ['once', 'Most after once'], ['twice', 'Most after twice']], 'all', 'Win every card, or have the most once the pack has been through.'),
  jokers: flag('Jokers', false, 'Two in each pack. When one is turned up, anyone may snap, whatever lies under it.'),
  cards: choice('Cards', [['small', '24'], ['one', '52'], ['two', '104']], 'one', 'Ace to six, a whole pack, or two packs.'),
};
export type O = Values<typeof options>;

/**
 * Exactly one of these. A number says which card was seen when the move was
 * made (`k`), so that a snap that comes late is not taken for a wrong one.
 */
export interface Move {
  snap?: number;
  /** The seat that snaps, where all sit at one device. */
  by?: number;
  /** Turn your top card. */
  turn?: number;
  /**
   * Let this card go. Nobody has to say so, but without it a computer player
   * would have only one move, and the table plays an only move by itself. It is
   * also what is left to do while a pile is taken: see `legal`.
   */
  hold?: number;
  /** Before the first card: this seat shares its device with all the others. */
  share?: true;
}

/** What happened while no card is turned: a pile was taken, or nobody had cards left and the pile was dealt out again. */
export type News = { what: 'take'; seat: number; cards: number; top: Card[] } | { what: 'deal' };

/** What a seat has done about the card on top. */
export const NOTHING = 0, HELD = 1, WRONG = 2;

interface Open {
  o: O;
  seats: number;
  /**
   * `ready` before the first card; `land` while one is on its way; `open` when
   * anyone may snap; `rest` after the pile has gone.
   */
  phase: 'ready' | 'land' | 'open' | 'rest';
  /** Which moment this is: it goes up with every card turned and every pile gone. */
  k: number;
  /** Cards turned in all, and how many there will be at most. */
  turned: number;
  most: number;
  /** Who turned the top card, and who turns the next: -1 for nobody. */
  from: number;
  next: number;
  /** By seat: about the top card, or before the first one whether they answered. */
  did: number[];
  /** By seat: may not snap, for want of a card to pay with. Playing for all the cards, for good. */
  out: boolean[];
  /** By seat: the moment they last took a pile, or 0. */
  took: number[];
  /** Everyone sits at one device, and says for whom a snap is. */
  shared: boolean;
  news: News | null;
  end: Result | null;
}
export interface State extends Open {
  /** Face down. The end is the top. */
  stocks: Card[][];
  /** The end is the top. The last `up` of them were turned; under those lie the cards paid for wrong snaps. */
  pile: Card[];
  up: number;
  /** How many seats said they share a device. */
  sharing: number;
  /** By seat, 0 to 99, new with each card: how awake a computer player is. */
  nerves: number[];
}
export interface View extends Open {
  counts: number[];
  pile: number;
  /** The last few cards turned, the newest last. Everyone saw them fall. */
  top: Card[];
}

/** How long a card is on its way: nobody can have seen it yet. */
export const LAND = 280;
/** From one card to the next, in ms. By hand: how long a player may take before the clock does it for them. */
export const BEAT: Record<string, number> = { fast: 950, usual: 1500, slow: 2600, hand: 9000 };
const READY = 1700, REST = 1700;
/** Playing for all the cards ends after this many, and the most win. */
export const LONGEST = 300;

const size = (o: O): number => ({ small: 24, one: 52, two: 104 })[o.cards]! + (o.jokers ? (o.cards === 'two' ? 4 : 2) : 0);
const single = (list: boolean[]): number => (list.filter((out) => !out).length === 1 ? list.indexOf(false) : -1);

/** How many of the cards on the pile can be made out. */
const SEEN = 6;

/** Whether the last two of these may be snapped. */
export function matches(o: O, top: readonly Card[]): boolean {
  const last = top.at(-1), under = top.at(-2);
  if (last === undefined) return false;
  if (isJoker(last)) return true;
  if (under === undefined || isJoker(under)) return false;
  return (o.match !== 'suit' && rank(last) === rank(under)) || (o.match !== 'rank' && suit(last) === suit(under));
}
const topOf = (at: State): Card[] => at.pile.slice(at.pile.length - Math.min(SEEN, at.up));

/** The next seat after `from` that has a card to turn. */
function follows(at: State, from: number): number {
  if (at.turned >= at.most) return -1;
  for (let n = 1; n <= at.seats; n++) {
    const seat = (from + n) % at.seats;
    if (at.stocks[seat]!.length) return seat;
  }
  return -1;
}
const maySnap = (at: Open, seat: number): boolean => !at.out[seat] && at.did[seat] === NOTHING;
const mayTurn = (at: Open): boolean => at.o.turning === 'hand' && at.next >= 0;

function finish(at: State, winners: number[], reason: string): void {
  at.end = { winners, reason, scores: at.stocks.map((stock) => stock.length) };
}
/** The cards run no longer: the most win. Between equals, whoever took a pile last. */
function count(at: State): void {
  const all = at.o.target === 'all';
  const most = Math.max(...at.stocks.map((stock) => stock.length));
  let best = at.stocks.flatMap((stock, seat) => (stock.length === most && !(all && at.out[seat]) ? [seat] : []));
  let how = 'the most cards win';
  const last = Math.max(...best.map((seat) => at.took[seat]!));
  if (best.length > 1 && last) {
    best = best.filter((seat) => at.took[seat] === last);
    how = 'between equals the last to take a pile wins';
  } else if (best.length === at.seats) {
    best = [];
    how = 'everyone has the same';
  }
  finish(at, best, `${all ? `${LONGEST} cards were turned` : `The pack has been through ${at.o.target}`}, and ${how}`);
}

/** Turns the next card, and gives everyone a new chance. */
function turnOne(at: State, ctx: PlayCtx): void {
  const seat = at.next;
  at.pile.push(at.stocks[seat]!.pop()!);
  at.up++;
  at.turned++;
  at.k++;
  at.from = seat;
  at.next = follows(at, seat);
  at.did = at.did.map(() => NOTHING);
  at.nerves = at.did.map(() => ctx.rng.below(100));
  at.news = null;
  at.phase = 'land';
  ctx.note('flip', { seat });
  ctx.wake(LAND);
}
/** How long a card lies there before the clock goes on. */
const lies = (at: State): number => (mayTurn(at) ? BEAT.hand! : BEAT[at.o.turning === 'hand' ? 'usual' : at.o.turning]!) - LAND;

function rest(at: State, news: News, ctx: PlayCtx): void {
  at.k++;
  at.pile = [];
  at.up = 0;
  // Playing for the most cards, a new pile brings back whoever could not pay.
  if (at.o.target !== 'all') at.out = at.out.map(() => false);
  at.next = follows(at, at.from);
  at.news = news;
  at.phase = 'rest';
  ctx.wake(REST);
}

function snap(at: State, seat: number, ctx: PlayCtx): void {
  const all = at.o.target === 'all';
  if (matches(at.o, topOf(at))) {
    const cards = at.pile.length;
    const top = topOf(at);
    // Turned over as it lies, and put under their own.
    at.stocks[seat]!.unshift(...at.pile.reverse());
    ctx.note('thud');
    ctx.note('score', { seat, cards }, at.shared ? undefined : [seat]);
    if (all) at.out = at.out.map((out, n) => out || !at.stocks[n]!.length);
    rest(at, { what: 'take', seat, cards, top }, ctx);
    at.took[seat] = at.k;
    if (all && single(at.out) >= 0) finish(at, [seat], 'Won all the cards');
    return;
  }
  at.did[seat] = WRONG;
  ctx.note('wrong', { seat });
  const fine = at.stocks[seat]!.pop();
  if (fine !== undefined) {
    at.pile.unshift(fine);
    const next = follows(at, at.from);
    // By hand, someone else is to turn now, or nobody: a computer player among them has to be asked anew.
    if (mayTurn(at) && next !== at.next) {
      at.phase = 'land';
      ctx.wake(LAND);
    }
    at.next = next;
    return;
  }
  at.out[seat] = true;
  const left = single(at.out);
  if (all && left >= 0) finish(at, [left], 'Everyone else is out');
}

function legal(at: State, seat: number): Move[] {
  if (at.phase === 'ready') return at.did[seat] === NOTHING ? [{ share: true }, { hold: at.k }] : [];
  // Two often snap at almost the same time, and the table hears only a seat with a move: so the second can be told why.
  if (at.phase === 'rest' && !at.shared) return maySnap(at, seat) ? [{ hold: at.k }] : [];
  if (at.phase !== 'open') return [];
  const turn: Move[] = mayTurn(at) && (at.shared || at.next === seat) ? [{ turn: at.k }] : [];
  if (at.shared) return [...at.did.flatMap((_, by): Move[] => (maySnap(at, by) ? [{ snap: at.k, by }] : [])), ...turn];
  return [...(maySnap(at, seat) ? [{ snap: at.k }, { hold: at.k }] : []), ...turn];
}
function why(at: State, seat: number, move: Move): Refusal {
  const which = move.snap ?? move.turn ?? move.hold;
  if (!Number.isInteger(which)) return refuse('move', 'That is not a move.');
  if (which !== at.k) return refuse('turn', at.news?.what === 'take' ? 'Too late: the pile has gone.' : 'Too late: the next card is down.');
  if (move.turn !== undefined) return refuse('turn', 'It is not your card to turn.');
  // Mostly a second press before the page has heard of the first: 'stale' keeps the page quiet.
  if (at.did[at.shared ? (move.by ?? seat) : seat]) return refuse('stale', 'One try for each card.');
  return refuse('move', 'You cannot do that now.');
}

// ---------- the computer player ----------

/** By level: the quickest answer to a pair in ms, how much slower it can be, and how often in a hundred looks it sees the pair. */
const EYES = [[850, 1300, 70], [560, 760, 88], [420, 440, 97]] as const;
/** By level, how much longer it takes: the lower ones hurry when cards are fast, or they would never catch any. Slow cards are for little ones. */
const CALM: Record<string, readonly number[]> = { fast: [-300, -150, 0], slow: [800, 0, 0] };
/** By level: in how many cards of a hundred the hand twitches, and in how many when the two cards look alike. */
const TWITCH = [[4, 14], [2, 7], [1, 3]] as const;
const alikeEnough = (last: Card | undefined, under: Card | undefined): boolean =>
  under !== undefined && last !== undefined && !isJoker(under) && !isJoker(last) && (Math.abs(rank(last) - rank(under)) === 1 || (rank(last) >= JACK && rank(under) >= JACK));

export const game = defineGame<typeof options, State, Move, View>({
  options,
  seats: [2, 6],
  setup(o, seats, ctx) {
    const cards = pack(ctx.rng, { decks: o.cards === 'two' ? 2 : 1, jokers: o.jokers ? 2 : 0, keep: (face) => o.cards !== 'small' || isJoker(face) || rank(face) < 6 });
    const none = Array<number>(seats).fill(0);
    ctx.note('deal');
    ctx.wake(READY);
    return {
      o, seats, phase: 'ready', k: 0, turned: 0, most: o.target === 'all' ? LONGEST : size(o) * (o.target === 'twice' ? 2 : 1), from: -1, next: 0,
      did: [...none], out: none.map(() => false), took: [...none], shared: false, sharing: 0, news: null, end: null,
      stocks: deal(cards, seats, div(size(o) - 1, seats) + 1), pile: [], up: 0, nerves: [...none],
    };
  },
  turn(at) {
    if (at.end) return [];
    const seats = at.did.map((_, seat) => seat);
    // At one device the table takes every move as the first seat's.
    if (at.shared) return legal(at, 0).length ? seats : [];
    return seats.filter((seat) => legal(at, seat).length);
  },
  moves: legal,
  play(at, seat, move, ctx) {
    if (!legal(at, seat).some((one) => alike(one, move))) return why(at, seat, move);
    if (move.turn !== undefined) return turnOne(at, ctx);
    if (move.snap !== undefined) return snap(at, move.by ?? seat, ctx);
    at.did[seat] = HELD;
    if (move.share && ++at.sharing === at.seats) at.shared = true;
    if (move.share) ctx.wake(READY);
  },
  wake(at, ctx) {
    if (at.phase === 'land') {
      at.phase = 'open';
      return ctx.wake(lies(at));
    }
    if (at.turned >= at.most) return count(at);
    if (at.next >= 0) return turnOne(at, ctx);
    // Nobody has a card left, and nobody took the pile.
    const cards = ctx.rng.shuffle(at.pile);
    const still = at.stocks.filter((_, seat) => at.o.target !== 'all' || !at.out[seat]);
    while (cards.length) for (const stock of still) if (cards.length) stock.push(cards.pop()!);
    ctx.note('deal');
    rest(at, { what: 'deal' }, ctx);
  },
  over: (at) => at.end,
  view(at) {
    const { stocks, pile, up, sharing: _, nerves: __, ...open } = at;
    return { ...open, counts: stocks.map((stock) => stock.length), pile: pile.length, top: topOf(at) };
  },
  bot(view, { seat, level, rng }) {
    if (view.phase !== 'open' || view.shared) return null;
    const pair = matches(view.o, view.top);
    const turns = mayTurn(view) && view.next === seat;
    // A pair it does not see at once it may see at the next look.
    if (maySnap(view, seat) && pair) return rng.chance(EYES[level - 1]![2], 100) ? { snap: view.k } : null;
    if (turns) return { turn: view.k };
    if (!maySnap(view, seat)) return null;
    return rng.chance(1, 2 * level) ? { snap: view.k } : { hold: view.k };
  },
  // Asked as each card lands. It looks only at cards that ask for it: for the
  // rest the wait is longer than any card lies there.
  pace(at, seat, level) {
    const nerve = at.nerves[seat]!;
    const top = topOf(at);
    const [least, more] = EYES[level - 1]!;
    // A whole table of quick hands would be hopeless.
    const reach = least + div(more * nerve, 100) + 50 * (at.seats - 2) + (CALM[at.o.turning]?.[level - 1] ?? 0);
    if (at.phase !== 'open') return 60_000;
    if (matches(at.o, top) && maySnap(at, seat)) return reach;
    if (mayTurn(at) && at.next === seat) return 800 + nerve * 8;
    return nerve < TWITCH[level - 1]![alikeEnough(top.at(-1), top.at(-2)) ? 1 : 0] ? 400 + nerve * 20 : 60_000;
  },
  say(before, _seat, move) {
    // At one device everything is the first seat's, and the list would say so.
    if (move.snap === undefined || before.shared) return '';
    const top = topOf(before).slice(-2).map(cardName).join(' ');
    return matches(before.o, topOf(before)) ? `${top}: takes ${before.pile.length}` : `${top}: wrong`;
  },
  undo: 'never',
  // `hidden` would have players at one device pass it round and look away. But
  // here nobody knows more than the others: the cards face down are hidden from all.
  redeal(at, _seat, rng) {
    const seen = topOf(at);
    const unseen = rng.shuffle([...at.pile.slice(0, at.pile.length - seen.length), ...at.stocks.flat()]);
    at.pile = [...unseen.splice(0, at.pile.length - seen.length), ...seen];
    at.stocks = at.stocks.map((stock) => unseen.splice(0, stock.length));
    return at;
  },
});
