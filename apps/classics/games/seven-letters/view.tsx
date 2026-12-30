// The letters on their plate, the word being made, and the words found so far.
// The word and the places of the letters are the player's own; the rules say
// whether a word counts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, clockText, defineView, Icon, Part, still, useKit, useTicker, type PlayProps } from '../../kit/web/index.ts';
import type { Found, Move, Rank, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

/** The longest word that the dictionary has. */
const LONGEST = 15;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const rankAt = (ranks: Rank[], points: number): Rank => ranks.filter((rank) => rank.at <= points).at(-1)!;
/** In a race by the clock only the points decide. */
const goalOf = ({ ranks, shared, timed }: Game): Rank | null => (shared || !timed ? ranks.find((rank) => rank.goal)! : null);
/** Who goes on when `side` stops. */
const restOf = ({ game, seats }: Props, side: number) => {
  const on = seats.filter((_, n) => n !== side && !game.done.includes(n));
  return on.length > 1 ? 'The others play on' : on.length ? `${on[0]!.name} plays on` : 'That ends the game';
};
const hasAll = <span class="all" aria-label="with every letter" role="img">★</span>;

/** The real keyboard. What has the focus by keys keeps Enter and the space bar for itself. */
function useKeys(on: boolean, press: (key: string) => void): void {
  const call = useRef(press);
  call.current = press;
  useEffect(() => {
    if (!on) return;
    const down = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet') || at.matches?.('input, textarea, select')) return;
      if ((event.key === 'Enter' || event.key === ' ') && at.closest?.('button, a, summary')) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!/^([a-z ]|Enter|Backspace)$/.test(key)) return;
      event.preventDefault();
      call.current(key);
    };
    // A button that was tapped gives the focus back, so that Enter then sends the word.
    const tapped = (event: MouseEvent) => {
      if (event.detail && !document.querySelector('.sheet')) (event.target as HTMLElement).closest?.<HTMLElement>('.table button')?.blur();
    };
    addEventListener('keydown', down);
    addEventListener('click', tapped);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('click', tapped);
    };
  }, [on]);
}

/** What is left of the time, and a tick for each of its last ten seconds. */
function Clock({ table, now }: Props) {
  const kit = useKit();
  const runs = table.wakes > 0 && !table.paused;
  useTicker(200, runs);
  const left = Math.max(0, table.wakes - (table.paused || now()));
  const second = Math.ceil(left / 1000);
  useEffect(() => {
    if (runs && second > 0 && second <= 10) kit.sound('tick');
  }, [second]);
  return table.wakes > 0 ? <span class="clock" data-low={left < 20_000 || undefined} aria-label="Time left">{clockText(left)}</span> : null;
}

/** The rank, the points, and how far it is to the flag. */
function Growth(props: Props) {
  const { ranks, points, total, timed } = props.game;
  const rank = rankAt(ranks, points);
  const next = ranks[ranks.indexOf(rank) + 1];
  const goal = goalOf(props.game);
  const share = (n: number) => `${Math.min(100, (n / total) * 100)}%`;
  return (
    <div class="growth">
      <p>
        <b key={rank.name}>{rank.name}</b>
        <span class="num">{count(points, 'point')}</span>
        <small class="num">{next ? `${next.name} at ${next.at}` : `of ${total}`}</small>
        {timed && <Clock {...props} />}
      </p>
      <div class="track" role="img" aria-label={`${points} of ${total} points${goal ? `. ${goal.name}, from ${goal.at} points, wins` : ''}`}>
        <i class="grown" style={{ width: share(points) }} />
        {ranks.slice(1).map((one) => <i key={one.name} class="step" data-on={one.at <= points || undefined} data-goal={one === goal || undefined} style={{ left: share(one.at) }} />)}
      </div>
    </div>
  );
}

function Words({ game }: Props) {
  return (
    <ul class="found" tabIndex={0} aria-label="Words found, the last first">
      {[...game.found].reverse().map(({ word, all, rare, points }) => (
        <li key={word} data-fly={`word-${word}`} data-rare={rare || undefined}>
          {word}
          {all && hasAll}
          <small class="num">{points}</small>
        </li>
      ))}
    </ul>
  );
}

