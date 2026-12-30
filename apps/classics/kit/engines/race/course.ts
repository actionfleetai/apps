// What may be done in a race, and what comes of it. Only the throw itself has
// chance in it, and it is not here: so the computer player can try things out.
import { type PlayCtx, type Result, type Specs, type Values } from '../../rules/index.ts';
import { allHome, handOf, homeOf, placeOf, type Move, type Plan, type Sent, type State, type Went } from './track.ts';

type At<O extends Specs, X> = State<Values<O>, X>;

/** What a game hands in. Everything after `plan` can be left out. */
export interface Race<O extends Specs = any, X = any> {
  options: O;
  check?(options: Values<O>): string | null;
  seats: readonly [number, number] | ((options: Values<O>) => readonly [number, number]);
  sides?(options: Values<O>, seats: number): number[];
  /** Everything that is a value. The same options must give the same plan. */
  plan(options: Values<O>, seats: number): Plan;
  /** Why it is over, when a side has all its pieces home. */
  won?: string;
  /** What only this game keeps in the state, as `at.x`. */
  extra?(options: Values<O>, seats: number, ctx: PlayCtx): X;

  /** The steps a piece goes over, the last being where it lands; null if it cannot. `usual` is what the engine would say. */
  trail?(at: At<O, X>, seat: number, step: number, by: number, usual: number[] | null): number[] | null;
  /** Something else stops this move. */
  bars?(at: At<O, X>, seat: number, from: number, trail: number[]): boolean;
  /** Where a piece that lands here is carried: a ladder, a slide, the house of water. */
  carry?(at: At<O, X>, seat: number, step: number): number;
  /** Where a piece that was hit goes, as a step of its own path. Back to the start, if left out. `from` is where the hitter came from. */
  sent?(at: At<O, X>, seat: number, step: number, from: number): number;
  /** The last word on the moves: which must be played, or what else there is. `reach` lists the moves by another number. */
  choose?(at: At<O, X>, seat: number, moves: Move[], reach: (by: number) => Move[]): Move[];
  /** After a piece has moved: what else happens. May change `at`, and `note` it. */
  after?(at: At<O, X>, went: Went, hits: Sent[], note: Note): void;
  /** Too many throws in a row have lost the turn, by `burn`: what else that costs. May change `at`, and `note` it. */
  burnt?(at: At<O, X>, note: Note): void;

  /** For the computer player: what else is good for a seat, in hundredths of a step. `level` is how well it plays, 1 to 3. */
  likes?(at: At<O, X>, seat: number, level: number): number;
  /**
   * For the computer player: what a piece on this step stands to lose before its next move, in
   * hundredths of a step, when being hit is not simply the way back to the start. `chance[n]`
   * is how often, in a thousand, a throw moves a piece by n.
   */
  risk?(at: At<O, X>, seat: number, step: number, chance: readonly number[]): number;
}
export type Note = (kind: string, data?: unknown) => void;
const silent: Note = () => {};

// The plan of the game at hand. A search asks for it thousands of times.
let known: { race: Race; o: unknown; seats: number; plan: Plan } | null = null;
export function planOf(race: Race, at: State): Plan {
  if (known?.race !== race || known.o !== at.o || known.seats !== at.seats) known = { race, o: at.o, seats: at.seats, plan: race.plan(at.o, at.seats) };
  return known.plan;
}

/** The pieces on a place. */
export function standing(plan: Plan, at: State, place: number): { seat: number; piece: number }[] {
  const found: { seat: number; piece: number }[] = [];
  for (let seat = 0; seat < at.seats; seat++) {
    const steps = at.steps[seat]!;
    for (let piece = 0; piece < steps.length; piece++) if (placeOf(plan, seat, steps[piece]!) === place) found.push({ seat, piece });
  }
  return found;
}

function usualTrail(plan: Plan, seat: number, step: number, by: number): number[] | null {
  const home = homeOf(plan, seat);
  if (step === home || !by) return null;
  if (step === 0 && plan.enter) return plan.enter(by) ? [1] : null;
  if (by < 0) return step + by >= 1 ? Array.from({ length: -by }, (_, k) => step - 1 - k) : null;
  const over = step + by - home;
  const ahead = Array.from({ length: Math.min(by, home - step) }, (_, k) => step + 1 + k);
  if (over <= 0 || plan.finish === 'over') return ahead;
  return plan.finish === 'bounce' && over < home ? [...ahead, ...Array.from({ length: over }, (_, k) => home - 1 - k)] : null;
}

