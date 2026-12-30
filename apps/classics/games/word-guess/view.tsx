// The guesses as tiles, and a keyboard with what is known. The word being typed
// is the player's own until it is sent; the rules say whether it is taken.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { defineView, Keyboard, still, Tile, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Guess, Mark, Seen, View as Game } from './rules.ts';

type Props = PlayProps<Game, Guess>;

/** By mark: a class, whose tile has a shape of its own, and a few words for those who listen. */
const LOOK = ['none', 'near', 'right'] as const;
const SAID = ['is not in the word', 'is elsewhere in the word', 'is in its place'];
const LEGEND = ['Not in it', 'Elsewhere', 'In its place'];
const NTH = ['first', 'second', 'third', 'fourth'];

/** The tiles of a guess turn over one after another, in ms: how long one takes, and when each begins. */
const TURN = 420;
const stepOf = (letters: number) => Math.round(900 / letters);
/** All have turned, and those of a word that was found have hopped. */
const ENDS = 2000;

/** How many guesses have turned over. What the keys and the end tell must wait for it. */
function useTurned(rows: number, letters: number): number {
  const kit = useKit();
  const [turned, setTurned] = useState(rows);
  useEffect(() => {
    if (rows <= turned || still()) return setTurned(rows);
    const step = stepOf(letters);
    // The first tile sounds by itself: the rules say that a guess is turned over.
    const timers = Array.from({ length: letters - 1 }, (_, n) => setTimeout(() => kit.sound('flip'), (n + 1) * step));
    timers.push(setTimeout(() => setTurned(rows), (letters - 1) * step + TURN));
    return () => timers.forEach(clearTimeout);
  }, [rows]);
  return Math.min(turned, rows);
}

const tell = (word: string, marks: readonly Mark[]) => `${word}: ${marks.map((mark, at) => `${word[at]!.toUpperCase()} ${SAID[mark]}`).join(', ')}`;

/** What the marks mean, for as long as there are letters to guess. */
const Legend = () => (
  <div class="legend" aria-hidden="true">
    {([2, 1, 0] as const).map((mark) => <span key={mark}><Tile letter="" state={LOOK[mark]} />{LEGEND[mark]}</span>)}
  </div>
);

function Row({ word, marks, letters, state, class: extra = '', label }: { word: string; marks?: readonly Mark[]; letters: number; state?: string; class?: string; label: string }) {
  return (
    <div class={`row ${extra}`} role="img" aria-label={label}>
      {Array.from({ length: letters }, (_, at) => (
        <Tile key={at} letter={word[at] ?? ''} state={marks ? LOOK[marks[at]!] : word[at] ? (state ?? 'typed') : 'empty'} />
      ))}
    </div>
  );
}

function Board({ seen, n, turned, typed, refused }: { seen: Seen; n: number; turned: number; typed: string | null; refused: boolean }) {
  const { marks, found } = seen.boards[n]!;
  const next = found ? -1 : marks.length;
  return (
    <div class="rows" role="group" aria-label={seen.boards.length > 1 ? `The ${NTH[n]} word${found ? ', found' : ''}` : 'Your guesses'} data-found={(found > 0 && turned >= found) || undefined}>
      {Array.from({ length: seen.tries }, (_, row) => {
        const word = seen.words[row] ?? '';
        if (row < marks.length) {
          return <Row key={row} word={word} marks={marks[row]!} letters={seen.letters} class={row >= turned ? 'fresh' : row === found - 1 ? 'found' : ''} label={tell(word, marks[row]!)} />;
        }
        const own = row === next && typed !== null;
        return <Row key={row} word={own ? typed : ''} letters={seen.letters} class={own ? `typing${refused ? ' refused' : ''}` : ''} label={own ? `Your next guess: ${typed || 'nothing yet'}` : 'empty'} />;
      })}
    </div>
  );
}

