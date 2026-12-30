// Okey: 106 tiles, a joker that the deal chooses, and fourteen tiles to bring
// into sets and runs, or into seven pairs. The engine has the course of a hand;
// here are the turned-up tile, the finish, and what it costs the others.
import { arrange, letGo, meldGame, type Move as EngineMove, type State as EngineState, type View as EngineView } from '../../kit/engines/melds/rules.ts';
import { choice, face, flag, isJoker, type BotAsk, type Card, type Game, type Result, type Values } from '../../kit/rules/index.ts';
import { done, isWild, lawFor, meant, nextTo, pairUp, tileName, TILES } from './tiles.ts';

const options = {
  points: choice('Points to start with', [[10, '10'], [20, '20'], [30, '30']], 20, 'They only go down. The game is over when someone has none left.'),
  hands: choice('Hands', [[0, 'Until the points are gone'], [1, '1'], [3, '3'], [5, '5'], [9, '9']], 0, 'Or the game is over after so many. A hand that nobody finishes is played again.'),
  pairs: choice('Seven pairs cost', [[1, '2'], [2, '4'], [4, '8']], 2, 'What each of the others loses. A hand of sets and runs costs 2.'),
  joker: flag('Joker last counts double', true, 'When the last tile put down is a joker, the others lose twice as much.'),
  twin: flag('Show the twin', true, 'Whoever is dealt the twin of the tile turned up may show it: the others lose 1 point.'),
  shapes: flag('Shapes on the tiles', true, 'Each colour has a sign of its own, for those who tell colours apart less well.'),
};
type O = Values<typeof options>;

export interface Own {
  /** The tile turned up. */
  up: Card;
  /** Both tiles with this face are the jokers. */
  joker: number;
  /** Who has shown the twin of the tile turned up, or -1. */
  shown: number;
  /** Hands that somebody finished, this one too once it is over. */
  finished: number;
  /** The hand was finished with a joker put down last. */
  last: boolean;
  /** What a finish cost each of the others. */
  cost: number;
}
export type Move = EngineMove & {
  /** Finish: put this tile down last, and show the rest. */
  finish?: Card;
  /** Show the twin of the tile turned up. */
  twin?: true;
};
/** `at.end.how`: 'melds', 'pairs', 'dry' or 'long'. */
export type State = EngineState<O, Own>;
export type View = EngineView<O, Own>;

/** What a finish costs each of the others. */
const costOf = (o: O, how: string, last: Card, joker: number): number => 2 * (how === 'pairs' ? o.pairs : 1) * (o.joker && isWild(last, joker) ? 2 : 1);
const without = (hand: readonly Card[], tile: Card): Card[] => hand.filter((one) => one !== tile);