/** Where a move leads and whom it hits, or null when it cannot be made. */
export function reach(race: Race, at: State, seat: number, piece: number, by: number): { trail: number[]; end: number; hits: { seat: number; piece: number }[] } | null {
  const plan = planOf(race, at);
  const from = at.steps[seat]![piece]!;
  if (from === homeOf(plan, seat)) return null;
  const usual = usualTrail(plan, seat, from, by);
  const trail = race.trail ? race.trail(at, seat, from, by, usual) : usual;
  if (!trail?.length || race.bars?.(at, seat, from, trail)) return null;
  const landed = trail[trail.length - 1]!;
  const end = race.carry?.(at, seat, landed) ?? landed;
  const rival = (one: { seat: number }) => at.sides[one.seat] !== at.sides[seat];
  const { blocks = 'none' } = plan;

  if (blocks === 'wall' || blocks === 'bridge') {
    for (const step of trail) {
      const place = placeOf(plan, seat, step);
      if (place < 0 || (blocks === 'bridge' && from === 0)) continue;
      const there = standing(plan, at, place);
      if (blocks === 'wall' ? there.filter(rival).some((one, n, all) => all.findIndex((other) => at.sides[other.seat] === at.sides[one.seat]) !== n) : there.length > 1 && there.every((one) => one.seat === there[0]!.seat)) return null;
    }
  }
  const place = placeOf(plan, seat, end);
  if (place < 0) return { trail, end, hits: [] };
  const there = standing(plan, at, place).filter((one) => one.seat !== seat || one.piece !== piece);
  const rivals = there.filter(rival);
  // Whoever comes in at a full start sends a rival away from it.
  if (blocks === 'bridge' && there.length > 1) return from === 0 && rivals.length ? { trail, end, hits: rivals.slice(-1) } : null;
  if (rivals.length < there.length && !plan.share) return null;
  if (plan.hits === false || !rivals.length) return { trail, end, hits: [] };
  if (plan.safe?.includes(place)) return plan.share ? { trail, end, hits: [] } : null;
  if (blocks !== 'none' && rivals.some((one, n) => rivals.findIndex((other) => at.sides[other.seat] === at.sides[one.seat]) !== n)) return null;
  return { trail, end, hits: rivals };
}

/** Every legal move of the seat to play. */
export function legal(race: Race, at: State): Move[] {
  if (at.rolling) return [{ roll: true }];
  const plan = planOf(race, at);
  const seat = handOf(plan, at);
  const steps = at.steps[seat]!;
  const movesBy = (by: number, which: (step: number) => boolean = () => true): Move[] =>
    steps.flatMap((step, piece) => {
      const found = which(step) && steps.indexOf(step) === piece ? reach(race, at, seat, piece, by) : null;
      return found ? [{ piece, by, to: found.end }] : [];
    });
  const numbers = at.extra.length ? at.extra.slice(0, 1) : [...new Set(at.left)];
  let moves = numbers.flatMap((by) => movesBy(by));
  if (plan.enterBySum && !at.extra.length && at.left.length > 1) {
    const sum = at.left.reduce((all, one) => all + one, 0);
    if (plan.enter?.(sum)) moves.push(...movesBy(sum, (step) => step === 0));
  }
  if (race.choose) moves = race.choose(at, seat, moves, movesBy);
  return moves.length ? moves : [{ pass: true }];
}

export function overOf(race: Race, at: State): Result | null {
  const plan = planOf(race, at);
  const scores = at.steps.map((steps, seat) => steps.filter((step) => step === homeOf(plan, seat)).length);
  const side = at.sides.find((one) => at.sides.every((other, seat) => other !== one || allHome(plan, at, seat)));
  const winners = (one: number) => at.sides.flatMap((other, seat) => (other === one ? [seat] : []));
  if (side !== undefined) return { winners: winners(side), reason: race.won ?? 'All pieces home', scores };
  const limit = plan.limit ?? 4000;
  if (at.count < limit) return null;
  const gone = at.sides.map((one) => at.steps.reduce((sum, steps, seat) => (at.sides[seat] === one ? sum + steps.reduce((all, step) => all + Math.min(step, homeOf(plan, seat)), 0) : sum), 0));
  const most = Math.max(...gone);
  return { winners: gone.flatMap((one, seat) => (one === most ? [seat] : [])), reason: `Furthest after ${limit} moves`, scores };
}

