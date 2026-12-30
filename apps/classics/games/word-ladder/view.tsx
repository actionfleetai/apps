// A ladder between two words. The first word is at its foot and the last at its
// top; both sides grow towards each other. A letter is tapped, then the new one
// is chosen: which one is tapped is the player's own until the word is sent.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Keyboard, Part, Tile, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { End, Move, Seen, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

/** The last word has arrived, and all have hopped, in ms. */
const ENDS = 1900;

const last = (words: string[]) => words.at(-1)!;
const steps = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`;
const taken = ({ start, goal, solved }: Seen) => start.length + goal.length - (solved ? 1 : 2);
const other = (end: End): End => (end === 'start' ? 'goal' : 'start');
const differ = (a: string, b: string) => [...a].flatMap((letter, at) => (letter === b[at] ? [] : [at]));
/** All the words of a ladder, from the first on. */
const whole = ({ start, goal, solved }: Seen) => [...start, ...(solved ? [] : ['…']), ...[...goal].reverse()];

interface Row {
  end: End;
  /** Its place on its side: 0 is the word the side is built from. */
  n: number;
  word: string;
}
/** The rungs from the top down. null is one without a word. */
function rungsOf({ start, goal, least, solved }: Seen): (Row | null)[] {
  const upper = goal.map((word, n): Row => ({ end: 'goal', n, word }));
  const lower = start.map((word, n): Row => ({ end: 'start', n, word })).reverse();
  // As many as a shortest ladder has, or as the letters that still differ ask for.
  const free = solved ? 0 : Math.max(least + 1 - upper.length - lower.length, differ(last(start), last(goal)).length - 1);
  return [...upper, ...Array.from({ length: free }, () => null), ...lower];
}

/** With more rungs than this, a low screen leaves some out. */
const MANY = 6;
/** The rungs a low screen leaves out of a high ladder: words between the first of a side and its last two, and free rungs but the next. */
function spareOf(rungs: (Row | null)[], seen: Seen, next: number): Set<number> {
  const words = (end: End) => rungs.flatMap((row, k) => (row?.end === end && row.n > 0 && row.n < seen[end].length - 2 ? [k] : []));
  const free = rungs.flatMap((row, k) => (row || k === next ? [] : [k]));
  // Dots stand for the words, so one alone may as well stay.
  return new Set([free, ...[words('goal'), words('start')].filter((one) => one.length > 1)].flat());
}

interface Choice {
  end: End;
  at: number;
}

function Ladder({ seen, active, chosen, tried, refused, onTap, onOther }: { seen: Seen; active: End | null; chosen: Choice | null; tried: string; refused: boolean; onTap(choice: Choice): void; onOther(why: string): void }) {
  const rungs = rungsOf(seen);
  const tips = active === null ? 0 : 2;
  const next = active === null ? -1 : active === 'start' ? rungs.length - seen.start.length - 1 : seen.goal.length;
  const spare = active !== null && rungs.length > MANY ? spareOf(rungs, seen, next) : new Set<number>();
  /** Where the dots go: before the first word left out of each side. */
  const dots = [...spare].filter((k) => rungs[k] && !(spare.has(k - 1) && rungs[k - 1]));
  return (
    <div class="ladder" data-solved={seen.solved || undefined} style={{ '--all': rungs.length, '--few': rungs.length - spare.size + dots.length, '--tips': tips, '--letters': seen.start[0]!.length }}>
      <Part name="crown" class="crown" />
      <Part name="rail" class="rail left" />
      <Part name="rail" class="rail right" />
      <Part name="foot" class="foot" />
      <ol aria-label="The ladder, from the top">
        {rungs.map((row, k) => {
          const extra = spare.has(k) ? ' spare' : '';
          if (!row) return <li key={`free-${k}`} class={`rung${k === next ? ' next' : ''}${extra}`} aria-label="A free rung" onClick={() => active && onOther('Tap a letter of the word with the line round it')}>{k === next && [...seen.start[0]!].map((_, at) => <i key={at} />)}</li>;
          const { end, n, word } = row;
          const tip = active !== null && n === seen[end].length - 1;
          // Each side is read from its own end; a ladder that stands, from the first word up.
          const before = seen.solved ? rungs[k + 1]?.word : seen[end][n - 1];
          const changed = before ? differ(word, before)[0] : -1;
          const name = `${end}-${n}`;
          const rung = (
            <li key={name} class={`rung${tip ? ' tip' : ''}${tip && end === active ? ' active' : ''}${extra}`} style={{ '--k': rungs.length - k }} data-fly={name} data-from={n ? `${end}-${n - 1}` : undefined} data-gone={n ? `${end}-${n - 1}` : undefined} data-spot={name} aria-label={word} onClick={() => active && !tip && onOther('Step back first to change this word')}>
              {[...word].map((letter, at) => {
                const own = tip && chosen?.end === end && chosen.at === at;
                return (
                  <Tile
                    key={at} letter={own && tried ? tried : letter} state={`${n === 0 ? 'end' : at === changed ? 'new' : 'plain'}${own && refused ? ' refused' : ''}`} picked={own}
                    {...(tip && { can: true, onTap: () => onTap({ end, at }) })} label={tip ? `${letter}, letter ${at + 1} of ${word}, ${end === 'start' ? 'lower' : 'upper'} side` : letter}
                  />
                );
              })}
            </li>
          );
          return dots.includes(k) ? [<li key={`dots-${end}`} class="rung dots" aria-hidden="true"><b>…</b></li>, rung] : rung;
        })}
      </ol>
    </div>
  );
}

/** The words of a ladder in a column, the top first as on the ladder. */
function Column({ name, words, note }: { name: string; words: string[]; note: string }) {
  return (
    <figure>
      <figcaption>{name}</figcaption>
      <ol>{[...words].reverse().map((word, n) => <li key={n}>{word}</li>)}</ol>
      <small>{note}</small>
    </figure>
  );
}

/** In place of the keyboard, once there is nothing more to change. */
function After({ game, side, seats, over }: Props) {
  const { board, everyone } = game;
  if (!over) return <div class="after"><p>Everyone’s ladders are shown at the end</p></div>;
  const others = everyone.flatMap((seen, n) => (n === side ? [] : [{ seen, n, name: seats[n]!.name }]));
  const way = board.way!;
  const found = board.solved && taken(board) === board.least;
  const same = [board, ...others.map((one) => one.seen)].some((seen) => whole(seen).join() === way.join());
  return (
    <div class="after">
      {same && !others.length && <p>No shorter way leads there</p>}
      {(!same || others.length > 0) && (
        <div class="ways">
          {others.map(({ seen, name, n }) => <Column key={n} name={name} words={whole(seen)} note={seen.solved ? steps(taken(seen)) : 'Unfinished'} />)}
          {!same && <Column name={found ? 'Another way' : 'Shortest way'} words={way} note={steps(board.least)} />}
        </div>
      )}
    </div>
  );
}

function View(props: Props) {
  const { game, yourTurn, play, hint } = props;
  const kit = useKit();
  const seen = game.board;
  const [side, setSide] = useState<End>('start');
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [tried, setTried] = useState('');
  const [refused, setRefused] = useState(false);
  const [asking, setAsking] = useState(false);
  const pointed = hint && 'word' in hint ? { end: hint.end, at: differ(hint.word, last(seen[hint.end]))[0]!, letter: hint.word } : null;

  const choose = (one: Choice | null) => {
    setChosen(one);
    setTried('');
    setRefused(false);
    setAsking(false);
    if (one) setSide(one.end);
  };
  // Another word at a tip, by you or by someone else on the same ladder: what was tapped is gone.
  useEffect(() => choose(null), [seen.start.length, seen.goal.length, last(seen.start), last(seen.goal)]);
  useEffect(() => {
    if (pointed) choose({ end: pointed.end, at: pointed.at });
    if (hint && 'back' in hint) {
      // Step back takes from the side in hand, so that has to be the one that is meant.
      choose(null);
      setSide(hint.back);
    }
  }, [hint]);
  // A letter that made no word is seen for a moment, and then the old one again.
  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => {
      setTried('');
      setRefused(false);
    }, 650);
    return () => clearTimeout(timer);
  }, [refused]);

  const word = chosen ? last(seen[chosen.end]) : '';
  const put = async (letter: string) => {
    if (!chosen) return kit.say('Choose the letter to change first');
    if (letter === word[chosen.at]) return;
    setTried(letter);
    setRefused(false);
    const { end, at } = chosen;
    if (!(await play({ end, word: word.slice(0, at) + letter + word.slice(at + 1) }))) setRefused(true);
  };
  const from: End = seen[side].length > 1 ? side : other(side);
  const canBack = yourTurn && seen[from].length > 1;
  /** The hint is to step back, as long as that still takes the word it means. */
  const back = hint && 'back' in hint && hint.back === from;
  const stepBack = () => void (canBack && play({ back: from }));

  // The arrows choose a letter, and the side; Backspace steps back.
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (event) => {
    if (!yourTurn || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    const size = seen.start[0]!.length;
    const at = chosen?.at ?? -1;
    if (event.key === 'ArrowLeft') choose({ end: side, at: at < 1 ? size - 1 : at - 1 });
    else if (event.key === 'ArrowRight') choose({ end: side, at: (at + 1) % size });
    else if (event.key === 'ArrowUp') choose({ end: 'goal', at: Math.max(at, 0) });
    else if (event.key === 'ArrowDown') choose({ end: 'start', at: Math.max(at, 0) });
    else if (event.key === 'Escape') choose(null);
    else if (event.key === 'Backspace') stepBack();
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => keys.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const tap = (one: Choice) => {
    kit.sound('tap');
    choose(chosen?.end === one.end && chosen.at === one.at ? null : one);
  };
  // The longest column that is shown after the game: the ladder leaves room for it.
  const lines = game.board.way ? Math.max(game.board.way.length, ...game.everyone.map((one) => whole(one).length)) : 0;
  const images = Object.fromEntries(['tile', 'tile-end', 'tile-new', 'rung'].map((name) => [`--img-${name}`, `url("${new URL(kit.skin.parts[name]?.url ?? '', document.baseURI).href}")`]));
  return (
    <div class="climbing" style={{ ...images, '--lines': lines }}>
      <Ladder seen={seen} active={yourTurn ? side : null} chosen={chosen} tried={tried} refused={refused} onTap={tap} onOther={(why) => kit.say(why)} />
      <div class="hands">
        {!yourTurn ? <After {...props} /> : (
          <>
            {asking ? (
              <div class="tools">
                <p>Give up and see a way?</p>
                <Button data-can onClick={() => setAsking(false)}>No</Button>
                <Button kind="main" data-can onClick={() => void play({ give: true })}>Give up</Button>
              </div>
            ) : (
              <div class="tools">
                <Button icon="undo" class={back ? 'pointed' : ''} data-can={canBack || undefined} disabled={!canBack} onClick={stepBack}>Step back</Button>
                <p aria-live="polite">{chosen ? <>Change <b>{word[chosen.at]}</b> to</> : back ? <><b>{last(seen[from])}</b> leads away</> : 'Tap a letter'}</p>
                <Button icon="flag" aria-label="Give up" title="Give up" data-can onClick={() => setAsking(true)} />
              </div>
            )}
            <Keyboard onKey={put} enter={false} back={false} off={(letter) => !chosen || letter === word[chosen.at]} mark={(letter) => (pointed && chosen?.at === pointed.at && pointed.letter[pointed.at] === letter ? 'pointed' : undefined)} />
          </>
        )}
      </div>
    </div>
  );
}

/** Beside another player's name in a race: how near they are. */
function Extra({ game, of, seat, over }: Props & { of: number }) {
  if (game.shared || of === seat) return null;
  if (over) {
    const seen = game.everyone[of]!;
    return seen.solved ? <>{steps(taken(seen))}</> : <>Not done</>;
  }
  if (game.done.includes(of)) return <>Finished</>;
  if (game.out.includes(of)) return <>Gave up</>;
  const { done, of: all } = game.progress[of]!;
  return <>{all - done} to go</>;
}

function status({ game, seat, seats, turn, yourTurn }: Props): string | null {
  if (seat === null) return null;
  const { board } = game;
  if (yourTurn) {
    const made = taken(board);
    if (!made) return `From ${board.start[0]!.toUpperCase()} to ${board.goal[0]!.toUpperCase()}: ${steps(board.least)} at best`;
    return `${steps(made)} so far, ${board.left === null ? `the fewest is ${board.least}` : `${board.left} to go at best`}`;
  }
  return `${board.solved ? `There in ${steps(taken(board))}` : 'You gave up'}. ${turn.length === 1 ? `${seats[turn[0]!]!.name} is` : 'The others are'} still climbing`;
}

export default defineView<Game, Move>({ View, Extra, status, points: steps, ends: ENDS, hint: true });
