// What the last roll or the last choice did, in a number and a few words.
import { counts, sum } from '../../kit/engines/dice/rules.ts';
import type { State } from './rules.ts';

export interface Told {
  kind: 'fell' | 'open' | 'safe' | 'none';
  /** '' when no one number is true for whoever reads it: then the words stand alone. */
  number: string;
  /** Rolled, and never counted: the number is crossed out. */
  gone?: boolean;
  words: string;
}

const names = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]!);

export function tell({ o, dice, thrown, turns: { pot }, won, fell, banked }: State, seats: readonly { name: string; you: boolean }[]): Told {
  // Several players on one device all go by their names.
  const one = seats.filter((each) => each.you).length === 1;
  const mine = (n: number) => one && seats[n]!.you;
  const who = (list: number[]) =>
    list.length < 3 ? names(list.map((n) => (mine(n) ? 'You' : seats[n]!.name)))
    : list.length === seats.length ? 'Everyone'
    : list.some(mine) ? `You and ${list.length - 1} others`
    : `${list.length} players`;
  const together = o.mode === 'together';
  if (fell) {
    const ones = counts(dice)[1]!;
    if (o.mode === 'hog') {
      const rolled = `${who(fell.seats)} rolled ${ones > 1 ? `${ones} ones` : 'a one'}: no points`;
      // There was no pot to lose: what the ones took is what the other dice made.
      const others = sum(dice) - ones;
      return others ? { kind: 'fell', number: `${others}`, gone: true, words: `${rolled} for the other ${others}` } : { kind: 'fell', number: '0', words: rolled };
    }
    const what = together ? (ones > 1 ? 'Two ones' : 'A one') : `${who(fell.seats)} rolled ${ones > 1 ? 'two ones' : 'a one'}`;
    // Two ones can take something from some, and nothing from those who had nothing.
    const hit = fell.seats.flatMap((seat, k) => (fell.lost[k]! > 0 ? [{ seat, lost: fell.lost[k]! }] : []));
    if (!hit.length) return { kind: 'fell', number: '0', words: `${what}, but there was nothing to lose` };
    const own = !together || !one ? hit.every(({ lost }) => lost === hit[0]!.lost) && hit[0] : hit.find(({ seat }) => mine(seat));
    return { kind: 'fell', number: own ? `−${own.lost}` : '', words: `${what}${together ? `. ${who(hit.map(({ seat }) => seat))}` : ' and'} lost ${fell.all ? 'everything' : hit[0]!.lost}` };
  }
  const safe = banked ? `${who(banked.seats)} ${together ? 'sat down with' : o.mode === 'hog' ? 'rolled' : 'banked'} ${banked.points}` : '';
  if (pot) return { kind: 'open', number: `${pot}`, words: safe || (won.length > 1 ? `${won.length > 9 ? '… + ' : ''}${won.slice(-9).join(' + ')}` : 'not banked yet') };
  if (banked) return { kind: 'safe', number: `+${banked.points}`, words: safe };
  return { kind: 'none', number: '', words: thrown ? '' : `First to ${o.target}` };
}
