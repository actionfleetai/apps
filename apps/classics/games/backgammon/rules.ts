// Backgammon. The race engine rolls, moves, hits and passes. Here is what is
// special to it: the bar, bearing off, playing both dice if that can be done,
// and a match of several games with its doubling cube.
import { thrown } from '../../kit/engines/race/course.ts';
import { cast, raceGame, TUMBLE_MS, type Race, type Sent, type Went } from '../../kit/engines/race/rules.ts';
import { defineGame, refuse, type PlayCtx } from '../../kit/rules/index.ts';
import { BAR, HOME, mayDouble, OFF, options, plan, pointName, spotOf, type Ending, type Match, type Move, type State } from './board.ts';
import { answer, offers, think } from './mind.ts';
import { hop, reach, sideOf } from './position.ts';

export type { Move, State } from './board.ts';

const race: Race<typeof options, Match> = {
  options, plan, seats: [2, 2],
  extra: () => ({ score: [0, 0], cube: 1, owner: -1, offered: false, crawford: 'later', end: null, hops: [], before: [] }),
  // Bearing off waits until all are home. A roll that is too large takes the checker furthest back.
  trail(at, seat, step, by, usual) {
    if (step + by < OFF) return usual;
    const steps = at.steps[seat]!;
    return steps.every((one) => one >= HOME && (step + by === OFF || one >= step)) ? usual : null;
  },
  choose(at, seat, moves) {
    const steps = at.steps[seat]!;
    const free = steps.includes(BAR) ? moves.filter((move) => steps[move.piece!] === BAR) : moves;
    if (free.length < 2 || at.left.length < 2) return free;
    // Only what lets the most of the dice be played; if that is one of two, the larger.
    const mine = sideOf(steps), theirs = sideOf(at.steps[1 - seat]!);
    const rest = (by: number) => at.left.filter((_, n) => n !== at.left.indexOf(by));
    // With the last checker off the game is won, and no die is owed any more.
    const last = steps.filter((step) => step < OFF).length === 1;
    const far = free.map((move) => (last && move.to === OFF ? at.left.length - 1 : reach(...hop(mine, theirs, { from: steps[move.piece!]!, by: move.by! }), rest(move.by!))));
    const most = Math.max(...far);
    const good = free.filter((_, n) => far[n] === most);
    const large = most ? 0 : Math.max(...good.map((move) => move.by!));
    return good.filter((move) => move.by! >= large);
  },
};
const base = raceGame(race);

/** What the engine says of steps, the page hears of places: its board follows checkers by them. */
function telling(at: State, ctx: PlayCtx): PlayCtx {
  return {
    ...ctx,
    note(kind, data) {
      if (kind === 'roll') {
        at.x.before = at.x.hops;
        at.x.hops = [];
      }
      if (kind === 'move') {
        const { seat, from, trail } = data as Went;
        const gone = { from: spotOf(seat, from), to: spotOf(seat, trail[trail.length - 1]!) };
        at.x.hops.push(gone);
        ctx.note(kind, gone);
      } else if (kind === 'capture') {
        const { seat, from } = data as Sent;
        ctx.note(kind, { from: spotOf(seat, from), to: spotOf(seat, BAR) });
      } else if (kind !== 'score') ctx.note(kind, data);
    },
  };
}

/** Each side rolls one die, and the higher one starts with both. A tie is rolled again. */
function begin(at: State, ctx: PlayCtx): void {
  let dice = cast(plan(at.o).dice, ctx.rng);
  while (dice[0] === dice[1]) dice = cast(plan(at.o).dice, ctx.rng);
  at.turn = dice[0]! > dice[1]! ? 0 : 1;
  const { note } = telling(at, ctx);
  thrown(race, at, dice, note);
}

function nextGame(at: State, ctx: PlayCtx): void {
  const { score, crawford } = at.x;
  const short = at.o.cube && at.o.crawford && score.includes(at.o.points - 1);
  Object.assign(at, base.setup(at.o, at.seats, ctx));
  at.x.score = score;
  at.x.crawford = crawford !== 'later' ? 'past' : short ? 'now' : 'later';
  begin(at, ctx);
}

