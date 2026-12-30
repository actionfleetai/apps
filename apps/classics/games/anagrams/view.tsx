// The paper with a place for every word, and under it the letters: tap them up
// into a word. Which letters lie in the word, and in what order the rest lie, is
// the player's own until the word is sent.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, clockText, defineView, Icon, Part, Tile, useKit, useStatus, useTicker, type PlayProps } from '../../kit/web/index.ts';
import { fitWords } from './paper.ts';
import { add, EMPTY, pressesButton, takeOut, tileFor, tilesOf, type Row } from './row.ts';
import type { Move, Seen, Slot, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const hits = (seen: Seen) => seen.slots.filter(({ got }) => got).length;
const mixed = (list: number[]): number[] => {
  const out = [...list];
  for (let n = out.length - 1; n > 0; n--) {
    const k = Math.floor(Math.random() * (n + 1));
    [out[n], out[k]] = [out[k]!, out[n]!];
  }
  return out;
};

// ---------- the paper ----------

function Word({ slot, n, now, passed, again }: { slot: Slot; n: number; now: boolean; passed: boolean; again: boolean }) {
  const text = slot.word ?? slot.given;
  const how = slot.got ? 'got' : slot.word ? 'missed' : now ? 'now' : passed ? 'passed' : '';
  const said = slot.got ? text : slot.word ? `${text}, missed` : `${slot.length} letters${text ? `, begins with ${[...text].join(' ')}` : ''}${passed ? ', passed' : ''}`;
  return (
    <div class={`word ${how}${again ? ' again' : ''}`} role="listitem" aria-label={said} aria-current={now || undefined} data-fly={slot.got ? `word-${n}` : undefined} data-from="made">
      {Array.from({ length: slot.length }, (_, at) => <i key={at} class={at < slot.given.length ? 'given' : undefined}>{text[at] ?? ''}</i>)}
    </div>
  );
}

function Words({ seen, again }: { seen: Seen; again: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [[wide, high], setSize] = useState([0, 0]);
  useLayoutEffect(() => {
    const measure = () => setSize([box.current!.clientWidth, box.current!.clientHeight]);
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    measure();
    return () => watch.disconnect();
  }, []);
  const lengths = seen.slots.map(({ length }) => length).join();
  const { size, lines, line, gap } = useMemo(() => fitWords(seen.slots.map(({ length }) => length), wide, high, seen.mode === 'untangle'), [lengths, wide, high, seen.mode]);
  const columns = Array.from({ length: Math.ceil(seen.slots.length / lines) }, (_, c) => seen.slots.slice(c * lines, (c + 1) * lines));
  return (
    <div class="words" ref={box} role="list" aria-label="Words to find" style={{ '--s': `${Math.floor(size * 10) / 10}px`, '--line': Math.floor(line * 100) / 100, '--between': Math.floor(gap * 100) / 100 }}>
      {columns.map((column, c) => (
        <div key={c} role="presentation">
          {column.map((slot, k) => {
            const n = c * lines + k;
            return <Word key={n} n={n} slot={slot} now={seen.now === n} passed={seen.passed.includes(n)} again={!!again && slot.word === again} />;
          })}
        </div>
      ))}
    </div>
  );
}

function TimeLeft({ table, now }: Props) {
  const kit = useKit();
  const runs = table.wakes > 0 && !table.paused;
  const left = Math.max(0, table.wakes - (table.paused || now()));
  useTicker(left < 11_000 ? 100 : 250, runs);
  const beat = runs && left < 10_000 ? Math.ceil(left / 1000) : 0;
  useEffect(() => {
    if (beat) kit.sound('tick');
  }, [beat]);
  return table.wakes ? <span class="time" data-low={left < 10_000 || undefined} role="timer" aria-label="Time left">{clockText(left)}</span> : null;
}

/** The time, how far along it is, the points, and the way out. */
function Top(props: Props) {
  const { game: { board: seen, shared }, over } = props;
  const find = seen.mode === 'find';
  const of = find ? seen.most : seen.slots.length;
  const done = Math.min(1, (find ? seen.points : hits(seen)) / of);
  const reached = seen.points >= seen.goal;
  const before = useRef(seen.points);
  const more = seen.points - before.current;
  useEffect(() => void (before.current = seen.points), [seen.points]);
  const [gain, setGain] = useState({ n: 0, more: 0 });
  useEffect(() => {
    if (more > 0) setGain(({ n }) => ({ n: n + 1, more }));
  }, [seen.points]);
  return (
    <div class="top">
      {!over && <TimeLeft {...props} />}
      <div class="bar-so-far" role="img" aria-label={find ? `${seen.points} of ${of} points${shared ? `, the goal is ${seen.goal}` : ''}` : `${hits(seen)} of ${of} words`}>
        <b style={{ width: `${done * 100}%` }} />
        {find && shared && (
          <svg viewBox="0 0 12 18" style={{ left: `${(seen.goal / of) * 100}%` }} data-reached={reached || undefined}>
            <path d="M2 18V1" />
            <path d="M2 1h9l-3 3.500 3 3.500H2z" />
          </svg>
        )}
      </div>
      <span class="points">
        <b>{seen.points}</b> {seen.points === 1 ? 'point' : 'points'}
        {gain.more > 0 && <em key={gain.n} aria-hidden="true">+{gain.more}</em>}
      </span>
      {find && <Finish {...props} />}
    </div>
  );
}

const hasAsked = ({ game: { board: seen, shared }, seat }: Props) => shared && seat !== null && seen.asked.includes(seat);
function Finish(props: Props) {
  const { yourTurn, over, play } = props;
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 2500);
    return () => clearTimeout(timer);
  }, [sure]);
  if (!yourTurn || over || hasAsked(props)) return null;
  return <button type="button" class="enough" data-can data-sure={sure || undefined} aria-label={sure ? 'Tap again to finish' : undefined} onClick={() => (sure ? void play({ done: true }) : setSure(true))}>{sure ? 'Tap again' : 'Finish'}</button>;
}

