// The picture that comes to its end, the word with its empty places, and the
// letters. The word a player types for the other is their own until it is sent.
import { useEffect, useState } from 'preact/hooks';
import { defineView, Keyboard, Part, Tile, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Move, Seen, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

const misses = (n: number) => `${n} ${n === 1 ? 'miss' : 'misses'}`;

/** The skin's stages lie on each other, and the one for these misses is seen. A skin may have any number of them. */
function Scene({ missed, tries }: { missed: number; tries: number }) {
  const { skin } = useKit();
  const last = Object.keys(skin.parts).filter((name) => /^stage-\d+$/.test(name)).length - 1;
  const stage = Math.round((missed * last) / tries);
  return (
    <div class="scene" data-shakes={missed ? (missed % 2 ? 'odd' : 'even') : undefined} role="img" aria-label={`${misses(tries - missed)} left`}>
      {Array.from({ length: last + 1 }, (_, n) => <Part key={n} name={`stage-${n}`} class={n === stage ? 'on' : ''} />)}
    </div>
  );
}

const Pips = ({ left, tries }: { left: number; tries: number }) => (
  <div class="pips" aria-hidden="true">{Array.from({ length: tries }, (_, n) => <i key={n} data-gone={n >= left || undefined} />)}</div>
);

/** A tile for each letter that is known, a bar for each that is not. Once the word is told, the letters nobody found stand on their bars. */
function Word({ seen, small }: { seen: Seen; small?: boolean }) {
  const won = !small && !seen.letters.includes(null);
  return (
    <div class={`word${small ? ' small' : ''}${won ? ' won' : ''}`} style={{ '--n': seen.letters.length }} role="group" aria-label={`A word of ${seen.letters.length} letters`}>
      {seen.letters.map((letter, at) => {
        const told = letter ?? seen.word?.[at] ?? '';
        return <span key={at} style={{ '--at': at }}><Tile key={letter} letter={told} state={letter ? `found${letter === seen.last ? ' new' : ''}` : 'blank'} label={letter ?? (told ? `${told}, not found` : 'a letter to find')} /></span>;
      })}
    </div>
  );
}

/** On one device: this player has just given the last word, and still holds it. What they tap now would count for the next. */
const handing = ({ game, last, seat, seats }: Props) => game.phase === 'guess' && seats.filter((one) => one.you).length > 1 && last?.seat === seat && last.notes.some(({ kind }) => kind === 'slide');

/** Choosing a word for the other player. */
function Give({ game, yourTurn, play, hint, seats, seat }: Props) {
  const kit = useKit();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (hint && 'word' in hint) setTyped(hint.word);
  }, [hint]);
  const [least, most] = game.span;
  const other = seat === null ? '' : seats[1 - seat]!.name;
  const press = (key: string) => {
    if (key === 'Enter') return void (typed && play({ word: typed }));
    kit.sound('tap');
    setTyped(key === 'Backspace' ? typed.slice(0, -1) : (typed + key).slice(0, most));
  };
  const word = game.mine?.word ?? typed;
  return (
    <>
      <p class="clue">{seat === null ? 'They choose words for each other' : `Your word for ${other}`}</p>
      <div class="word" style={{ '--n': Math.max(5, Math.min(most, word.length + (yourTurn ? 1 : 0))) }} role="group" aria-label={word || 'nothing yet'}>
        {[...word].map((letter, at) => <Tile key={at} letter={letter} state="found" />)}
        {yourTurn && word.length < most && <Tile letter="" state="blank next" />}
      </div>
      <div class="foot" data-ready={typed.length >= least || undefined}>
        {seat !== null && <Keyboard onKey={press} enter="Give" disabled={!yourTurn} />}
      </div>
    </>
  );
}