function finish(at: State, seat: number, how: Ending['how']): void {
  const { cube } = at.x;
  at.x.end = { seat, how, points: cube * (how === 'backgammon' ? 3 : how === 'gammon' ? 2 : 1) };
  at.x.score[seat]! += at.x.end.points;
  at.x.offered = false;
}
/** A game that was played out: what it is worth by where the loser's checkers are. */
function howWon(at: State, winner: number): Ending['how'] {
  const steps = at.steps[1 - winner]!;
  if (at.steps[winner]!.some((step) => step < OFF)) return 'limit';
  if (steps.includes(OFF) || (at.o.jacoby && at.x.cube === 1)) return 'game';
  // On the bar, or in the winner's home board.
  return steps.some((step) => step <= OFF - HOME) ? 'backgammon' : 'gammon';
}

/** After a move: the game may be over, or the next dice roll by themselves. */
function goOn(at: State, ctx: PlayCtx): void {
  for (;;) {
    const done = base.over(at);
    if (done) {
      // Level when it was stopped: it goes to whoever would roll next.
      const winner = done.winners.length === 1 ? done.winners[0]! : at.turn;
      return finish(at, winner, howWon(at, winner));
    }
    if (!at.o.roll || !at.rolling || mayDouble(at)) return;
    base.play(at, at.turn, { roll: true }, ctx);
  }
}

const REASON: Record<Ending['how'], string> = {
  game: 'All checkers borne off', gammon: 'Won with a gammon', backgammon: 'Won with a backgammon', drop: 'The double was refused', limit: 'Furthest after 4000 moves',
};

export const game = defineGame<typeof options, State, Move>({
  ...base,
  check: (o) => (o.jacoby && !o.cube ? 'The Jacoby rule needs the doubling cube.' : o.jacoby && o.points > 1 ? 'The Jacoby rule is for a single game: in a match every gammon counts.' : null),
  setup(o, seats, ctx) {
    const at = base.setup(o, seats, ctx);
    begin(at, ctx);
    return at;
  },
  turn: ({ turn, x }) => [x.end ? x.end.seat : x.offered ? 1 - turn : turn],
  moves(at, seat) {
    if (at.x.end) return [{ next: true }];
    if (at.x.offered) return [{ take: true }, { drop: true }];
    const moves: Move[] = base.moves(at, seat)!;
    return mayDouble(at) ? [...moves, { double: true }] : moves;
  },
  play(at, seat, move, ctx) {
    const { x } = at;
    if (x.end) return move.next ? nextGame(at, ctx) : refuse('next', 'This game is over.');
    if (x.offered) {
      if (move.drop) {
        ctx.note('drop', { seat });
        return finish(at, at.turn, 'drop');
      }
      if (!move.take) return refuse('double', 'Take the double, or give up the game.');
      x.offered = false;
      x.cube *= 2;
      x.owner = seat;
      ctx.note('take', { seat });
    } else if (move.double) {
      if (!mayDouble(at)) return refuse('double', 'You cannot double now.');
      x.offered = true;
      ctx.note('double', { seat });
      return;
    } else {
      const said = base.play(at, seat, move, telling(at, ctx));
      if (said) return said;
    }
    goOn(at, telling(at, ctx));
  },
  over({ o, x }) {
    if (!x.end || Math.max(...x.score) < o.points) return null;
    return { winners: [x.end.seat], reason: REASON[x.end.how], scores: [...x.score] };
  },
  bot(at, { seat, level, rng, moves }) {
    if (at.x.end) return { next: true };
    if (at.x.offered) return answer(at, seat, level) ? { take: true } : { drop: true };
    if (at.rolling) return mayDouble(at) && offers(at, level) ? { double: true } : { roll: true };
    return think(at, moves as Move[], level, rng);
  },
  // Long enough to see the dice, and each checker arrive.
  pace: ({ x, rolling, went, rolls }) => (x.end ? 4200 : x.offered ? 1600 : rolling ? (rolls ? 900 : 700) : went ? 750 : TUMBLE_MS + 600),
  say(at, seat, move) {
    if (move.double) return `Doubles to ${at.x.cube * 2}`;
    if (move.take) return 'Takes it';
    if (move.drop) return 'Gives up the game';
    if (move.next) return 'Next game';
    if (move.piece === undefined) return base.say(at, seat, move);
    const from = at.steps[seat]![move.piece]!;
    const hit = move.to! < OFF && at.steps[1 - seat]!.includes(OFF - move.to!);
    return `${pointName(from)}/${pointName(move.to!)}${hit ? '*' : ''}`;
  },
  undo: 'solo',
  clock: true,
});
