// The words as tags. Four that belong together are tied on a cord of their own.
// Which are picked, and how the tags lie, is the player's own.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Group, Move, Seen, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

const KINDS = ['first', 'second', 'third', 'fourth'];
const NUMBER = ['No', 'One', 'Two', 'Three', 'Four'];

/** About how wide a word is, in letters of a common width: it is written smaller to fit its tag. */
const WIDTH: Record<string, number> = { i: 0.46, j: 0.5, l: 0.46, f: 0.62, r: 0.68, t: 0.64, m: 1.55, w: 1.4 };
const lengthOf = (word: string) => Math.round([...word].reduce((sum, letter) => sum + (WIDTH[letter] ?? 1), 0.25) * 10) / 10;
/** Always the same piece of wood for a word. */
const pieceOf = (word: string, of: number) => (word.charCodeAt(0) + word.charCodeAt(word.length - 1) * 3 + word.length) % of + 1;
const mistakes = (n: number) => `${n} ${n === 1 ? 'mistake' : 'mistakes'}`;
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((word) => b.includes(word));

function Tied({ group, kind }: { group: Group; kind: string }) {
  const words = [...group.words].sort();
  return (
    <section class={`tied ${kind}`} aria-label={`${group.name}: ${words.join(', ')}${kind === 'missed' ? '. Not found' : ''}`}>
      <h3>{group.name}</h3>
      <i class="cord" />
      <div class="hung" aria-hidden="true">
        {words.map((word, n) => (
          <span key={word} class="low" data-fly={word} style={{ '--len': lengthOf(word), '--at': n }}>
            <Part name={`tied-${pieceOf(word, 2)}`} />
            <b>{word}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

/** What just happened on the board, or what to do. */
interface News {
  text: string;
  words?: string[];
  kind: 'right' | 'wrong' | 'hint';
}

function View({ game, seat, seats, yourTurn, play, over, hint, last, table }: Props) {
  const kit = useKit();
  const { size, left, found, rest, tries, limit } = game.board;
  const [order, setOrder] = useState(left);
  const [picked, setPicked] = useState<string[]>([]);
  const [news, setNews] = useState<News | null>(null);
  const [asking, setAsking] = useState(false);
  const [shown, setShown] = useState<string[]>([]);

  // A new game, and what is on this board now. The counts tell what a move did,
  // since in a race the last move may be somebody else's.
  const was = useRef({ round: table.round, found: found.length, tries: tries.length });
  useEffect(() => {
    const before = was.current;
    was.current = { round: table.round, found: found.length, tries: tries.length };
    setShown([]);
    if (before.round !== table.round) {
      setOrder(left);
      setPicked([]);
      setAsking(false);
      return setNews(null);
    }
    // Others at the same board are named.
    const by = game.shared && last && last.seat !== seat && last.seat >= 0 && seats.length > 1 ? `${seats[last.seat]!.name}: ` : '';
    if (tries.length > before.tries) {
      const { words, away } = tries.at(-1)!;
      setNews({ text: `${by}${away ? 'One away' : away === false ? 'Not a group' : 'No'}`, words, kind: 'wrong' });
    } else if (found.length > before.found) {
      setNews({ text: `${by}Yes: ${found.at(-1)!.name}`, kind: 'right' });
      setPicked((now) => {
        // The last words are a group by themselves: one press is enough.
        const open = now.filter((word) => left.includes(word));
        return left.length === size ? left : open;
      });
    }
  }, [table.round, tries.length, found.length]);
  useEffect(() => {
    if (!hint?.words) return;
    const count = Math.min(size, shown.length ? shown.length + 1 : 2);
    setShown(hint.words.slice(0, count));
    setNews({ text: `${NUMBER[count]} that belong together`, kind: 'hint' });
  }, [hint]);

  const tags = order.filter((word) => left.includes(word));
  // For the moment between a new game and the effect above.
  const words = tags.length === left.length ? tags : left;
  const chosen = picked.filter((word) => left.includes(word));
  const full = chosen.length === size;
  const tried = full && tries.some((one) => same(one.words, chosen));
  const mayStop = limit === 0 && tries.length > 0 && !(game.shared && seats.length > 1);
  const wrong = news?.words ?? [];

  const tap = (word: string) => {
    const on = chosen.includes(word);
    if (!on && full) return kit.say(`Only ${size}. Tap one to put it down`);
    kit.sound('tap');
    setAsking(false);
    setPicked(on ? chosen.filter((one) => one !== word) : [...chosen, word]);
  };
  const shuffle = () => {
    kit.sound('shuffle');
    const next = [...words];
    for (let n = next.length - 1; n > 0; n--) {
      const k = Math.floor(Math.random() * (n + 1));
      [next[n], next[k]] = [next[k]!, next[n]!];
    }
    setOrder(next);
  };

  // The arrow keys go from tag to tag, as they lie.
  const step = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size }[event.key];
    const here = document.activeElement?.closest('.tag');
    if (!by || !here) return;
    event.preventDefault();
    const all = [...here.parentElement!.children] as HTMLElement[];
    all[all.indexOf(here as HTMLElement) + by]?.focus();
  };

  const strips = [...found.map((group, n) => ({ group, kind: KINDS[n]! })), ...rest.map((group) => ({ group, kind: 'missed' }))];
  const pictures = Object.fromEntries([...KINDS, 'missed'].map((kind) => [`--cord-${kind}`, `url("${new URL(kit.skin.parts[`cord-${kind}`]?.url ?? '', document.baseURI).href}")`]));
  // The answer to a guess stays while its words are still picked; it names them once they are not.
  const answer = news?.words && same(news.words, chosen);
  const told = asking && mayStop ? 'Give up and see the answer?' : tried && !answer ? 'You have tried these' : news ? (news.words && !answer ? `${news.text}: ${news.words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join(', ')}` : news.text) : `Pick ${size} that belong together`;
  return (
    <div class="grouping" data-done={over !== null && !rest.length || undefined} style={{ ...pictures, '--n': size }}>
      <div class="rack">
        {strips.map(({ group, kind }) => <Tied key={group.name} group={group} kind={kind} />)}
        {words.length > 0 && (
          <div class="tags" role="group" aria-label={`${words.length} words left`} onKeyDown={step}>
            {words.map((word) => {
              const on = chosen.includes(word);
              return (
                <button
                  key={word} type="button" class="tag" data-fly={word} style={{ '--len': lengthOf(word) }}
                  data-can={yourTurn || undefined} aria-disabled={!yourTurn} aria-pressed={on} data-hint={shown.includes(word) || undefined} data-wrong={wrong.includes(word) || undefined}
                  onClick={() => yourTurn && tap(word)}
                >
                  <span key={tries.at(-1)?.words.includes(word) ? tries.length : 0}>
                    <Part name={`tag-${pieceOf(word, 4)}`} />
                    <b>{word}</b>
                    {on && <Part name="bow" class="bow" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {/* Its room stays when the game is over, so that nothing moves. */}
      <div class="below">
        {!over && (
          <div class="news">
            {limit > 0 && (
              <span class="beads" role="img" aria-label={`${mistakes(limit - tries.length)} left`}>
                {Array.from({ length: limit }, (_, n) => (n < limit - tries.length ? <Part key={n} name="bead" /> : <i key={n} />))}
              </span>
            )}
            <p aria-live="polite">
              <b key={`${found.length}.${tries.length}.${shown.length}.${asking}`} data-kind={asking || (tried && !answer) ? undefined : news?.kind} data-long={news?.words && !answer ? true : undefined}>{told}</b>
            </p>
          </div>
        )}
        {yourTurn && (asking && mayStop ? (
          <div class="tools">
            <Button data-can onClick={() => setAsking(false)}>Play on</Button>
            <Button class="tie" data-can onClick={() => play({ stop: true })}>Show the answer</Button>
          </div>
        ) : (
          <div class="tools">
            <Button data-can onClick={shuffle}>Shuffle</Button>
            <Button class="tie" data-can={(full && !tried) || undefined} disabled={!full || tried} onClick={() => play({ words: chosen })}>Tie together</Button>
            {mayStop && !chosen.length ? <Button data-can onClick={() => setAsking(true)}>Give up</Button> : <Button data-can={chosen.length > 0 || undefined} disabled={!chosen.length} onClick={() => setPicked([])}>Clear</Button>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Beside another player's name in a race: how far they are, without a word of it. */
function Extra({ game, of }: Props & { of: number }) {
  if (game.shared) return null;
  const { done, of: all, score } = game.progress[of]!;
  return (
    <>
      <span class="pips" role="img" aria-label={`${done} of ${all} groups`}>{Array.from({ length: all }, (_, n) => <i key={n} data-on={n < done || undefined} />)}</span>
      {score! > 0 && <span>{score}<span class="long"> {score === 1 ? 'mistake' : 'mistakes'}</span><span class="short" aria-hidden="true"> ✕</span></span>}
    </>
  );
}

function status({ game, seat, seats, turn, yourTurn }: Props): string | null {
  if (seat === null) return null;
  const { size, found, tries, limit } = game.board as Seen;
  if (yourTurn) {
    const groups = size - found.length;
    return `${groups} ${groups === 1 ? 'group' : 'groups'} to find${limit ? `, ${mistakes(limit - tries.length)} left` : tries.length ? `, ${mistakes(tries.length)} so far` : ''}`;
  }
  return `${found.length === size ? 'All found' : limit ? 'Out of mistakes' : 'You gave up'}. ${turn.length === 1 ? `${seats[turn[0]!]!.name} is` : 'The others are'} still playing`;
}

const points = (made: number) => (made ? `${made} ${made === 1 ? 'mistake' : 'mistakes'}` : 'No mistakes');

export default defineView<Game, Move>({ View, Extra, status, points, hint: true, ends: 1700 });