/** Under the words: the bonus words. */
function Foot(props: Props) {
  const { game: { board: seen }, seats, over } = props;
  if (seen.mode === 'untangle') return null;
  const missed = seen.slots.length - hits(seen);
  return (
    <p class="foot-line">
      {!over && hasAsked(props) ? `Waiting for ${plural(seats.length - seen.asked.length, 'other')}`
        : seen.bonus.length ? <><b>Bonus</b> {[...seen.bonus].reverse().join(', ')}</>
          : over ? (missed ? `${hits(seen)} found, ${missed} missed` : 'Every word found') : 'Rarer words are a bonus'}
    </p>
  );
}

// ---------- the letters ----------

function Letters(props: Props & { onAgain(word: string): void }) {
  const { game: { board: seen }, play, yourTurn, onAgain } = props;
  const kit = useKit();
  const { letters } = seen;
  const find = seen.mode === 'find';
  const [order, setOrder] = useState(() => [...letters].map((_, n) => n));
  const [row, setRow] = useState(EMPTY);
  /** Counted, so that a second refusal shakes the row again. */
  const [refusals, setRefusals] = useState(0);
  const dealt = useRef(letters);
  if (dealt.current !== letters) {
    // Another jumble lies here now: nothing of the last one stays.
    dealt.current = letters;
    setOrder([...letters].map((_, n) => n));
    setRow(EMPTY);
  }

  const fixed: number[] = [];
  for (const letter of find ? '' : seen.slots[seen.now]!.given) fixed.push([...letters].findIndex((one, n) => one === letter && !fixed.includes(n)));
  const word = tilesOf(row, fixed);
  const spell = (tiles: number[]) => tiles.map((n) => letters[n]).join('');

  // A letter given away can fill the word up with letters that were only tried: there is no last one to tap then.
  useEffect(() => {
    if (fixed.length && word.length === letters.length) setRow(EMPTY);
  }, [fixed.length]);

  // The page takes one move at a time, and fingers are faster: words wait in line.
  const line = useRef(Promise.resolve());
  const latest = useRef(play);
  latest.current = play;
  const send = (tiles: Row['tiles']) => {
    const text = spell(tilesOf({ tiles, state: 'open' }, fixed));
    const sent: Row = { tiles, state: 'sent' };
    setRow(sent);
    line.current = line.current.then(async () => {
      const taken = await latest.current({ word: text });
      // By now the next word may lie there. It stays.
      setRow((now) => (now !== sent ? now : taken ? EMPTY : { tiles, state: 'refused' }));
      if (!taken) {
        setRefusals((n) => n + 1);
        onAgain(text);
      }
      // The next one goes once the page shows this one.
      await new Promise((done) => setTimeout(done));
    });
  };
  /** A tile that moves is drawn anew. Whoever works with the keyboard goes on from the next one, not from the top of the page. */
  const holdFocus = () => {
    const row = document.activeElement?.closest('.tile:focus-visible')?.closest('.made, .rack');
    if (row) requestAnimationFrame(() => (row.querySelector<HTMLElement>('button.tile') ?? document.querySelector<HTMLElement>('.made button.tile'))?.focus());
  };
  const put = (n: number, typed: boolean) => {
    // The next jumble is not here yet.
    if (!find && row.state === 'sent') return;
    kit.sound('tap');
    const next = add(row, n, typed);
    if (!find && tilesOf(next, fixed).length === letters.length) send(next.tiles);
    else setRow(next);
  };
  const back = (n = word.at(-1)) => {
    if (n === undefined || fixed.includes(n) || row.state === 'sent') return;
    kit.sound('tap');
    setRow(takeOut(row, n));
  };
  const shuffle = () => {
    kit.sound('slide');
    setOrder((was) => {
      let next = mixed(was);
      for (let n = 0; n < 5 && spell(next) === spell(was); n++) next = mixed(was);
      return next;
    });
  };
  const ready = find && row.state !== 'sent' && word.length >= seen.shortest;

  const press = (key: string): boolean => {
    if (key === 'Enter') void (word.length && row.state !== 'sent' && send(row.tiles));
    else if (key === 'Backspace') back();
    else if (key === 'Escape') setRow(EMPTY);
    else if (key === ' ') shuffle();
    else {
      const n = tileFor(key, row, fixed, letters, order);
      if (n >= 0) put(n, true);
      else return /^[a-z]$/i.test(key);
    }
    return true;
  };
  const call = useRef(press);
  call.current = press;
  useEffect(() => {
    if (!yourTurn) return;
    const hear = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
      const at = event.target as HTMLElement;
      if (at.matches?.('input, textarea, select')) return;
      if (pressesButton(event.key, at.matches?.('button:focus-visible'))) return;
      // Whoever types lets go of the button they clicked: Enter is for the word again.
      if (/^[a-z]$/i.test(event.key) && at.matches?.('button')) at.blur();
      if (call.current(event.key)) event.preventDefault();
    };
    addEventListener('keydown', hear);
    return () => removeEventListener('keydown', hear);
  }, [yourTurn]);

  const tile = (n: number, up: boolean) => {
    const stays = fixed.includes(n);
    const letter = letters[n]!;
    return (
      <Tile
        key={`${letters}-${n}`} name={`${letters}-${n}`} letter={letter} state={stays ? 'given' : ''} can={yourTurn && !stays} onTap={stays || !yourTurn ? undefined : () => {
          holdFocus();
          if (up) back(n);
          else put(n, false);
        }}
        label={stays ? `${letter}, given` : up ? `${letter}, take it out` : letter}
      >
        <Part name={stays ? 'tile-given' : 'tile'} />
      </Tile>
    );
  };
  const places = (tiles: (number | undefined)[], up: boolean) => tiles.map((n, k) => (
    <div key={k} class="place">
      <Part name="well" />
      {n !== undefined && tile(n, up)}
    </div>
  ));
  return (
    <div class="letters">
      <div key={refusals} class={`made${row.state === 'refused' ? ' wrong' : ''}`} data-spot="made" role="group" aria-label={`Your word: ${spell(word) || 'empty'}`}>
        {places([...letters].map((_, k) => word[k]), true)}
      </div>
      <div class="rack" role="group" aria-label="Letters">
        {places(order.map((n) => (word.includes(n) ? undefined : n)), false)}
      </div>
      <div class="does">
        <Button icon="close" aria-label="Clear the word" title="Clear the word" data-can={(yourTurn && word.length > fixed.length) || undefined} disabled={!yourTurn || word.length <= fixed.length} onClick={() => setRow(EMPTY)} />
        <Button data-can={yourTurn || undefined} disabled={!yourTurn} onClick={shuffle}><Icon name="again" />Shuffle</Button>
        <Button data-can={yourTurn || undefined} disabled={!yourTurn} aria-label="A letter, for a point" title="A letter, for a point" onClick={() => play({ help: true })}><Icon name="hint" />Letter</Button>
        {find ? (
          <Button class="enter" data-can={(yourTurn && ready) || undefined} disabled={!yourTurn || !ready} onClick={() => send(row.tiles)}>Enter</Button>
        ) : (
          <Button data-can={(yourTurn && hits(seen) < seen.slots.length - 1) || undefined} disabled={!yourTurn || hits(seen) >= seen.slots.length - 1} onClick={() => play({ pass: true })}>Pass</Button>
        )}
      </div>
    </div>
  );
}

