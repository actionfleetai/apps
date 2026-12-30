// What the page of a race says above the board: what just happened, and what to
// do now. It draws nothing, so that a test can read it.
import type { RaceProps } from './view.tsx';

export const nameOf = ({ seats }: Pick<RaceProps, 'seats'>, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);

/** Something that happened, as a whole sentence, and the seat that it begins with. */
export interface News {
  seat: number;
  text: string;
}
/**
 * News, then what whoever plays has to do: "Ada has no move. Ben: roll". Where several play on
 * one device it says who, unless the news has just named them: "Ada has no move. Roll again".
 */
export function tell({ game, seats }: Pick<RaceProps, 'game' | 'seats'>, what: string, news?: News | null): string {
  const named = seats.filter((one) => one.you).length > 1 && news?.seat !== game.turn;
  const first = named ? what[0]!.toLowerCase() : what[0]!.toUpperCase();
  return `${news ? `${news.text} ` : ''}${named ? `${seats[game.turn]!.name}: ` : ''}${first}${what.slice(1)}`;
}

/**
 * What to do now, and why the last turn ended if nothing could move. `stuck` says it better than
 * "has no move", if it can: "needs a six". `news` is said instead of either, if there was more.
 */
export function raceStatus(props: Pick<RaceProps, 'game' | 'seats' | 'last' | 'yourTurn' | 'moves'>, stuck?: (seat: number, you: boolean) => string | null, news?: News | null): string | null {
  const { game, last, seats, yourTurn, moves } = props;
  for (const { kind, data } of news ? [] : (last?.notes ?? [])) {
    const { seat = 0 } = (data ?? {}) as { seat?: number };
    const you = nameOf(props, seat) === 'You';
    if (kind === 'pass') news = { seat, text: `${nameOf(props, seat)} ${stuck?.(seat, you) ?? `${you ? 'have' : 'has'} no move`}.` };
    if (kind === 'bust') news = { seat, text: `${nameOf(props, seat)} ${you ? 'lose' : 'loses'} the turn.` };
  }
  if (!yourTurn) return news?.text ?? null;
  if (game.rolling) return tell(props, game.by === game.turn && last?.seat === game.turn ? 'Roll again' : seats.filter((one) => one.you).length > 1 ? 'Roll' : 'Your turn: roll', news);
  if (moves?.[0]?.pass) return tell(props, 'Nothing can move', news);
  const numbers = game.extra.length ? game.extra.slice(0, 1) : game.left;
  return tell(props, `Move ${[...new Set(numbers)].join(' or ')}`, news);
}
