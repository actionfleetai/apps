// The hard computer player, and hints. It knows the columns and which cards are
// still to come, not their order: it looks at every run of cards that can be
// played now, and at what each leaves for whichever card is turned up next.
import { isJoker, rank, type Card, type Rng } from '../../kit/rules/index.ts';
import { pair, type Board, type Clearing } from '../../kit/engines/patience/clearing.ts';
import { STOCK, type Step } from '../../kit/engines/patience/kind.ts';
import { cardsOf } from '../../kit/engines/patience/patience.ts';

interface Run {
  /** How many cards each column still has. */
  left: number[];
  on: Card;
  /** The column of its first card; -1 for no card at all. */
  first: number;
  taken: number;
}
/** Tables looked at for the runs that can be played now, and then for each card that may come next. */
const NOW = 3000, NEXT = 120;
/** Runs that are looked at further. */
const BEST = 10;
/** Worth that makes no difference: a card is 1000. */
const NEAR = 400;

/** Every run of cards from here, each table once. */
function runs(how: Clearing, columns: Card[][], start: Run, most: number): Run[] {
  const found = [start];
  const seen = new Set<string>();
  for (let n = found.length - 1; n < found.length && found.length < most; n++) {
    const { left, on, first, taken } = found[n]!;
    for (let c = 0; c < columns.length; c++) {
      const card = left[c] ? columns[c]![left[c]! - 1]! : null;
      if (card === null || !pair(how, card, on)) continue;
      const next = [...left];
      next[c]!--;
      const key = `${next.join()}~${isJoker(card) ? 'j' : rank(card)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ left: next, on: card, first: first < 0 ? c : first, taken: taken + 1 });
    }
  }
  return found;
}
const longest = (all: Run[]): number => all.reduce((most, { taken }) => Math.max(most, taken), 0);
/** Many short columns are better than a few long ones: more cards to choose from. */
const spreadOut = ({ left }: Run): number => left.reduce((sum, n) => sum - n * n, 0);

/** With `rng` it is not sure between two that are as good as equal: else all who race would play the same round. */
export function think(board: Board, steps: Step[], rng?: Rng): Step {
  const { how, cards, pack, stock, waste } = board;
  // A column is every place with the same middle, from the one that all others lie on.
  const across = new Set(how.places.map(({ x }) => x)).size;
  const columns = Array.from({ length: across }, (_, c) => cards.filter((card, place): card is Card => card !== null && place % across === c));
  const all = runs(how, columns, { left: columns.map((column) => column.length), on: waste.at(-1)!, first: -1, taken: 0 }, NOW);
  // Of cards there are two of, one is enough to know what comes next.
  const known = new Set(pack);
  const next = cardsOf(how).filter((card) => !known.has(card));
  const kinds = new Map<number, { card: Card; many: number }>();
  for (const card of next) {
    const kind = isJoker(card) ? -1 : rank(card);
    kinds.set(kind, { card, many: (kinds.get(kind)?.many ?? 0) + 1 });
  }
  const worth = (run: Run): number => {
    const cleared = run.left.every((n) => n === 0);
    if (cleared || !stock.length) return run.taken * 1000 + (cleared ? 1e6 : 0);
    let hope = 0;
    for (const { card, many } of kinds.values()) hope += many * longest(runs(how, columns, { ...run, on: card, taken: 0 }, NEXT));
    return run.taken * 1000 + (hope * 1000) / next.length + spreadOut(run) * 12;
  };
  const best = all
    .sort((a, b) => b.taken * 20 + spreadOut(b) - a.taken * 20 - spreadOut(a))
    .slice(0, BEST)
    .map((run) => [worth(run) + (rng ? rng.below(NEAR) : 0), run] as const)
    .reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  return steps.find(({ from }) => (best.first < 0 ? from === STOCK : from < STOCK && from % across === best.first)) ?? steps[0]!;
}
