// The grid, the clue being answered, and a keyboard. Which square is chosen,
// and whether you go across or down, is the player's own; the rest is the game's.
import { useEffect, useRef, useState } from 'preact/hooks';
import { defineView, Icon, Keyboard, Part, useKit, useQueue, type PlayProps } from '../../kit/web/index.ts';
import type { Action, Paper, View as Game, Word } from './rules.ts';

type Props = PlayProps<Game, Action>;

const SIGNS = {
  tell: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.5 1 1.300 1 2.100h5c0-.8.4-1.600 1-2.100A6 6 0 0012 3z',
  check: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500M8.300 11.200l2 2 3.700-4.200',
};
const nameOf = ({ number, down }: Word) => `${number} ${down ? 'down' : 'across'}`;
const textOf = (cells: string, word: Word) => word.cells.map((at) => cells[at]).join('');
/** The quotation marks of a printed page. */
const typeset = (text: string) => text.replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s(“])'/g, '$1‘').replace(/'/g, '’');
const openIn = (cells: string, word: Word) => word.cells.filter((at) => cells[at] === '.');

/** Letters show as soon as they are typed, while they wait to be sent. */
function useLine({ play, yourTurn }: Props): { waiting: Action[]; send(action: Action): void } {
  const [waiting, setWaiting] = useState<Action[]>([]);
  const queue = useQueue(async (action: Action) => {
    // What was typed before someone else finished is of no use any more.
    const taken = yourTurn && (await play(action));
    setWaiting((all) => all.slice(1));
    return taken;
  });
  return {
    waiting,
    send(action) {
      // The queue leaves out the same once more, as when Check is tapped twice.
      setWaiting((all) => (JSON.stringify(all.at(-1)) === JSON.stringify(action) ? all : [...all, action]));
      queue(action);
    },
  };
}