/** In place of the letters, once there is nothing more to find. */
function After({ game, seats, side, over }: Props) {
  const { board: seen, everyone, progress, shared } = game;
  const long = over && seen.mode === 'find' ? seen.slots.at(-1)!.word! : '';
  if (!long && shared) return null;
  return (
    <div class="after">
      {!over && <p>What the others found is shown at the end</p>}
      {long && (
        <div class="long" role="img" aria-label={`All the letters: ${long}`}>
          {[...long].map((letter, n) => <div key={n} class="place"><Tile letter={letter}><Part name="tile" /></Tile></div>)}
        </div>
      )}
      {everyone.length > 0 && (
        <ul>
          {everyone.map((words, n) => n !== side && (
            <li key={n}>
              <b>{seats[n]!.name}</b>
              <span>{plural(progress[n]!.score!, 'point')}, {plural(words.length, 'word')}{words.length > 0 && `: ${[...words].sort((a, b) => b.length - a.length).slice(0, 3).join(', ')}`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function View(props: Props) {
  const { game, yourTurn, over, table } = props;
  const kit = useKit();
  const seen = game.board;
  // At once: whoever types fast does not wait for the letters to settle.
  useStatus(status(props));
  const [again, setAgain] = useState('');
  useEffect(() => {
    if (!again) return;
    const timer = setTimeout(() => setAgain(''), 900);
    return () => clearTimeout(timer);
  }, [again]);
  const picture = (name: string) => {
    const url = kit.skin.parts[name]?.url;
    return url && `url("${new URL(url, document.baseURI).href}")`;
  };
  // Nobody ponders the letters while the clock stands still.
  return (
    <div class="anagrams" data-mode={seen.mode} data-paused={table.paused > 0 || undefined} style={{ '--letters': seen.mode === 'find' ? seen.letters.length : seen.shortest, '--sheet': picture('sheet'), '--edge': picture('edge') }}>
      <div class="paper">
        <Top {...props} />
        <Words seen={seen} again={again} />
        <Foot {...props} />
      </div>
      {!over && seen.letters && (yourTurn || table.paused || props.seat === null) ? <Letters {...props} onAgain={setAgain} /> : <After {...props} />}
    </div>
  );
}

/** Beside a name in a race: how they are doing. */
function Extra({ game, of, seat, seats }: Props & { of: number }) {
  if (game.shared) return null;
  // Your own paper is ahead of what the others are told, so that both agree.
  const { done, score } = of === seat ? { done: hits(game.board) + game.board.bonus.length, score: game.board.points } : game.progress[of]!;
  return <><b>{seats.length > 4 ? <>{score}<span class="heard"> points</span></> : plural(score!, 'point')}</b>{seats.length < 4 && <span>{plural(done, 'word')}</span>}</>;
}

function status({ game, seat, yourTurn }: Props): string | null {
  const { board: seen, hurry } = game;
  if (seat === null) return null;
  if (!yourTurn) return 'Finished. The others play on';
  const count = `${hits(seen)} of ${seen.slots.length}`;
  if (seen.mode === 'untangle') return hurry ? `${count} done. One more minute` : hits(seen) ? `${count} done` : 'Use all the letters';
  if (!seen.last) return `Words of ${seen.shortest} letters or more. ${game.shared ? `The flag is at ${seen.goal} points` : 'Most points win'}`;
  const { word, points, bonus } = seen.last;
  const now = game.shared && seen.points >= seen.goal && seen.points - points < seen.goal ? 'You reached the flag' : `${count} words`;
  return `${word[0]!.toUpperCase()}${word.slice(1)}: ${bonus ? 'a bonus of ' : ''}${plural(points, 'point')}. ${now}`;
}

export default defineView<Game, Move>({ View, Extra, ends: 1500, points: (n) => plural(n, 'point') });
