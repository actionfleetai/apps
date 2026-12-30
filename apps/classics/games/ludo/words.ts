// What the page says about a throw: what it did, what to do now, and why a
// piece stays where it is.
import { handOf, type Plan, type Sent, type State } from '../../kit/engines/race/track.ts';
import type { RaceProps } from '../../kit/engines/race/view.tsx';
import { nameOf, raceStatus, tell } from '../../kit/engines/race/words.ts';
import { HOME, mustHit, plan, TURN, type O } from './board.ts';

/** The throws that bring a piece out. */
export const outBy = (o: O): string => (o.dice === 'cowries' ? 'a 6, 10 or 25' : o.out === 'ones' ? 'a one or a six' : `a ${o.out}`);

/** Why this piece of whoever plays cannot move. `free` are the steps, on its path, of the pieces that can. */
export function whyNot(course: Plan, at: State<O>, piece: number, free: number[]): string {
  const hand = handOf(course, at);
  const step = at.steps[hand]![piece]!;
  const numbers = at.extra.length ? at.extra.slice(0, 1) : at.left;
  if (step === HOME) return 'That piece is home';
  if (step === 0) {
    if (at.extra.length) return 'Steps you win are for pieces on the board';
    const sum = numbers.reduce((all, one) => all + one, 0);
    if (!numbers.some((n) => course.enter!(n)) && !(course.enterBySum && course.enter!(sum))) return `It takes ${outBy(at.o)} to bring a piece out`;
    return 'Two together block your start square';
  }
  if (at.o.out === 'five' && free.length && free.every((one) => one === 0)) return 'A five has to bring a piece out';
  const left = HOME - step;
  const round = step <= TURN && mustHit(at, hand);
  if (course.finish === 'exact' && !round && numbers.every((n) => n > left)) return left === 1 ? 'Too far: home is one step away' : `Too far: home is ${left} steps away`;
  const pair = (one: number) => at.steps[hand]!.filter((other) => other === one).length > 1;
  if (at.o.blocks === 'bridge' && at.again && at.left.length === 2 && !pair(step) && free.length && free.every(pair)) return 'A double has to open a bridge';
  return 'Two together bar the way';
}

/** Above the board: whom the last move sent back, or why nothing moved, and what to do now. */
export function status(props: Pick<RaceProps, 'game' | 'seats' | 'last' | 'yourTurn' | 'moves'>): string | null {
  const { game, last, moves } = props;
  const o = game.o as O;
  const notes = last?.notes ?? [];
  const sent = new Set(notes.flatMap(({ kind, data }) => (kind === 'capture' ? [nameOf(props, (data as Sent).seat)] : [])));
  const news = sent.size ? { seat: last!.seat, text: `${notes.some(({ kind }) => kind === 'bust') ? 'A third double' : nameOf(props, last!.seat)} sent ${[...sent].map((name) => (name === 'You' ? 'you' : name)).join(' and ')} back.` } : null;
  const own = moves?.filter(({ piece }) => piece !== undefined) ?? [];
  if (own.length) {
    const steps = game.steps[handOf(plan(o, game.seats), game)]!;
    const by = [...new Set(own.map((move) => move.by))].join(' or ');
    return tell(props, own.every(({ piece }) => steps[piece!] === 0) ? 'Bring a piece out' : !game.extra.length ? `Move ${by}` : news ? `Move ${by} more` : `Move the ${by} steps won`, news);
  }
  const waits = (step: number) => step === 0 || step === HOME;
  return raceStatus(props, (seat, you) => (game.steps[seat]!.includes(0) && game.steps[seat]!.every(waits) && o.out !== 'any' ? `need${you ? '' : 's'} ${outBy(o)}` : null), news);
}
