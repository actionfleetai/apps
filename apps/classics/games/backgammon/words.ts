// Why a tap does nothing, in a sentence. It draws nothing, so that a test can read it.
import { BAR, HOME, mayDouble, OFF, spotOf, type State } from './board.ts';

const PLACES = Array.from({ length: OFF + 1 }, (_, step) => step);

/** What to say to whoever has the move and taps `at`, with the checker at `picked` in hand or none. Null when there is nothing to explain. */
export function whyNot(game: State, at: string, picked: string | null): string | null {
  const { turn, steps, left, x, rolling } = game;
  if (x.end || x.offered || at === picked) return null;
  if (rolling) return mayDouble(game) ? 'Roll first, or double.' : 'Roll the dice first.';
  const mine = steps[turn]!, foes = steps[1 - turn]!;
  const rear = Math.min(...mine);
  const heldBy = (step: number) => (step === BAR || step >= OFF ? 0 : foes.filter((one) => one === OFF - step).length);
  const step = PLACES.find((one) => spotOf(turn, one) === at);
  const numbers = [...new Set(left)];
  const early = rear < HOME ? 'All your checkers must be home before any can go off.' : null;
  const blocked = (from: number, by: number) => {
    const to = from + by;
    return to < OFF ? heldBy(to) > 1 : rear < HOME || (to > OFF && from !== rear);
  };
  // What the dice and the place allow is still no move if it wastes a die.
  const wasted = left.length > 1 ? 'Play so that both dice are used, or else the larger one.' : null;

  if (step !== undefined && step < OFF && mine.includes(step)) {
    if (rear === BAR && step !== BAR) return 'Your checker on the bar has to come in first.';
    if (numbers.every((by) => blocked(step, by))) return `This one cannot move ${numbers.join(' or ')}.`;
    return wasted;
  }
  if (picked !== null) {
    const from = PLACES.find((one) => spotOf(turn, one) === picked);
    if (step === undefined || from === undefined || step === BAR) return null;
    if (step === OFF) return early ?? 'No die takes this one off.';
    if (heldBy(step) > 1) return 'Two or more checkers hold that point: you cannot land there.';
    if (step < from) return 'Your checkers go the other way.';
    if (!numbers.includes(step - from)) return `That is ${step - from} ${step - from === 1 ? 'step' : 'steps'} away. ${numbers.length > 1 ? 'Play one die at a time' : 'Move'}: ${numbers.join(' or ')}.`;
    return wasted;
  }
  if (step === OFF) return early;
  if (step === undefined || heldBy(step)) return `You play the ${['light', 'dark'][turn]} checkers.`;
  return null;
}