const okey = meldGame<typeof options, Own, Move>({
  options,
  seats: [2, 4],
  law: (at) => lawFor(at.own.joker),
  name: tileName,
  pack: () => [...TILES],
  each: (at, seat) => (seat === (at.dealer + 1) % at.seats ? 15 : 14),
  bare: true,
  dealt(at) {
    if (!at.no) at.scores = at.scores.map(() => at.o.points);
    // A false joker turned up says nothing: it goes back, and the next one is turned.
    const [up] = at.stock.splice(at.stock.findIndex((tile) => !isJoker(tile)), 1) as [Card];
    at.own = { up, joker: nextTo(up), shown: -1, finished: at.own.finished ?? 0, last: false, cost: 0 };
    at.phase = 'play';
  },
  lays: false,
  acts: {
    moves(at, seat) {
      const hand = at.hands[seat]!, { joker, up, shown } = at.own;
      const list: Move[] = [];
      // The twin has to come with the deal: one drawn just now does not count.
      const twin = hand.find((tile) => face(tile) === face(up));
      if (at.o.twin && shown < 0 && at.turns < at.seats && twin !== undefined && !at.got.includes(twin)) list.push({ twin: true });
      // With more than one tile over, no last tile makes the hand whole.
      if (arrange(hand, lawFor(joker)).dead.length > 1 && pairUp(hand, joker).dead.length > 1) return list;
      return [...list, ...hand.filter((tile) => done(without(hand, tile), joker)).map((finish) => ({ finish }))];
    },
    play(at, seat, { finish }, ctx) {
      const { own } = at;
      if (finish === undefined) {
        own.shown = seat;
        // Everyone has seen it now.
        at.known[seat]!.push(at.hands[seat]!.find((tile) => face(tile) === face(own.up))!);
        return ctx.note('chime', { seat });
      }
      const how = done(without(at.hands[seat]!, finish), own.joker)!;
      letGo(at, seat, finish);
      at.pile.push(finish);
      at.from.push(seat);
      own.cost = costOf(at.o, how, finish, own.joker);
      own.last = isWild(finish, own.joker);
      own.finished++;
      at.end = { by: seat, how };
      ctx.note('good', { seat });
    },
    say: (at, seat, { finish }) => (finish === undefined ? `show the ${tileName(at.own.up)}` : `finish${done(without(at.hands[seat]!, finish), at.own.joker) === 'pairs' ? ' with seven pairs' : ''}${isWild(finish, at.own.joker) ? ', a joker last' : ''}`),
    quick(_, at, moves) {
      const twin = moves.find((move) => move.twin);
      if (twin) return twin;
      const worth = ({ finish }: Move) => costOf(at.o, done(without(at.hand, finish!), at.own.joker)!, finish!, at.own.joker);
      const ways = moves.filter((move) => move.finish !== undefined);
      return ways.length ? ways.reduce((a, b) => (worth(b) > worth(a) ? b : a)) : null;
    },
  },
  // With the stock gone, play goes on while each player takes the last discard.
  goesOn: () => true,
  // Between two the stock lasts 38 turns each, and longer for every discard that is taken.
  longest: 100,
  score(at) {
    const { by } = at.end!, { shown, cost } = at.own;
    // The same player deals again when nobody finished.
    if (by < 0) at.dealer = (at.dealer + at.seats - 1) % at.seats;
    return at.scores.map((_, seat) => 0 - (by >= 0 && seat !== by ? cost : 0) - (shown >= 0 && seat !== shown ? 1 : 0));
  },
  ends(at): Result | null {
    const { scores, own, o, end, sheet } = at;
    const by = end!.by;
    const spent = scores.some((score) => score <= 0);
    // Hands that nobody finishes cannot go on for ever.
    const long = sheet.length - own.finished >= 10;
    if (!spent && !long && !(o.hands && own.finished >= o.hands)) return null;
    if (o.hands === 1 && by >= 0) return { winners: [by], reason: `${end!.how === 'pairs' ? 'Seven pairs' : 'All tiles in sets and runs'}${own.last ? ', a joker last' : ''}`, scores };
    const best = Math.max(...scores);
    const winners = scores.flatMap((score, seat) => (score === best ? [seat] : []));
    return { winners: winners.length === at.seats ? [] : winners, reason: spent ? 'Out of points' : long ? 'Ten hands without a finish' : `${o.hands} hands played`, scores };
  },
});

/** The most pairs' way: what to do with a hand that is nearer to seven pairs than to sets and runs. null: it is not. */
function forPairs(view: View, { level, moves }: BotAsk<typeof options, Move>): Move | null {
  const { hand, own: { joker }, phase, pile } = view;
  const now = pairUp(hand, joker);
  if (level === 1 || !moves || now.pairs.length < (view.o.pairs > 2 ? 4 : 5) || arrange(hand, lawFor(joker)).dead.length < 5) return null;
  if (phase === 'draw') {
    const take = moves.find((move) => move.take);
    return take && pairUp([...hand, pile.at(-1)!], joker).pairs.length > now.pairs.length ? take : moves[0]!;
  }
  if (phase !== 'play') return null;
  // It keeps the tiles whose twin nobody has thrown away yet.
  const seen = new Set((level === 3 ? pile : pile.slice(-3)).map((tile) => meant(tile, joker)).concat(face(view.own.up)));
  const throws = moves.filter((move) => move.throw !== undefined && now.dead.includes(move.throw));
  return throws.find((move) => seen.has(meant(move.throw!, joker))) ?? throws[0] ?? null;
}

/** Tiles on wood do not sound like cards. */
const SOUNDS: Record<string, string> = { discard: 'place', draw: 'slide', take: 'slide', deal: 'roll' };

export const game: Game<typeof options, State, Move, View> = {
  ...okey,
  play(at, seat, move, ctx) {
    const no = okey.play(at, seat, move, { ...ctx, note: (kind, data, only) => ctx.note(SOUNDS[kind] ?? kind, data, only) });
    // The engine speaks of cards.
    return no && { ...no, message: no.message.replace(/\bcard\b/g, 'tile') };
  },
  bot(view, ask) {
    const ends = ask.moves?.some((move) => move.finish !== undefined || move.twin);
    if (ends) return okey.bot(view, ask);
    // The engine's Medium plays this game as well as its Hard. So Medium nods off now and then.
    return forPairs(view, ask) ?? okey.bot(view, ask.level === 2 && ask.rng.chance(1, 3) ? { ...ask, level: 1 } : ask);
  },
  pace: (at, seat, level) => (at.phase === 'count' ? okey.pace!(at, seat, level) : at.phase === 'draw' ? 550 : 700),
};
