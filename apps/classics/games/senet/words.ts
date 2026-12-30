// What the page says: what just happened and what to do now, why a piece stays
// where it is, and what the marked houses do.
import { nameOf, raceStatus, tell, type News } from '../../kit/engines/race/words.ts';
import type { Sent, State, Went } from '../../kit/engines/race/track.ts';
import type { RaceProps } from '../../kit/engines/race/view.tsx';
import { BEAUTY, LAST, OFF, paired, plan, REBIRTH, WATER, type O } from './board.ts';

/** The marked houses: their names, and what they do. */
export const HOUSES: Record<number, readonly [name: string, does: string]> = {
  [REBIRTH]: ['House of Rebirth', 'pieces from the water come back here'],
  [BEAUTY]: ['House of Beauty', 'every piece has to stop here'],
  [WATER]: ['House of Water', 'whoever falls in goes back to square 15'],
  28: ['House of the Three Truths', 'a 3 takes a piece off from here'],
  29: ['House of Re-Atum', 'a 2 takes a piece off from here'],
  [LAST]: ['House of Horus', 'a 1 takes a piece off from here'],
};

/** Why a piece of the seat to play, on `from`, cannot go `by` squares; back, if that is less than 0. */
export function whyNot({ steps, turn, o }: State<O>, from: number, by: number): string {
  const rivals = steps[1 - turn]!;
  const to = from + by;
  if (from >= BEAUTY && by < 0) return 'From the House of Beauty on, no piece goes back';
  if (from > BEAUTY) return `It needs a ${OFF - from} to go off`;
  if (from < BEAUTY && to > BEAUTY) return 'It has to stop at the House of Beauty first';
  if (to < 1) return 'It would go back over the edge of the board';
  const [low, high] = [Math.min(from, to), Math.max(from, to)];
  for (let k = low + 1; k + 2 < high; k++) if ([k, k + 1, k + 2].every((one) => rivals.includes(one))) return 'Three in a row are a wall: you cannot pass';
  if (steps[turn]!.includes(to)) return 'Your own piece is in the way';
  if (to >= BEAUTY) return 'That house is taken, and nobody is swapped out of it';
  return o.swap && paired(rivals, to) ? 'Two side by side are safe: you cannot swap with them' : 'That square is taken';
}

/** What a tap on a square where nothing can be done is answered with; null for nothing to say. */
export function answer({ game, yourTurn, moves }: Pick<RaceProps, 'game' | 'yourTurn' | 'moves'>, square: number): string | null {
  const own = game.steps[game.turn]!.includes(square);
  if (yourTurn && own) return game.rolling ? 'Roll the sticks first' : whyNot(game, square, (moves?.[0]?.by ?? 1) < 0 ? -game.left[0]! : game.left[0]!);
  if (yourTurn && game.steps[1 - game.turn]!.includes(square)) return `You move the ${game.turn ? 'spools' : 'cones'}`;
  const house = HOUSES[square];
  return house ? `${house[0]}: ${house[1]}` : null;
}

/** What the last move did, if it was more than a walk. */
function newsOf(props: Pick<RaceProps, 'game' | 'seats' | 'last'>): News | null {
  const { game, last } = props;
  for (const { kind, data } of last?.notes ?? []) {
    const { seat } = (data ?? {}) as { seat: number };
    if (kind === 'pass') return { seat, text: `${nameOf(props, seat)} rolled ${plan(game.o as O).dice.read(game.faces)[0]}: no move.` };
    if (kind === 'capture') {
      const by = 1 - (data as Sent).seat, whom = nameOf(props, (data as Sent).seat);
      return { seat: by, text: `${nameOf(props, by)} swapped with ${whom === 'You' ? 'you' : whom}.` };
    }
    if (kind === 'move') {
      const { carried, trail } = data as Went;
      if (carried !== undefined) return { seat, text: `${nameOf(props, seat)} fell into the water.` };
      if (trail.at(-1) === OFF) return { seat, text: `${nameOf(props, seat)} took a piece off.` };
    }
  }
  return null;
}

/** Above the board: what just happened, and what to do now. */
export function status(props: Pick<RaceProps, 'game' | 'seats' | 'last' | 'yourTurn' | 'moves' | 'over'>): string | null {
  if (props.over) return null;
  const news = newsOf(props);
  const by = props.moves?.[0]?.by ?? 0;
  if (props.yourTurn && by < 0) return tell(props, `No way forward, go back ${-by}`, news);
  return raceStatus(props, undefined, news);
}