/** What the guesses so far tell of a letter: one class for one word, one for each of several. */
function knownOf(seen: Seen, turned: number): (letter: string) => { class: string; say: string } | undefined {
  const boards = seen.boards.map(({ marks, found }) => {
    const best: Record<string, Mark> = {};
    marks.slice(0, turned).forEach((row, n) => row.forEach((mark, at) => {
      const letter = seen.words[n]![at]!;
      best[letter] = Math.max(best[letter] ?? 0, mark) as Mark;
    }));
    return found && found <= turned ? null : best;
  });
  if (boards.length === 1) return (letter) => (boards[0]?.[letter] === undefined ? undefined : { class: LOOK[boards[0][letter]!], say: SAID[boards[0][letter]!]! });
  return (letter) => {
    const told = boards.flatMap((best, n) => (best?.[letter] === undefined ? [] : [{ n, mark: best[letter]! }]));
    if (!told.length) return undefined;
    if (!told.some((one) => one.mark)) return { class: 'none', say: told.length > 1 ? 'is in none of these words' : SAID[0]! };
    return { class: told.map(({ n, mark }) => `${NTH[n]}-${LOOK[mark]}`).join(' '), say: told.map(({ n, mark }) => `${NTH[n]} word: ${SAID[mark]}`).join(', ') };
  };
}

/** How many words are found, as signs: a square for each, a line for each that is not. */
const Pips = ({ done, of }: { done: number; of: number }) => <span class="pips" aria-hidden="true">{Array.from({ length: of }, (_, n) => <i key={n} class={n < done ? 'right' : 'none'} />)}</span>;
const foundIn = (seen: Seen) => seen.boards.filter((board) => board.found).length;

/** What another player guessed in a race, small, once it is over. */
function Other({ name, seen }: { name: string; seen: Seen }) {
  const [board, ...more] = seen.boards;
  return (
    <figure>
      <figcaption>{name}</figcaption>
      {more.length ? (
        <small>{foundIn(seen)} of {seen.boards.length} found</small>
      ) : (
        <div class="rows">{board!.marks.map((marks, n) => <Row key={n} word={seen.words[n]!} marks={marks} letters={seen.letters} label={tell(seen.words[n]!, marks)} />)}</div>
      )}
    </figure>
  );
}