/** Another throw, or the next seat's. */
function endTurn(at: State): void {
  at.left = [];
  at.extra = [];
  if (!at.again) {
    at.turn = (at.turn + 1) % at.seats;
    at.run = 0;
  }
  at.again = false;
  at.rolling = true;
}
function pass(at: State): void {
  if (at.extra.length) at.extra.shift();
  else at.left = [];
}

/** Goes on to the next thing that somebody has to do. */
function goOn(race: Race, at: State, note: Note): void {
  for (;;) {
    if (overOf(race, at)) return;
    if (!at.left.length && !at.extra.length) return endTurn(at);
    const auto = at.o.auto ?? 'pass';
    const moves = legal(race, at);
    if (moves[0]!.pass) {
      if (auto === 'none') return;
      note('pass', { seat: at.turn });
      pass(at);
    } else if (auto === 'all' && moves.length === 1) carryOut(race, at, moves[0]!, note);
    else return;
  }
}

/** The throw that lies there is this seat's to play. */
export function thrown(race: Race, at: State, faces: number[], note: Note = silent): void {
  const plan = planOf(race, at);
  const pips = plan.dice.read(faces);
  at.faces = faces;
  at.by = at.turn;
  at.rolls++;
  at.count++;
  at.went = 0;
  at.rolling = false;
  at.again = plan.again?.(pips) ?? false;
  at.run = at.again ? at.run + 1 : 0;
  at.left = pips.filter((n) => n !== 0);
  note('roll', { seat: at.turn, pips });
  if (plan.burn && at.run >= plan.burn) {
    note('bust', { seat: at.turn });
    race.burnt?.(at, note);
    at.again = false;
    return endTurn(at);
  }
  if (!at.left.length) note('pass', { seat: at.turn });
  goOn(race, at, note);
}

function carryOut(race: Race, at: State, move: Move, note: Note): void {
  const plan = planOf(race, at);
  const seat = handOf(plan, at);
  const piece = move.piece!, by = move.by!;
  const from = at.steps[seat]![piece]!;
  const { trail, end, hits } = reach(race, at, seat, piece, by)!;
  const went: Went = { seat, piece, from, trail, ...(end !== trail[trail.length - 1] && { carried: end }) };
  note('move', went);
  at.steps[seat]![piece] = end;
  at.went += trail.length;
  const sent = hits.map((hit): Sent => {
    const step = at.steps[hit.seat]![hit.piece]!;
    return { ...hit, from: step, to: race.sent?.(at, hit.seat, step, from) ?? 0 };
  });
  for (const one of sent) {
    at.steps[one.seat]![one.piece] = one.to;
    note('capture', one);
  }
  at.took[at.turn]! += sent.length;

  const used = at.left.indexOf(Math.abs(by));
  if (at.extra.length) at.extra.shift();
  else if (used < 0 || plan.use === 'one') at.left = [];
  else at.left.splice(used, 1);
  const { prize = {} } = plan;
  if (sent.length && prize.roll) at.again = true;
  if (sent.length && prize.steps) at.extra.push(prize.steps);
  if (end === homeOf(plan, seat)) {
    note('score', { seat, piece });
    if (prize.home) at.extra.push(prize.home);
  }
  if (plan.more?.includes(placeOf(plan, seat, end))) {
    note('chime', { seat, piece });
    at.again = true;
  }
  race.after?.(at, went, sent, note);
}

/** Plays a legal move that is not a throw. */
export function act(race: Race, at: State, move: Move, note: Note = silent): void {
  at.count++;
  at.went = 0;
  if (move.pass) {
    note('pass', { seat: at.turn });
    pass(at);
  } else carryOut(race, at, move, note);
  goOn(race, at, note);
}

/** A copy to try things on. */
export const cloneOf = (at: State): State => ({ ...at, steps: at.steps.map((one) => [...one]), left: [...at.left], extra: [...at.extra], took: [...at.took], x: at.x === null ? null : JSON.parse(JSON.stringify(at.x)) });
