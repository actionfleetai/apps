// The board with every guess and its marks, and under the thumb the pegs. The
// next guess is made in its own row, below those it is compared with. Its pegs
// are the player's own until they are sent; the rules say whether they are taken.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import type { Code, Guess, Move, View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;

/** The pegs in their order, by the shapes that every skin gives them. */
const SHAPES = ['circle', 'square', 'triangle', 'star', 'cross', 'diamond', 'moon', 'heart'];
const nameOf = (peg: number, kinds: number) => (peg === kinds ? 'empty' : kinds === 10 ? String(peg) : SHAPES[peg]!);
const list = (code: Code, kinds: number) => code.map((peg) => nameOf(peg, kinds)).join(', ');
const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const told = ({ right, near }: Guess) => `${right} in the right hole, ${near} in the wrong hole`;

/** Pegs land, then the marks come one by one; after the last guess the lids go. Your own pegs lie there already. */
const LAND = 420;
const OWN = 160;
const STEP = 130;

function Peg({ peg, kinds }: { peg: number; kinds: number }) {
  if (peg === kinds) return <Part name="empty" />;
  if (kinds < 10) return <Part name={`peg-${SHAPES[peg]}`} />;
  return <><Part name="number" /><b class="digit">{peg}</b></>;
}

function Marks({ of: { right, near }, holes }: { of: { right: number; near: number }; holes: number }) {
  return (
    <span class="marks">
      {Array.from({ length: holes }, (_, n) => (
        <i key={n} style={{ '--n': n }}>{n < right + near && <Part name={n < right ? 'mark-right' : 'mark-near'} />}</i>
      ))}
    </span>
  );
}

/** The guess, or the code, that is being made. */
interface Draft {
  pegs: (number | null)[];
  /** The hole that the next peg goes to. */
  at: number;
  /** Where these pegs are on the board, so that they stay there once sent. */
  row: string;
  yourTurn: boolean;
  /** Takes the peg out, and goes on there. */
  tap(hole: number): void;
}
function Holes({ draft: { pegs, at, row, yourTurn, tap }, kinds }: { draft: Draft; kinds: number }) {
  return (
    <>
      {pegs.map((peg, n) => (
        <button key={n} type="button" class="hole" data-at={(yourTurn && n === at) || undefined} data-can={(yourTurn && peg !== null) || undefined} disabled={!yourTurn} aria-label={`Hole ${n + 1}: ${peg === null ? 'free' : `${nameOf(peg, kinds)}. Take it out`}`} onClick={() => tap(n)}>
          <Part name="hole" />
          {peg !== null && <span class="peg" key={peg} data-fly={`${row}-${n}-${peg}`} data-from={`tray-${peg}`} data-gone={`tray-${peg}`}><Peg peg={peg} kinds={kinds} /></span>}
        </button>
      ))}
    </>
  );
}

