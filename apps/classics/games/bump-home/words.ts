// What the page says about the race: what just happened, what a roll is for,
// and why a piece stays where it is.
import { homeOf, type Plan, type Sent, type State } from '../../kit/engines/race/track.ts';
import type { O } from './board.ts';

/** The rolls that bring a piece out. */
const outBy = (o: O): string => (o.out === 'ones' ? 'a one or six' : o.out === 'six' ? 'a six' : 'any roll');

/** Why this piece of the seat to play cannot use the roll. */
export function whyNot(course: Plan, at: State<O>, piece: number): string {
  const step = at.steps[at.turn]![piece]!;
  const by = at.left[0]!, left = homeOf(course, at.turn) - step;
  if (!left) return 'That piece is home';
  if (step === 0) return course.enter!(by) ? 'Your own piece is on your start' : `It takes ${outBy(at.o)} to come out`;
  if (by > left) return `Too far: home is ${left} ${left === 1 ? 'step' : 'steps'} away`;
  return at.steps[at.turn]!.includes(step + by) ? 'Your own piece is there' : 'Your own piece is at the foot of that slide';
}

/** Whom the last move bumped. `names` are the players, and "You" for whoever reads it. */
export function bumpNews(by: number, hits: readonly Sent[], names: readonly string[]): string {
  return hits.map(({ seat, to }) => `${names[by]} ${to ? 'swapped with' : 'bumped'} ${names[seat] === 'You' ? 'you' : names[seat]}. `).join('');
}

/** Why the turn of someone who could not move is over: null when it is plain to see. */
export const stuck = (course: Plan, at: State<O>, seat: number, you: boolean): string | null =>
  at.o.out !== 'any' && at.steps[seat]!.every((step) => step === 0 || step === homeOf(course, seat)) ? `${you ? 'need' : 'needs'} ${outBy(at.o)}` : null;