function View(props: Props) {
  const { game, seat, seats, over, last, table, yourTurn } = props;
  const { board, shared } = game;
  const { size, words, sure, told, wrong, by, hand, check, help, answer } = board;
  const kit = useKit();
  const { waiting, send } = useLine(props);
  /** The letters, with those that are still on their way. */
  let cells = board.cells;
  for (const one of waiting) {
    const letter = one.do === 'set' ? one.letter : one.do === 'clear' ? '.' : null;
    if (letter && 'at' in one) cells = cells.slice(0, one.at) + letter + cells.slice(one.at + 1);
  }

  const [{ at, down }, setPlace] = useState({ at: openIn(cells, words[0]!)[0] ?? words[0]!.cells[0]!, down: false });
  const [listing, setListing] = useState(false);
  const [sureToGive, setSureToGive] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const n = words.findIndex((one) => one.down === down && one.cells.includes(at));
  const word = words[n]!;

  const go = (to: number, way = down) => {
    setPlace({ at: to, down: way });
    setSureToGive(false);
  };
  const goWord = (one: Word) => {
    go(openIn(cells, one)[0] ?? one.cells[0]!, one.down);
    setListing(false);
  };
  /** The next word, or the next with a gap in it. */
  const wordAfter = (step: number, gaps = false, now = cells) => {
    for (let k = 1; k <= words.length; k++) {
      const one = words[(n + step * k + words.length * k) % words.length]!;
      if (!gaps || openIn(now, one).length) return one;
    }
    return word;
  };
  useEffect(() => {
    const [first] = words;
    setPlace({ at: openIn(board.cells, first!)[0] ?? first!.cells[0]!, down: false });
    setListing(false);
  }, [table.round]);

  const tapSquare = (to: number) => {
    kit.sound('tap');
    go(to, to === at ? !down : down);
  };
  /** To the next gap of this word, or of the next word that has one. */
  const onward = (now: string) => {
    const place = word.cells.indexOf(at);
    const gaps = openIn(now, word);
    if (gaps.length) return go(gaps.find((one) => word.cells.indexOf(one) > place) ?? gaps[0]!);
    const one = wordAfter(1, true, now);
    const [gap] = openIn(now, one);
    if (gap !== undefined) go(gap, one.down);
  };
  // A letter that was shown, or checked and right, is done with: what is typed next belongs after it.
  const known = useRef(sure);
  useEffect(() => {
    const done = sure.includes(at) && !known.current.includes(at);
    known.current = sure;
    if (done) onward(cells);
  }, [sure.join()]);

  const type = (letter: string) => {
    const place = word.cells.indexOf(at);
    const was = cells[at];
    const next = sure.includes(at) || was === letter ? cells : cells.slice(0, at) + letter + cells.slice(at + 1);
    if (next !== cells) send({ do: 'set', at, letter });
    // Over letters that are there the hand goes on square by square; else to the next gap.
    if (was !== '.' && place + 1 < word.cells.length) return go(word.cells[place + 1]!);
    onward(next);
  };
  const rubOut = () => {
    const able = (one: number) => cells[one] !== '.' && !sure.includes(one);
    if (able(at)) return send({ do: 'clear', at });
    const before = word.cells[word.cells.indexOf(at) - 1];
    if (before === undefined) return;
    go(before);
    if (able(before)) send({ do: 'clear', at: before });
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    const on = event.target as HTMLElement;
    const other = on.closest('button, a, input, select');
    // Space and Enter belong to a button that has the focus.
    if ((event.key === ' ' || event.key === 'Enter') && other && !other.classList.contains('square')) return;
    if (event.key.startsWith('Arrow')) {
      const along = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      const step = (along ? size : 1) * (event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1);
      if (along !== down) go(at, along);
      else {
        let to = at + step;
        const inside = (one: number) => one >= 0 && one < cells.length && (along || Math.floor(one / size) === Math.floor(at / size));
        while (inside(to) && cells[to] === '#') to += step;
        if (inside(to)) go(to);
      }
    } else if (event.key === ' ') go(at, !down);
    else if (event.key === 'Enter') goWord(wordAfter(event.shiftKey ? -1 : 1));
    else if (event.key === 'Delete' && yourTurn) {
      if (cells[at] !== '.' && !sure.includes(at)) send({ do: 'clear', at });
    } else return;
    event.preventDefault();
  };
  useEffect(() => {
    const on = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  // Whoever moves by the keyboard keeps the focus on the chosen square.
  useEffect(() => {
    const focus = document.activeElement;
    if (focus?.classList.contains('square') && root.current?.contains(focus)) root.current.querySelector<HTMLElement>(`[data-at="${at}"]`)?.focus({ preventScroll: true });
  }, [at]);

  // The clue in hand is seen in the list; once it is over, the answers are read from the top.
  useEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('.lists');
    const now = list?.querySelector<HTMLElement>('[aria-current=true]');
    if (!list) return;
    if (over) list.scrollTop = 0;
    else if (now) {
      const box = list.getBoundingClientRect(), row = now.getBoundingClientRect();
      if (row.top < box.top || row.bottom > box.bottom) list.scrollTop += row.top - box.top - (box.height - row.height) / 2;
    }
  }, [word.number, word.down, listing, !over]);

  const pictures = Object.fromEntries(['square', 'block', 'board'].map((name) => [`--${name}`, urlOf(kit.skin.parts[name]?.url)]));
  const mine = last && (shared || last.seat === seat) ? last.notes : [];
  const done = answer && cells === answer ? [...cells].flatMap((one, k) => (one === '#' ? [] : [k])) : mine.filter((note) => note.kind === 'score').flatMap((note) => (note.data as { cells: number[] }).cells);
  const together = shared && seats.length > 1;
  const others = together ? hand.slice(0, seats.length).map((square, who) => (who === seat ? -1 : square)) : [];
  const mayTell = help && shared && !over;
  const mayGive = !help && seats.length === 1 && !over;

  return (
    <div class="crossword" ref={root} style={{ ...pictures, '--n': size }} data-listing={listing || over ? '' : undefined} data-over={over ? '' : undefined}>
      <div class="paper">
        <div class="grid" role="group" aria-label={`Crossword, ${size} by ${size}`}>
          {[...cells].map((one, k) => {
            if (one === '#') return <i key={k} class="block" />;
            const letter = one === '.' ? '' : one;
            const missed = answer && one !== answer[k] ? answer[k] : null;
            const bad = wrong.includes(k) && cells[k] === board.cells[k];
            const label = [letter ? letter.toUpperCase() : 'empty', `row ${Math.floor(k / size) + 1}, column ${(k % size) + 1}`, bad ? 'wrong' : told.includes(k) ? 'shown' : sure.includes(k) ? 'right' : ''].filter(Boolean).join(', ');
            const number = words.find((each) => each.cells[0] === k)?.number;
            const who = others.indexOf(k);
            return (
              <button
                key={k} type="button" data-at={k} data-can={!over || undefined} tabIndex={k === at ? 0 : -1} aria-label={label} aria-pressed={k === at}
                class={`square${!over && word.cells.includes(k) ? ' lit' : ''}${!over && k === at ? ' chosen' : ''}${sure.includes(k) || answer === cells ? ' sure' : ''}${bad ? ' bad' : ''}`} data-hand={together && by[k]! >= 0 ? by[k] : undefined}
                onMouseDown={(event) => event.preventDefault()} onClick={() => tapSquare(k)}
              >
                {number && <small>{number}</small>}
                {letter && !missed && <Letter key={letter} letter={letter} />}
                {missed && <Letter letter={missed} class="missed" />}
                {told.includes(k) && <b class="told" />}
                {who >= 0 && <b class="theirs" data-hand={who} />}
                {done.includes(k) && <b key={last?.n} class="done" style={{ '--late': answer ? (k % size) + Math.floor(k / size) : done.indexOf(k) }} />}
              </button>
            );
          })}
        </div>
        <Part name="beside" class="beside" />
      </div>

      <div class="now">
        <div class="tools">
          <h3>{over ? 'Answers' : nameOf(word)}</h3>
          {!over && <Tool class="to-list" text={listing ? 'Keys' : 'Clues'} can onTap={() => setListing(!listing)}><Icon name="list" /></Tool>}
          {check === 'ask' && !over && <Tool text="Check" can={yourTurn && [...cells].some((one, k) => one !== '.' && one !== '#' && !sure.includes(k) && !(wrong.includes(k) && one === board.cells[k]))} onTap={() => send({ do: 'check' })}><Sign of="check" /></Tool>}
          {mayTell && <Tool text="Letter" label="Show the letter in this square" can={yourTurn && !sure.includes(at)} onTap={() => send({ do: 'tell', at })}><Sign of="tell" /></Tool>}
          {mayGive && <Tool class={sureToGive ? 'sure-to' : ''} text={sureToGive ? 'Sure?' : 'Give up'} can={yourTurn} onTap={() => (sureToGive ? send({ do: 'give' }) : setSureToGive(true))}><Icon name="flag" /></Tool>}
        </div>
        {!over && (
          <div class="clue">
            <button type="button" class="step" data-can aria-label="The clue before" onClick={() => goWord(wordAfter(-1))}><Icon name="back" /></button>
            <button type="button" class="said" data-can aria-label={`${nameOf(word)}, ${word.cells.length} letters: ${word.clue}. Tap to switch between across and down`} onClick={() => tapSquare(at)}>
              <span aria-live="polite">{typeset(word.clue)}</span>
            </button>
            <button type="button" class="step next" data-can aria-label="The next clue" onClick={() => goWord(wordAfter(1))}><Icon name="back" /></button>
          </div>
        )}
      </div>

      <div class="lists">
        {[false, true].map((way) => (
          <section key={`${way}`}>
            <h3>{way ? 'Down' : 'Across'}</h3>
            <ol>
              {words.filter((one) => one.down === way).map((one) => (
                <li key={one.number}>
                  <button type="button" data-can={!over || undefined} disabled={!!over} aria-current={!over && one === word} class={!over && cells.includes('.') && !openIn(cells, one).length && !one.cells.some((k) => wrong.includes(k)) ? 'full' : ''} onClick={() => goWord(one)}>
                    <b>{one.number}</b>
                    <span>{typeset(one.clue)}{answer && <em>{textOf(answer, one)}</em>}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      {!over && <div class="keys" onMouseDown={(event) => event.preventDefault()}><Keyboard onKey={(key) => (key === 'Backspace' ? rubOut() : type(key))} enter={false} disabled={!yourTurn} /></div>}
    </div>
  );
}

const urlOf = (url = '') => `url("${new URL(url, document.baseURI).href}")`;
/** A letter is a picture of its shape and of the stuff it is made of. Its colour says who wrote it, and what is known of it. */
function Letter({ letter, class: extra = '' }: { letter: string; class?: string }) {
  const kit = useKit();
  return <span class={`glyph ${extra}`} aria-hidden="true" style={{ '--shape': urlOf(kit.skin.parts[`letter-${letter}`]?.url) }} />;
}
const Sign = ({ of }: { of: keyof typeof SIGNS }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[of]} /></svg>;
function Tool({ text, label, can, onTap, children, class: extra = '' }: { text: string; label?: string; can: boolean; onTap(): void; children: preact.ComponentChildren; class?: string }) {
  return (
    <button type="button" class={`tool ${extra}`} data-can={can || undefined} disabled={!can} aria-label={label} onClick={onTap}>
      {children}
      <span>{text}</span>
    </button>
  );
}

function status({ game, last, over, seat, yourTurn }: Props): string {
  const { cells, wrong, check } = game.board;
  if (over) return '';
  if (seat !== null && !yourTurn) return 'Waiting for the others';
  const full = !cells.includes('.');
  if (check === 'ask' && last?.notes.some((note) => note.kind === 'right')) return 'All right so far';
  if (check !== 'none' && wrong.length) return wrong.length === 1 ? 'One letter is wrong' : `${wrong.length} letters are wrong`;
  return full ? `Full, but something is wrong${check === 'ask' ? '. Check shows where' : ''}` : '';
}

/** In a race, how far along each is; together, how many letters each has written. */
function Extra({ game, of }: Props & { of: number }) {
  const { progress, shared, written } = game;
  if (progress.length === 1) return null;
  if (shared) return <span class="wrote"><i data-hand={of} aria-hidden="true" /><span>{written[of]} <span class="unit">{written[of] === 1 ? 'letter' : 'letters'}</span></span></span>;
  const { done, of: all } = progress[of]!;
  return (
    <>
      <span class="along" aria-hidden="true"><i style={{ width: `${(100 * done) / all}%` }} /></span>
      <span>{done} of {all}</span>
    </>
  );
}

export default defineView<Game, Action>({ View, Extra, status, timed: true, ends: 1700 });
