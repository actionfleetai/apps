// Why a step that looks possible is not. The rules say it when they refuse a
// move, and the page as soon as somebody taps where a runner cannot go.
import { fieldOf, other } from './field.ts';
import type { Move, State } from './rules.ts';

/** `list` is every legal move of the side whose turn it is. */
export function why(state: State, { from, to }: Move, list: Move[]): string {
  const { o, at, taken, turn } = state;
  const { grid, hedges, box, flag, half } = fieldOf(o);
  const runner = at.indexOf(from);
  if (runner < 0 || (runner < o.runners ? 0 : 1) !== turn) return 'Move one of your own runners.';
  if (box[turn][list[0]!.from] && taken[other(turn)] !== at.indexOf(list[0]!.from) && list.every((one) => box[turn][one.from])) return 'First leave the box round your flag.';
  const back = state.step[turn];
  if (back?.to === from && back.from === to) return 'That runner may not step straight back.';
  const [across, down] = [Math.abs(grid.col(to) - grid.col(from)), Math.abs(grid.row(to) - grid.row(from))];
  if (Math.max(across, down) > 1) return o.sprint ? 'Too far: a sprint is two squares in a line, on your own half.' : 'Too far: a runner goes one step at a time.';
  if (hedges.includes(to)) return 'Something grows there: go round it.';
  if (across && down && o.steps === 'straight') return 'No steps from corner to corner in this game.';
  if (to === flag[other(turn)] && taken[other(turn)] >= 0) return 'That stand is empty: nobody waits there.';
  if (at.includes(to) && half[to] !== turn) return 'You can only tag on your own half.';
  if (box[turn][to]) return 'Keep out of the box round your own flag.';
  return 'That runner cannot go there.';
}