interface BoardProps {
  /** Your next guess, on your own board. */
  draft?: Draft | null;
  game: Game;
  of: number;
  holes: number;
  kinds: number;
  guesses: number;
  /** Drawn a second time, beside: its pegs are told apart from those of the first. */
  second?: boolean;
  /** Whose guesses these are, for those who listen. */
  label: string;
}
function Board({ draft, game, of, holes, kinds, guesses, second, label }: BoardProps) {
  const board = game.boards[of]!;
  // What was there when the board was first drawn does not come in again.
  const [first] = useState({ guesses: board.guesses.length, open: board.code !== null });
  return (
    <section class="board-box" aria-label={label} style={{ '--land': `${draft === undefined ? LAND : OWN}ms` }}>
      <div class="try code" role="img" aria-label={board.code ? `The code: ${list(board.code, kinds)}` : 'The code is hidden'}>
        <span class="row-n" />
        {Array.from({ length: holes }, (_, at) => (
          <span key={at} class="hole" style={{ '--n': at }}>
            <Part name="hole" />
            {board.code && <span class={first.open ? 'peg' : 'peg under'}><Peg peg={board.code[at]!} kinds={kinds} /></span>}
            {!board.code ? <span class="peg"><Part name="lid" /></span> : !first.open && <span class="peg off"><Part name="lid" /></span>}
          </span>
        ))}
        <span class="marks" />
      </div>
      <ol class="tries">
        {Array.from({ length: guesses }, (_, n) => {
          const one = board.guesses[n];
          const next = board.playing && n === board.guesses.length;
          return (
            <li key={n} class="try" data-new={(one && n >= first.guesses) || undefined} data-next={next || undefined} data-found={(one && board.found && n === board.guesses.length - 1) || undefined}>
              <span class="row-n" aria-hidden="true">{n + 1}</span>
              {next && draft ? <Holes draft={draft} kinds={kinds} /> : Array.from({ length: holes }, (_, at) => (
                <span key={at} class="hole" aria-hidden="true">
                  <Part name="hole" />
                  {one && <span class="peg" data-fly={`${second ? 'second-' : ''}${of}-${n}-${at}-${one.code?.[at] ?? ''}`} data-from={n >= first.guesses ? `seat-${of}` : undefined}>{one.code ? <Peg peg={one.code[at]!} kinds={kinds} /> : <Part name="lid" />}</span>}
                </span>
              ))}
              <Marks of={one ?? { right: 0, near: 0 }} holes={holes} />
              <span class="heard">{one ? `Guess ${n + 1}: ${one.code ? `${list(one.code, kinds)}. ` : ''}${told(one)}` : `Guess ${n + 1}: ${next ? 'next' : 'free'}`}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The pegs to choose from, for your next guess or for a code: tap pegs, tap Check. */
function useDraft({ game, options, play, hint, yourTurn, me, begin }: Props & { me: number; /** A peg was moved: back to your own board. */ begin(): void }) {
  const kit = useKit();
  const [holes, kinds, repeats] = [options.holes as number, options.kinds as number, options.repeats as boolean];
  const setting = game.setting.length > 0;
  const next = setting ? -1 : game.boards[me]!.guesses.length;
  const none = (): (number | null)[] => Array(holes).fill(null);
  // Pegs chosen for one guess are gone with it.
  const [draft, setDraft] = useState<{ for: number; pegs: (number | null)[]; at: number }>({ for: next, pegs: none(), at: 0 });
  const { pegs, at } = draft.for === next ? draft : { pegs: none(), at: 0 };
  const change = (to: (number | null)[], where: number) => {
    begin();
    setDraft({ for: next, pegs: to, at: where });
  };
  useEffect(() => {
    if (hint) change([...hint.code], 0);
  }, [hint]);

  const full = pegs.every((peg) => peg !== null);
  const spent = (peg: number) => !repeats && pegs.includes(peg) && pegs[at] !== peg;
  const put = (peg: number) => {
    if (!yourTurn) return;
    if (spent(peg)) return kit.say('Every peg in the code is different');
    kit.sound('tap');
    const to = pegs.map((one, n) => (n === at ? peg : one));
    const free = [...to.keys()].map((n) => (at + 1 + n) % holes).find((n) => to[n] === null);
    change(to, free ?? at);
  };
  const tap = (hole: number) => {
    kit.sound('tap');
    change(pegs.map((one, n) => (n === hole ? null : one)), hole);
  };
  const back = () => {
    const hole = pegs[at] !== null ? at : pegs.map((peg) => peg !== null).lastIndexOf(true, at);
    if (hole >= 0) tap(hole);
  };
  const send = () => full && yourTurn && play({ code: pegs as Code });
  const tray = Array.from({ length: kinds + Number(options.gaps) }, (_, peg) => peg);
  const surprise = () => {
    kit.sound('tap');
    const left = [...tray];
    change(pegs.map(() => (repeats ? tray[Math.floor(Math.random() * tray.length)]! : left.splice(Math.floor(Math.random() * left.length), 1)[0]!)), 0);
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => {});
  press.current = (event) => {
    if (!yourTurn || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('.sheet')) return;
    // Shapes count from 1; digits are themselves; the empty hole is the space bar.
    const peg = /^\d$/.test(event.key) ? Number(event.key) - (kinds === 10 ? 0 : 1) : event.key === ' ' && options.gaps ? kinds : -1;
    // A button reached by the keyboard is pressed by it. One that was only clicked is not.
    const button = document.activeElement?.closest('button:focus-visible');
    if (peg >= 0 && peg < tray.length && !(event.key === ' ' && button)) put(peg);
    else if (event.key === 'Backspace') back();
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') change(pegs, (at + (event.key === 'ArrowLeft' ? holes - 1 : 1)) % holes);
    else if (event.key === 'Enter' && !button) send();
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => press.current(event);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  return { draft: { pegs, at, row: `${me}-${next}`, yourTurn, tap }, full, spent, put, send, surprise, tray, setting };
}

function Maker({ me, making, game, options, yourTurn, seat, seats }: Props & { me: number; making: ReturnType<typeof useDraft> }) {
  const { draft, full, spent, put, send, surprise, tray, setting } = making;
  const kinds = options.kinds as number;
  if (setting && !yourTurn) {
    const code = game.boards[1 - me]?.code;
    return (
      <div class="maker">
        {seat !== null && code && (
          <div class="next">
            <p>Your code is set</p>
            <div class="slots">{code.map((peg, n) => <span key={n} class="hole"><Part name="hole" /><span class="peg"><Peg peg={peg} kinds={kinds} /></span></span>)}</div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div class="maker" data-off={!yourTurn || undefined} data-setting={setting || undefined}>
      {setting && (
        <div class="next">
          <p>A code for {seats[1 - me]!.name} to find</p>
          <div class="slots" role="group" aria-label="Your code"><Holes draft={draft} kinds={kinds} /></div>
        </div>
      )}
      <div class="choose">
        <div class="pegs" role="group" aria-label="Pegs">
          {tray.map((peg) => (
            <button key={peg} type="button" class="pick" data-spot={`tray-${peg}`} data-can={(yourTurn && !spent(peg)) || undefined} disabled={!yourTurn} aria-disabled={spent(peg)} aria-label={peg === kinds ? 'Leave it empty' : nameOf(peg, kinds)} onClick={() => put(peg)}>
              <span class="peg"><Peg peg={peg} kinds={kinds} /></span>
            </button>
          ))}
        </div>
        <Button kind="main" class="send" data-can={(full && yourTurn) || undefined} disabled={!full || !yourTurn} onClick={send}>{setting ? 'Set' : 'Check'}</Button>
      </div>
      {setting && <Button kind="quiet" icon="again" data-can onClick={surprise}>A random code</Button>}
    </div>
  );
}

function View(props: Props) {
  const { game, options, seat, side, seats, over, table } = props;
  const kit = useKit();
  const [holes, kinds, guesses] = [options.holes as number, options.kinds as number, options.guesses as number];
  const me = seat ?? side;
  const duel = options.play === 'duel';
  const [shown, setShown] = useState(me);
  useEffect(() => setShown(me), [me, table.round]);
  const making = useDraft({ ...props, me, begin: () => setShown(me) });

  // The marks sound as they come: a right hole is louder than a wrong one.
  const mine = game.boards[me]!.guesses;
  const heard = useRef(mine.length);
  useEffect(() => {
    const one = mine.length > heard.current ? mine.at(-1)! : null;
    heard.current = mine.length;
    if (!one) return;
    const timers = Array.from({ length: one.right + one.near }, (_, n) => setTimeout(() => kit.sound(n < one.right ? 'stone' : 'tap'), (still() ? 0 : OWN) + n * STEP));
    return () => timers.forEach(clearTimeout);
  }, [mine.length]);

  const you = (n: number) => n === me && seats[n]!.you && seats.filter((one) => one.you).length === 1;
  const rest = { game, holes, kinds, guesses };
  const boardOf = (n: number, second = false) => <Board key={`${table.round}-${me}-${n}`} of={n} second={second} draft={n === me ? (over ? null : making.draft) : undefined} label={you(n) ? 'Your guesses' : `${seats[n]!.name}: guesses`} {...rest} />;
  const legend = (n: number) => (
    <p class="legend">{duel && n !== me ? `${seats[n]!.name} looks for ${you(me) ? 'your' : `${seats[me]!.name}’s`} code` : <><Part name="mark-right" /> right hole <Part name="mark-near" /> wrong hole</>}</p>
  );
  const tabs = (
    <div class="tabs" role="tablist" aria-label="Whose guesses">
      {seats.map((one, n) => (
        <button key={n} type="button" role="tab" aria-selected={shown === n} onClick={() => setShown(n)}>{you(n) ? 'You' : one.name}</button>
      ))}
    </div>
  );
  const last = mine.at(-1);
  const board = `url("${new URL(kit.skin.parts.board?.url ?? '', document.baseURI).href}")`;
  return (
    <div class="breaking" data-duel={duel || undefined} data-picks={kinds + Number(options.gaps)} style={{ '--board': board, '--holes': holes, '--lines': guesses + 1, '--step': `${STEP}ms` }}>
      {/* Before both codes are set there is nothing on the boards. */}
      {!game.setting.length && <div class="side">
        {duel && tabs}
        {boardOf(shown)}
        {legend(shown)}
      </div>}
      {/* In a race, the others' pegs are worth a look only once they are shown: when there is nothing more to choose. */}
      {over ? <div class="maker">{!duel && seats.length > 1 && tabs}</div> : <Maker me={me} making={making} {...props} />}
      {duel && !game.setting.length && <div class="side theirs">{boardOf(1 - me, true)}{legend(1 - me)}</div>}
      <p class="heard" aria-live="polite">{last && !over ? `Guess ${mine.length}: ${told(last)}` : ''}</p>
    </div>
  );
}

/** Beside another player's name: how far they are, and their last marks. */
function Extra({ game, of, side, seats }: Props & { of: number }) {
  if (seats.length < 2) return null;
  if (game.setting.length) return <>{game.setting.includes(of) ? 'Setting a code' : 'Code set'}</>;
  const { guesses, found, playing } = game.boards[of]!;
  if (found) return <>Found in {guesses.length}</>;
  if (!playing) return <>Not found</>;
  const last = guesses.at(-1);
  if (of === side && !seats.every((one) => one.you)) return null;
  return (
    <>
      <span>{guesses.length}<span class="of"> of {game.most}</span></span>
      {last && <Marks of={last} holes={last.right + last.near} />}
    </>
  );
}

function status({ game, seat, seats, turn, yourTurn }: Props): string | null {
  if (seat === null) return null;
  const who = turn.length === 1 ? seats[turn[0]!]!.name : 'The others';
  if (game.setting.length) return yourTurn ? 'Set a code' : `${who} is setting a code for you`;
  const { guesses, found } = game.boards[seat]!;
  if (yourTurn) return `Guess ${guesses.length + 1} of ${game.most}`;
  return `${found ? `Found with ${count(guesses.length, 'guess', 'guesses')}` : 'Not found'}. ${who} ${turn.length === 1 ? 'is' : 'are'} still looking`;
}

export default defineView<Game, Move>({ View, Extra, status, hint: true, ends: 2300 });
