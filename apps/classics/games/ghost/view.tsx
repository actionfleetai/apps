// The letters so far with a place for the next one, a ghost that looks on, and
// the keys. A letter is tried in its place first, and played with a second tap:
// on a phone the keys are small, and a wrong one would cost the round.
import { useLayoutEffect, useState } from 'preact/hooks';
import { Button, defineView, Keyboard, Part, Tile, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { End, Move, State } from './rules.ts';
import { begins, headline, isOut, SPELLS } from './seats.ts';

type Props = PlayProps<State, Move>;
type Seats = Props['seats'];

const isYou = (seats: Seats, seat: number) => seats[seat]!.you && seats.filter((one) => one.you).length === 1;
const nameOf = (seats: Seats, seat: number) => (isYou(seats, seat) ? 'You' : seats[seat]!.name);
const an = (letter: string) => `${'HOS'.includes(letter) ? 'an' : 'a'} ${letter}`;

/** The letters a player has collected, stamped one after another over those to come. */
function Stamps({ game, of, fresh }: { game: State; of: number; fresh?: boolean }) {
  const word = SPELLS[game.o.lives]!;
  const lost = game.lost[of]!;
  if (!word) return null;
  return (
    <span class="stamps" role="img" aria-label={lost ? `has ${word.slice(0, lost)}` : 'no letters yet'}>
      {[...word].map((letter, n) => <i key={n} data-got={n < lost || undefined} data-fresh={(fresh && n === lost - 1) || undefined}>{letter}</i>)}
    </span>
  );
}

/** Who lost the round and why, and what it cost them. */
function toll(game: State, seats: Seats): string {
  const { how, loser, by } = game.end!;
  const own = isYou(seats, loser);
  const spells = SPELLS[game.o.lives]!;
  const cost = isOut(game, loser) ? `${own ? 'are' : 'is'} a ghost now` : `${own ? 'get' : 'gets'} ${an(spells[game.lost[loser]! - 1]!)}`;
  const did = how === 'word' ? 'finished it' : how === 'named' ? 'challenged' : 'added the last letter';
  return `${how === 'none' ? `${nameOf(seats, by)} challenged. ` : ''}${nameOf(seats, loser)} ${did}${own ? ', so you ' : ' and '}${cost}`;
}

/** The last thing that happened, for those who listen: the tiles do not speak when they change. */
function heard(game: State, seats: Seats): string {
  const { last, letters } = game;
  if (game.told) return `${headline(game)}. ${toll(game, seats)}.`;
  return last ? `${nameOf(seats, last.seat)} added ${letters.at(last.front ? 0 : -1)}. The letters: ${[...letters].join(' ')}` : '';
}

/** The tiles of a round that is over: the word with the letters it was named for, or letters that lead nowhere. */
function Told({ game, end }: { game: State; end: End }) {
  const whole = end.word || end.letters;
  const from = whole.indexOf(end.letters);
  return (
    <div class="row" data-how={end.how} role="img" aria-label={whole}>
      {[...whole].map((letter, n) => {
        const more = n < from || n >= from + end.letters.length;
        // Each letter is the one it was while it was played, so that it moves over and does not begin anew.
        const key = n - from - game.before;
        return <Tile key={key} name={more ? undefined : `letter-${key}`} from={`seat-${game.last!.seat}`} letter={letter} state={more ? 'more' : ''} />;
      })}
    </div>
  );
}

function View({ game, yourTurn, moves, play, seats, over, hint, table }: Props) {
  const kit = useKit();
  const { o, letters, last, told, end } = game;
  const [draft, setDraft] = useState('');
  const [front, setFront] = useState(false);
  // Each turn starts at the end: on one device the next player did not choose the front.
  // It comes before the hint, which may be for the front. All of it before the page is
  // drawn, so that quick typing never meets the choices of the turn before.
  useLayoutEffect(() => {
    setDraft('');
    setFront(false);
    // Enter would still press the place the last player used.
    document.querySelector<HTMLElement>('.next:focus')?.blur();
  }, [table.n]);
  useLayoutEffect(() => {
    if (!hint?.add) return;
    setDraft(hint.add);
    setFront(hint.front === true);
  }, [hint]);

  const both = o.front && letters !== '';
  const inFront = both && front;
  const mine = yourTurn && !told;
  const canAdd = mine && !!moves?.some((move) => move.add);
  const canChallenge = mine && !!moves?.some((move) => move.challenge);
  const send = (letter: string) => void play(inFront ? { add: letter, front: true } : { add: letter });
  const press = (letter: string) => {
    if (letter === draft) return send(letter);
    kit.sound('tap');
    setDraft(letter);
  };
  useLayoutEffect(() => {
    if (!mine) return;
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
      if (event.key === 'Backspace') setDraft('');
      else if (event.key === 'ArrowLeft' && both) setFront(true);
      else if (event.key === 'ArrowRight' && both) setFront(false);
      // On a button reached with Tab, Enter presses that; on one that was clicked before, it does not.
      else if (event.key === 'Enter' && draft && !(event.target as HTMLElement).matches?.('button:focus-visible')) send(draft);
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const slot = (atFront: boolean) => {
    const on = mine && inFront === atFront;
    const letter = on ? draft : '';
    const inner = <><Part name={letter ? 'tile' : 'slot'} />{letter && <span>{letter}</span>}</>;
    const use = both ? () => (on && draft ? send(draft) : setFront(atFront)) : () => draft && send(draft);
    const can = canAdd && (both || !!draft);
    return (
      <button key={atFront ? 'front' : 'end'} type="button" class="next" data-on={on || undefined} data-can={can || undefined} disabled={!can} onClick={use} aria-label={`${atFront ? 'In front' : 'At the end'}${letter ? `: ${letter}. Tap to add it` : ''}`}>
        {inner}
      </button>
    );
  };
  const challenged = last && nameOf(seats, last.seat);
  const count = told ? (end!.word || end!.letters).length : letters.length + (both ? 2 : 1);
  // An address in a style counts from the style sheet, so it is a whole one.
  const tile = kit.skin.parts.tile && `url("${new URL(kit.skin.parts.tile.url, document.baseURI).href}")`;
  return (
    <div class="ghostly" style={{ '--n': Math.max(5, count), '--half': Math.ceil(count / 2), '--tile-art': tile }} data-long={count > 10 || undefined} data-told={told || undefined}>
      <div class="stage">
        <div class="ghost" data-out={told || undefined}><Part key={letters.length} name="ghost" class="calm" /><Part name="ghost-boo" class="boo" /></div>
        {told ? (
          <Told game={game} end={end!} />
        ) : (
          <div class="row" role="group" aria-label={letters ? `The letters so far: ${[...letters].join(' ')}` : 'No letters yet'}>
            {both && slot(true)}
            {[...letters].map((letter, n) => (
              <Tile key={n - game.before} name={`letter-${n - game.before}`} from={`seat-${last!.seat}`} letter={letter} state={n === (last!.front ? 0 : letters.length - 1) ? 'last' : ''} label={letter} />
            ))}
            {slot(false)}
          </div>
        )}
        {told ? <h2>{headline(game)}</h2> : <p class="did">{last ? <><b>{nameOf(seats, last.seat)}</b> added {letters.at(last.front ? 0 : -1)!.toUpperCase()}{o.front && letters.length > 1 ? (last.front ? ' in front' : ' at the end') : ''}</> : end ? <>Last round: <b>{(end.word || end.letters).toUpperCase()}</b>{end.word ? '' : ', no word'}</> : 'The first letter can be any'}</p>}
        <p class="heard" aria-live="polite">{heard(game, seats)}</p>
        {told && (
          <div class="told">
            <p>{toll(game, seats)}</p>
            <div class="toll">{isOut(game, end!.loser) && <Part name="ghost" />}<Stamps game={game} of={end!.loser} fresh /></div>
            {!over && <Button kind="main" class="go" data-hint={hint?.go || undefined} data-can={yourTurn || undefined} disabled={!yourTurn} onClick={() => void play({ go: true })}>Next round</Button>}
          </div>
        )}
      </div>
      <div class="foot">
        {!told && (
          <>
            <div class="does">
              <Button class="challenge" data-hint={hint?.challenge || undefined} data-can={canChallenge || undefined} disabled={!canChallenge} onClick={() => void play({ challenge: true })}>Challenge{last && letters.length > 1 ? (challenged === 'You' ? '' : ` ${challenged}`) : ''}</Button>
              <Button class="add" data-can={(canAdd && !!draft) || undefined} disabled={!canAdd || !draft} onClick={() => send(draft)}>{draft && mine ? `Add ${draft.toUpperCase()}` : 'Add'}</Button>
            </div>
            <Keyboard onKey={press} mark={(letter) => (mine && letter === draft ? 'chosen' : undefined)} enter={false} back={false} disabled={!canAdd} />
          </>
        )}
      </div>
    </div>
  );
}

/** Beside a player's name: their letters, or that they are out. */
function Extra({ game, of }: Props & { of: number }) {
  return isOut(game, of) ? <span class="gone"><Part name="ghost" />Out</span> : <Stamps game={game} of={of} />;
}

function status({ game, yourTurn, seat, seats, turn }: Props): string | null {
  if (game.told) {
    const next = begins(game);
    return isYou(seats, next) ? 'You begin the next round' : `${seats[next]!.name} begins the next round`;
  }
  // On one device everyone reads whose turn it is.
  if (seat === null || !yourTurn || !isYou(seats, turn[0]!)) return null;
  if (!game.letters) return 'Your turn: begin with any letter';
  return game.letters.length > 1 ? 'Your turn: add a letter, or challenge' : 'Your turn: add a letter';
}

export default defineView<State, Move>({ View, Extra, status, ends: 3600, hint: true });