/** In place of the letters, once there is nothing more to guess and others go on. */
function After({ game, over, seat, seats }: Props) {
  const { mine, board } = game;
  return (
    <div class="after">
      {!over && seat === null && <p>What they guess is shown at the end</p>}
      {!over && seat !== null && board!.letters.includes(null) && <p>The word is told when everyone has finished</p>}
      {mine && (
        <>
          <p>Your word for {seats[1 - seat!]!.name}: {misses(mine.tries - mine.missed)} left</p>
          <Word seen={mine} small />
        </>
      )}
    </div>
  );
}

function View(props: Props) {
  const { game, yourTurn, play, over, hint } = props;
  const passes = handing(props);
  const { board, shared, phase } = game;
  const point = hint && 'letter' in hint ? hint.letter : '';
  const mark = (letter: string) => (board!.right.includes(letter) ? 'right' : board!.wrong.includes(letter) ? 'none' : letter === point ? 'hinted' : undefined);
  const { skin } = useKit();
  const picture = (name: string) => `url("${new URL(skin.parts[name]?.url ?? '', document.baseURI).href}")`;
  const { missed, tries } = board ?? { missed: 0, tries: Number(props.options.misses) };
  return (
    // Another seat on the same device is another picture, not a change of this one.
    <div class="hang" key={game.seat} style={{ '--tile-picture': picture('tile'), '--blank-picture': picture('blank') }}>
      <Scene missed={missed} tries={tries} />
      {phase === 'give' || passes || !board ? (
        <Give {...props} yourTurn={yourTurn && !passes} />
      ) : (
        <>
          <div class="about">
            <Pips left={tries - missed} tries={tries} />
            <p class="clue">{board.clue}</p>
          </div>
          <Word seen={board} />
          <div class="foot">
            {shared || yourTurn || game.progress.length === 1 ? <Keyboard onKey={(letter) => !mark(letter)?.match(/right|none/) && play({ letter })} mark={mark} off={(letter) => /right|none/.test(mark(letter) ?? '')} enter={false} back={false} disabled={!yourTurn} /> : <After {...props} />}
          </div>
        </>
      )}
      <p class="heard" aria-live="polite">{board?.last && !over ? `${board.last.toUpperCase()} is ${board.right.includes(board.last) ? '' : 'not '}in the word. ${misses(tries - missed)} left.` : ''}</p>
    </div>
  );
}

/** Beside a name: how far they are. Your own says what the dots count. */
function Extra({ game, of, seat }: Props & { of: number }) {
  const { found, of: all, left, done } = game.progress[of]!;
  if (game.phase === 'give') return of === seat ? null : <>{done ? 'Ready' : 'Choosing a word'}</>;
  if (of === seat) return <>{!left ? 'Out of misses' : `${done ? 'Found, ' : ''}${misses(left)} left`}</>;
  if (game.shared) return null;
  if (done && !left) return <>Not found</>;
  return <span>{done ? 'Found' : `${found} of ${all}`}<span class="left">, {misses(left)} left</span></span>;
}

function status(props: Props): string | null {
  const { game, seat, seats, turn, yourTurn, over } = props;
  if (seat === null || over) return null;
  if (handing(props)) return 'Now pass it on';
  // On one device it has to be said whose turn it is.
  const who = seats.filter((one) => one.you).length > 1 && !game.shared ? `${seats[seat]!.name}: ` : '';
  if (game.phase === 'give') return yourTurn ? `${who}${who ? 'type' : 'Type'} a word of ${game.span.join(' to ')} letters` : `Waiting for ${seats[1 - seat]!.name}’s word`;
  // The misses left are not said here: this line waits for a quiet moment, and would lag behind quick fingers.
  if (yourTurn) return `${who}${who ? 'pick' : 'Pick'} a letter`;
  return `${turn.length === 1 ? `${seats[turn[0]!]!.name} is` : 'The others are'} still guessing`;
}

export default defineView<Game, Move>({ View, Extra, status, points: (score) => (score ? `${misses(score)} left` : 'Not found'), ends: 1500, hint: true });