/** While you wait for the others: a blank tile for every guess they have made. */
function Waiting({ game, turn, seats }: Props) {
  const { tries } = game.board;
  return (
    <div class="waiting">
      <p>The result comes once everyone has finished</p>
      <dl>
        {turn.map((seat) => (
          <Fragment key={seat}>
            <dt>{seats[seat]!.name}</dt>
            <dd class="row" role="img" aria-label={`${game.guesses[seat]} of ${tries} guesses`}>
              {Array.from({ length: tries }, (_, n) => <Tile key={n} letter="" state={n < game.guesses[seat]! ? 'typed' : 'empty'} />)}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

/** In place of the keyboard, once it is over: the words, and what the others tried. */
function After({ game, side, seats }: Props) {
  const { boards, letters } = game.board;
  const others = game.everyone.map((seen, n) => ({ seen, name: seats[n]!.name, n })).filter(({ n }) => n !== side);
  return (
    <div class="after">
      {boards[0]!.answer !== null && (
        <div class="answers">
          <p>{boards.length > 1 ? 'The words were' : 'The word was'}</p>
          <div>{boards.map(({ answer, found }) => <Row key={answer} word={answer!} letters={letters} state={found ? 'right' : 'typed'} label={`${answer}${found ? ', found' : ''}`} />)}</div>
        </div>
      )}
      {others.length > 0 && <div class="race">{others.map(({ name, seen, n }) => <Other key={n} name={name} seen={seen} />)}</div>}
    </div>
  );
}

function View(props: Props) {
  const { game, yourTurn, play, over, hint } = props;
  const kit = useKit();
  const seen = game.board;
  const { letters, tries, words, boards } = seen;
  const turned = useTurned(words.length, letters);
  const [typed, setTyped] = useState('');
  const [refused, setRefused] = useState(false);
  const type = (word: string) => {
    setTyped(word);
    setRefused(false);
  };
  // Taken: the next row begins empty. A guess of someone else's leaves what you typed.
  useEffect(() => {
    if (!words.length || words.at(-1) === typed) type('');
  }, [words.length]);
  useEffect(() => {
    if (!hint) return;
    type(hint.word);
    // The next Enter sends it, and does not ask for another.
    (document.activeElement as HTMLElement | null)?.blur();
  }, [hint]);
  // Another word found while there is more to find.
  const found = boards.filter((board) => board.found && board.found <= turned).length;
  const before = useRef(found);
  useEffect(() => {
    if (found > before.current && !over) kit.sound('good');
    before.current = found;
  }, [found]);
  const press = async (key: string) => {
    if (key === 'Enter') {
      setRefused(false);
      return setRefused(!(await play({ word: typed })));
    }
    const next = key === 'Backspace' ? typed.slice(0, -1) : (typed + key).slice(0, letters);
    if (next !== typed) kit.sound('tap');
    type(next);
  };
  const typing = yourTurn || turned < words.length;
  const last = words[turned - 1] ?? '';
  const images = Object.fromEntries(['empty', 'typed', 'right', 'near', 'none'].map((name) => [`--${name}`, `url("${new URL(kit.skin.parts[`tile-${name}`]?.url ?? '', document.baseURI).href}")`]));
  return (
    <div class="guessing" data-boards={boards.length} data-race={(!typing && !game.shared) || undefined} style={{ ...images, '--letters': letters, '--tries': tries, '--step': `${stepOf(letters)}ms`, '--turn': `${TURN}ms` }}>
      <div class="boards">
        {boards.map((_, n) => <Board key={n} n={n} seen={seen} turned={turned} typed={yourTurn ? typed : null} refused={refused} />)}
      </div>
      <div class="foot" data-full={typed.length === letters || undefined}>
        {typing ? (
          <>
            {boards.length === 1 && <Legend />}
            <Keyboard onKey={press} mark={knownOf(seen, turned)} disabled={!yourTurn} />
          </>
        ) : over ? <After {...props} /> : <Waiting {...props} />}
      </div>
      <p class="heard" aria-live="polite">{last && !over ? boards.map(({ marks }, n) => (marks[turned - 1] ? `${boards.length > 1 ? `${NTH[n]} word. ` : ''}${tell(last, marks[turned - 1]!)}.` : '')).join(' ') : ''}</p>
    </div>
  );
}

/** Beside a name in a race: how far they are. Your own count is in the status until you have finished. */
function Extra({ game, of, seat }: Props & { of: number }) {
  if (game.shared) return null;
  const { done, of: all } = game.progress[of]!;
  const made = game.guesses[of]!;
  if (game.done.includes(of)) return <>Found in {made}</>;
  if (game.out.includes(of)) return <>Not found</>;
  if (of === seat) return null;
  return (
    <>
      {all > 1 && <Pips done={done} of={all} />}
      <span><span class="word">Guess </span>{made + 1}<span class="word"> of {game.board.tries}</span></span>
    </>
  );
}

function status({ game, seat, seats, turn, yourTurn }: Props): string | null {
  if (seat === null) return null;
  const { words, tries, boards } = game.board;
  if (yourTurn) return `Guess ${words.length + 1} of ${tries}${boards.length > 1 ? `, ${foundIn(game.board)} of ${boards.length} found` : ''}`;
  return `${game.done.includes(seat) ? 'Solved' : 'Out of guesses'}. ${turn.length === 1 ? `${seats[turn[0]!]!.name} is` : 'The others are'} still guessing`;
}

export default defineView<Game, Guess>({ View, Extra, status, ends: ENDS, hint: true });
