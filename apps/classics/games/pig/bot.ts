// The computer player: when to stop. Alone, points are what counts; near the
// end of a race, being first is.
import { div, type Rng } from '../../kit/rules/index.ts';
import { share, worthRolling } from '../../kit/engines/dice/chance.ts';
import { fate, MOST, type Move, type State } from './rules.ts';

/** The points at which one more roll no longer pays. It is 20 with one die. */
function stopAt(state: State, score: number): number {
  let pot = 1;
  while (pot < state.o.target && worthRolling(state.o.dice, (dice) => {
    const what = fate(state.o, dice);
    return what === 'turn' ? -pot : what === 'all' ? -pot - score : what;
  })) pot++;
  return pot;
}

/** How many dice to roll at once: for the most points, or for the best chance of `need`. */
function manyDice(need: number, only: boolean): number {
  let best = { dice: 1, worth: -1 };
  // ways[s]: how many throws without a one add up to s.
  let ways = [1];
  for (let dice = 1; dice <= MOST; dice++) {
    ways = Array.from({ length: dice * 6 + 1 }, (_, s) => [2, 3, 4, 5, 6].reduce((all, face) => all + (ways[s - face] ?? 0), 0));
    const worth = share(ways.reduce((all, one, s) => all + one * (only ? (s >= need ? 1 : 0) : Math.min(s, need)), 0) * 100_000, 6 ** dice);
    // Level, the more dice: with no real chance left, as many as there are.
    if (worth >= best.worth) best = { dice, worth };
  }
  return best.dice;
}

/** All at once, by level: how far from the best stop on the whole, how far the mood moves it, and chance. */
const MOODS = [[-16, 14, 11], [-7, 9, 13], [3, 8, 5]] as const;

/**
 * All at once, the dice are the same for everyone: only by choosing otherwise
 * can one get ahead. So each round spreads the players from careful to daring, and
 * whoever was careful is daring some rounds later.
 */
function thinkTogether(state: State, seat: number, level: 1 | 2 | 3, rng: Rng, hint: boolean): Move {
  const { o, turns, chose } = state;
  const { pot, scores, round } = turns;
  const roll = { roll: o.dice };
  const bank = { bank: true } as const;
  if (!pot) return roll;
  const mine = scores[seat]!;
  const stop = stopAt(state, mine);
  // From -100, the most careful, to 100. A hint is in no mood.
  const mood = scores.length > 1 && !hint ? div(200 * ((seat + round) % scores.length), scores.length - 1) - 100 : 0;
  const [middle, spread, chance] = MOODS[level - 1]!;
  const aim = stop + middle + div(mood * spread, 100) + rng.below(chance) - div(chance, 2);
  const best = Math.max(0, ...scores.filter((_, n) => n !== seat));
  if (level === 3) {
    // Whoever stands can sit down now too. If that wins the game for one of them, sitting down beside them loses it.
    const could = Math.max(0, ...scores.map((score, n) => (n === seat ? 0 : chose[n] === 3 ? score : score + pot)));
    if (could >= o.target && could > mine + pot) return roll;
    if (mine + pot >= o.target) return bank;
    // Behind, sitting down with the others changes nothing; ahead, it keeps the lead.
    return pot >= aim + Math.max(-8, Math.min(12, div(best - mine, 3))) ? bank : roll;
  }
  if (level === 2 && best >= o.target && best >= mine + pot) return roll;
  return mine + pot >= o.target || pot >= aim ? bank : roll;
}

export function think(state: State, seat: number, level: 1 | 2 | 3, rng: Rng, hint = false): Move {
  const { o, turns } = state;
  const { pot, scores } = turns;
  const mine = scores[seat]!;
  const others = Math.max(0, ...scores.filter((_, n) => n !== seat));
  /** Someone has enough already, and only more than theirs will do. */
  const late = others >= o.target && others >= mine + pot;
  if (o.mode === 'together') return thinkTogether(state, seat, level, rng, hint);
  if (o.mode === 'hog') {
    if (level === 1) return { roll: 1 + rng.below(3) };
    if (level === 2) return { roll: 4 + rng.below(4) };
    return { roll: late ? manyDice(others + 1 - mine, true) : manyDice(o.target - mine, o.target - others <= 26) };
  }
  const roll = { roll: o.dice };
  const bank = { bank: true } as const;
  if (!pot) return roll;
  if (level > 1 && late) return roll;
  const stop = stopAt(state, mine);
  // With a last chance for the others, to have just enough is not safe.
  const chased = o.chase && turns.first < 0 && scores.length > 1;
  if (mine + pot >= o.target) return level === 3 && chased && pot < stop && mine + pot - others < stop + 5 ? roll : bank;
  if (level === 1) return pot >= 4 + rng.below(7) ? bank : roll;
  if (level === 2) return pot >= stop - 9 + rng.below(14) ? bank : roll;
  // Near the end go for it. In front, with all of it to lose to two ones, only when the others are close too.
  const ahead = o.dice === 2 && !o.big && mine > others;
  const near = ahead ? 2 * mine + others >= 3 * o.target - 110 : Math.max(mine, others) >= o.target - (o.big ? 40 : 29);
  if (scores.length > 1 && !chased && near) return roll;
  // Keep pace with whoever leads.
  return pot >= stop + 1 + div(others - mine, 8) ? bank : roll;
}