/** Once it is over: every word there was, by length, those that were found with a tick and the names of who did. */
function AllWords({ game, seats, side }: Props) {
  const several = seats.length > 1;
  const lengths = [...new Set(game.words!.map(({ word }) => word.length))].sort((a, b) => a - b);
  return (
    <div class="answers" tabIndex={0} aria-label="All words">
      {lengths.map((length) => (
        <section key={length}>
          <h2>{length} letters</h2>
          <ul>
            {game.words!.filter(({ word }) => word.length === length).sort((a, b) => (a.word < b.word ? -1 : 1)).map(({ word, all, rare, by }) => {
              const yours = game.shared ? by.length > 0 : by.includes(side);
              const finders = several ? by.filter((n) => game.shared || n !== side).map((n) => seats[n]!.name) : [];
              return (
                <li key={word} data-found={yours || undefined} data-rare={rare || undefined}>
                  {yours && <Icon name="check" />}
                  {word}
                  {all && hasAll}
                  {finders.length > 0 && <small>{finders.join(', ')}</small>}
                  <span class="heard">{yours ? ', found' : ', missed'}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Playing(props: Props) {
  const { game, yourTurn, play, over, hint, seats, table, seat, side } = props;
  const { middle, ring, found, ranks, points } = game;
  const kit = useKit();
  const [typed, setTyped] = useState('');
  const [refused, setRefused] = useState(false);
  const [asking, setAsking] = useState(false);
  const [order, setOrder] = useState(() => [...ring]);
  const plate = useRef<HTMLDivElement>(null);
  /** How many words there were as the page opened: those are no news. */
  const known = useRef(found.length);
  const on = yourTurn && !table.paused;

  const word = hint && 'word' in hint ? hint.word : null;
  useEffect(() => {
    if (word) {
      setTyped(word.slice(0, 2));
      setRefused(false);
    } else if (hint) kit.say('There is nothing more that you need: you can finish');
  }, [hint]);
  const dots = word && typed.startsWith(word.slice(0, 2)) ? Math.max(0, word.length - typed.length) : 0;

  const add = (letter: string) => {
    kit.sound('tap');
    setTyped(refused ? letter : (typed + letter).slice(0, LONGEST));
    setRefused(false);
    if (!still()) plate.current?.querySelector(`[data-letter="${letter}"] .part`)?.animate([{ scale: 0.88 }, { scale: 1 }], { duration: 170, easing: 'ease-out' });
  };
  const back = () => {
    if (typed) kit.sound('tap');
    setTyped(typed.slice(0, -1));
    setRefused(false);
  };
  const shuffle = () => {
    kit.sound('slide');
    // Every letter moves on: one that stays looks as if nothing had happened.
    const mixed = [...order];
    for (let n = mixed.length - 1; n > 0; n--) {
      const other = Math.floor(Math.random() * n);
      [mixed[n], mixed[other]] = [mixed[other]!, mixed[n]!];
    }
    setOrder(mixed);
  };
  const enter = async () => {
    if (!typed) return;
    setRefused(false);
    // What is typed while it is on its way begins the next word.
    if (await play({ word: typed })) setTyped((now) => (now.startsWith(typed) ? now.slice(typed.length) : now));
    else setRefused(true);
  };
  useKeys(on, (key) => {
    if (key === 'Enter') void enter();
    else if (key === 'Backspace') back();
    else if (key === ' ') shuffle();
    else if (key === middle || ring.includes(key)) add(key);
    else kit.say(`${key.toUpperCase()} is not one of the letters`);
  });

  const last: Found | undefined = found.length > known.current ? found.at(-1) : undefined;
  const risen = last && rankAt(ranks, points - last.points) !== rankAt(ranks, points) ? rankAt(ranks, points).name : null;
  const goal = goalOf(game);
  const enough = goal !== null && points >= goal.at;
  const others = seats.length > 1;

  if (over) {
    return (
      <div class="letters" data-over>
        <div class="side">
          <Growth {...props} />
          <AllWords {...props} />
        </div>
        <Plate {...{ game, order, plate }} />
      </div>
    );
  }
  return (
    <div class="letters" data-idle={!on || undefined}>
      <div class="side">
        <Growth {...props} />
        <div class="list">
          {asking ? (
            <div class="ask" role="alertdialog" aria-label="Finish">
              <span>{others ? `Stop at ${count(points, 'point')}? ${restOf(props, side)}` : enough ? 'Finish, and see every word?' : `Stop short of ${goal!.name}?`}</span>
              <Button kind={enough || !goal ? 'plain' : 'main'} data-can onClick={() => setAsking(false)}>Go on</Button>
              <Button kind={enough || !goal ? 'main' : 'plain'} data-can onClick={() => { setAsking(false); void play({ finish: true }); }}>Finish</Button>
            </div>
          ) : (
            <div class="tally">
              <span class="num"><b>{found.filter((one) => !one.rare).length}</b> of {game.count}<span> words</span></span>
              {seat !== null && <Button data-can={on || undefined} disabled={!on} class={enough ? 'main' : ''} onClick={() => setAsking(true)}>Finish</Button>}
            </div>
          )}
          <Words {...props} />
        </div>
      </div>
      <div class="making">
        <div class="typed" data-refused={refused || undefined}>
          {typed && yourTurn ? (
            <p key={refused ? 'refused' : 'typed'} aria-label={`Your word: ${typed}`} role="img">
              {[...typed].map((letter, n) => <span key={n} class={letter === middle ? 'must' : ''}>{letter}</span>)}
              {dots > 0 && <span class="dots">{Array.from({ length: dots }, (_, n) => <i key={n} />)}</span>}
            </p>
          ) : last ? (
            <p key={last.word} class="news">
              <b>{last.word}</b>
              {last.all && hasAll}
              <span class="more num">+{last.points}</span>
              <small>{[game.shared && !seats[last.seat]!.you && seats[last.seat]!.name, last.all && `all ${NUMBERS[ring.length + 1]} letters`, risen && !last.all && `now at ${risen}`, last.rare && !last.all && 'a rare one'].filter(Boolean).join(', ')}</small>
            </p>
          ) : (
            <p class="prompt">{seat === null ? '' : yourTurn ? 'Tap letters or type a word' : ''}</p>
          )}
        </div>
        <Plate {...{ game, order, plate, prize: last?.all && !typed }} onTap={on ? add : undefined} />
        <div class="keys">
          <button type="button" class="ctl delete" data-can={(on && !!typed) || undefined} disabled={!on || !typed} aria-label="Delete the last letter" onClick={back}><Icon name="delete" /></button>
          <button type="button" class="ctl shuffle" data-can={on || undefined} disabled={!on} aria-label="Shuffle the letters" onClick={shuffle}><Icon name="again" /></button>
          <button type="button" class="ctl enter" data-can={(on && !!typed) || undefined} disabled={!on || !typed} aria-label="Enter the word" onClick={enter}><Icon name="check" /></button>
        </div>
      </div>
      <p class="heard" aria-live="polite">{last ? `${last.word}, ${count(last.points, 'point')}${last.all ? ', every letter' : ''}${risen ? `. You are at ${risen}` : ''}` : ''}</p>
    </div>
  );
}

function Plate({ game, order, plate, prize, onTap }: { game: Game; order: string[]; plate: { current: HTMLDivElement | null }; prize?: boolean; onTap?(letter: string): void }) {
  const { middle, ring } = game;
  const stone = (letter: string, part: string, place: Record<string, string>, label: string) => (
    <button
      key={letter} type="button" class={`stone ${part}`} data-letter={letter} style={place} data-can={onTap ? true : undefined} disabled={!onTap} aria-label={label}
      onClick={() => onTap?.(letter)}
    >
      <Part name={part} />
      <span>{letter}</span>
    </button>
  );
  return (
    <div class="plate" ref={plate} data-prize={prize || undefined}>
      <Part name="plate" class="under" />
      {stone(middle, 'middle', {}, `${middle}, the middle letter`)}
      {[...ring].map((letter, n) => {
        const turn = (order.indexOf(letter) / ring.length - 0.25) * 2 * Math.PI;
        return stone(letter, `stone-${n + 1}`, { '--x': Math.cos(turn).toFixed(4), '--y': Math.sin(turn).toFixed(4), '--n': String(order.indexOf(letter)) }, letter);
      })}
    </div>
  );
}

/** Another set begins afresh. */
const View = (props: Props) => <Playing key={props.game.middle + props.game.ring} {...props} />;

/** Beside a name, when there are others. */
function Extra({ game, of, seats }: Props & { of: number }) {
  if (seats.length === 1) return null;
  const { points, words } = game.each[of]!;
  return (
    <span class="num" data-done={game.done.includes(of) || undefined}>
      {game.shared ? count(words, 'word') : count(points, 'point')}
      {game.done.includes(of) && <> <Icon name="flag" /><span class="heard">finished</span></>}
    </span>
  );
}

function status(props: Props): string | null {
  const { game, seat, yourTurn, over } = props;
  if (seat === null || over) return null;
  if (!yourTurn) return restOf(props, seat);
  const goal = goalOf(game);
  if (!goal) return 'The most points win';
  const more = goal.at - game.points;
  if (more <= 0) return `${goal.name} reached. Go on, or finish`;
  return `${count(more, 'point')} to ${goal.name}`;
}

export default defineView<Game, Move>({ View, Extra, status, hint: true });
