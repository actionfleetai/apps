import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Card, defineView, Part, still, useKit, useStatus, type PlayProps } from '../../kit/web/index.ts';
import type { Move, Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;
const sum = (list: readonly number[]) => list.reduce((all, one) => all + one, 0);
const VALUES = [2500, 500, 100, 25, 5];

/** On one device the seat that plays is drawn nearest, else your own. */
const near = ({ seats, seat, side }: Props) => (seats.filter((one) => one.you).length > 1 ? (seat ?? side) : side);
const nameOf = (props: Props, seat: number) => (props.seats[seat]!.you && props.seats.filter((one) => one.you).length === 1 ? 'You' : props.seats[seat]!.name);
/** A move from the list as a sentence: "Raises to 40" is "You raise to 40" or "Otis raises to 40". */
function says(props: Props, { seat, text }: { seat: number; text: string }): string {
  const who = nameOf(props, seat), you = who === 'You';
  const does = text[0]!.toLowerCase() + text.slice(1);
  if (does.startsWith('all in')) return `${who} ${you ? 'are' : 'is'} ${does}`;
  return `${who} ${you ? does.replace(/^(\w+)s\b/, '$1') : does}`;
}

/** Whoever is still turning the last cards: the table, and the points beside each name. Calling them shows the end at once. */
const waiting = new Set<() => void>();
/**
 * With everyone all in, the last cards come at once by the rules, and one by one
 * to the eye: how many are turned, and whether all has been seen.
 */
function useTurning(game: Seen): { open: number; told: boolean } {
  const [step, setStep] = useState({ hand: 0, open: 0, told: false });
  const { end, hand } = game;
  useEffect(() => {
    if (!end) return;
    const all = still() || game.rush || end.from === 5 || end.how === 'fold';
    if (all) return setStep({ hand, open: 5, told: true });
    let open = end.from;
    let timer = 0;
    const next = () => {
      const told = open === 5;
      if (!told) open = Math.max(3, open + 1);
      setStep({ hand, open, told });
      if (!told) timer = window.setTimeout(next, open === 5 ? 800 : 1050);
    };
    timer = window.setTimeout(next, 1000);
    const rush = () => {
      clearTimeout(timer);
      setStep({ hand, open: 5, told: true });
    };
    waiting.add(rush);
    return () => {
      clearTimeout(timer);
      waiting.delete(rush);
    };
  }, [hand, !end]);
  if (!end) return { open: game.board.length, told: false };
  return step.hand === hand ? step : { open: end.from, told: false };
}
/** What a player has, without what they win until it is told. */
const stackOf = (game: Seen, seat: number, told: boolean) => game.stacks[seat]! - (game.end && !told ? game.end.won[seat]! : 0);

/** Counters for so many points, the largest lowest. Never more than fit; the number is beside them. */
function Chips({ points, most = 5 }: { points: number; most?: number }) {
  const list: number[] = [];
  let left = points;
  for (const value of VALUES) for (; left >= value && list.length < most; left -= value) list.push(value);
  if (!list.length) list.push(5);
  return (
    <span class="chips-pile" style={{ '--many': list.length }} aria-hidden="true">
      {list.map((value, n) => <Part key={n} name={`chip-${value}`} style={{ '--n': n }} />)}
    </span>
  );
}

/** What someone won, on its way from the pot. */
function Won({ points, name }: { points: number; name?: string | undefined }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const pot = el.closest('.holdem')?.querySelector('[data-spot="pot"]')?.getBoundingClientRect();
    if (!pot || still()) return;
    const to = el.getBoundingClientRect();
    el.animate([{ transform: `translate(${pot.left + pot.width / 2 - to.left - to.width / 2}px, ${pot.top + pot.height / 2 - to.top - to.height / 2}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.1,.2,1)' });
  }, []);
  return (
    <span class="stake won" ref={box}>
      <Chips points={points} />
      {name ? <i>{name}</i> : <b>+{points}</b>}
    </span>
  );
}

/** Before a player: their bet, what they did, or what they won. `name` is the hand they showed. */
function Stake({ props, seat, told, name }: { props: Props; seat: number; told: boolean; name?: string | undefined }) {
  const { game } = props;
  const did = game.did[seat];
  if (told && game.end!.won[seat]) return <Won points={game.end!.won[seat]!} name={name} />;
  if (name) return <span class="stake"><i>{name}</i></span>;
  const allIn = !game.folded[seat] && !game.stacks[seat] && !game.end;
  const word = game.folded[seat] ? (game.out[seat] && game.out[seat] !== game.hand ? '' : 'Folded') : allIn ? 'All in' : did?.act === 'check' && !told ? 'Check' : '';
  if (!game.bets[seat]) return word ? <span class="stake word"><i>{word}</i></span> : <span class="stake" />;
  return (
    <span class="stake">
      <span class="bet" data-fly={`bet-${game.hand}-${seat}`} data-from={`place-${seat}`} data-gone="pot"><Chips points={game.bets[seat]!} /></span>
      <b key={game.bets[seat]}>{game.bets[seat]}</b>
      {allIn && <i>All in</i>}
    </span>
  );
}

/** The cards that count, once a hand is told. */
function counts(game: Seen, told: boolean): Set<number> | null {
  const { end } = game;
  if (!told || end?.how !== 'show') return null;
  return new Set(end.pots[0]!.winners.flatMap((seat) => end.shown[seat]!.five));
}

function Cards({ game, seat, best, open, kept }: { game: Seen; seat: number; best: Set<number> | null; open?: boolean; /** Also once folded. */ kept?: boolean }) {
  const wins = game.end?.pots[0]?.winners.includes(seat);
  return (
    <div class="holds" data-many={game.cards[seat]!.length} data-open={open || undefined}>
      {(!game.folded[seat] || kept) && game.cards[seat]!.map((card, n) => (
        <Card key={card ?? `back-${n}`} card={card} name={`back-${game.hand}-${seat}-${n}`} from={card === null || open ? 'deal' : `place-${seat}`} gone="deal" class={best ? (wins && best.has(card!) ? 'counts' : 'rest') : ''} />
      ))}
    </div>
  );
}

/** Another player at the table: cards, name, points, and what lies before them. */
function Place({ props, seat, told, best }: { props: Props; seat: number; told: boolean; best: Set<number> | null }) {
  const { game, turn, seats } = props;
  const gone = game.out[seat]! > 0 && (game.out[seat] !== game.hand || told);
  // The name of a hand takes the place of the bet, so that nothing moves while the hands are read.
  const name = told ? game.end!.shown[seat]?.name.split(',')[0] : undefined;
  const won = told ? game.end!.won[seat]! : 0;
  return (
    <div class="place" data-spot={`place-${seat}`} data-on={(turn.length === 1 && turn[0] === seat) || undefined} data-folded={game.folded[seat] || undefined} data-won={won > 0 || undefined}>
      <Cards game={game} seat={seat} best={best} />
      <div class="plate">
        <b>{seats[seat]!.name || 'Nobody'}</b>
        <span class="num">{gone ? 'Out' : won && name ? `+${won}` : stackOf(game, seat, told)}</span>
        {game.button === seat && <Part name="button" label="The button" class="button" />}
      </div>
      <Stake props={props} seat={seat} told={told} name={name} />
    </div>
  );
}

function Board({ game, open, best }: { game: Seen; open: number; best: Set<number> | null }) {
  return (
    <div class="board-row" role="group" aria-label="Cards on the table">
      {Array.from({ length: 5 }, (_, n) => {
        const card = game.board[n];
        return (
          <div class="board-slot" key={n}>
            <Part name="slot" />
            {card !== undefined && (
              // One not turned yet lies face down.
              <Card key={n < open ? card : `down-${n}`} card={n < open ? card : null} name={`down-${n}`} from="deal" class={best ? (best.has(card) ? 'counts' : 'rest') : game.end && n >= game.end.from && n < open ? 'turned' : ''} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The pot, and with someone all in the side pots; which hand it is, and the blinds. */
function Middle({ game, told }: { game: Seen; told: boolean }) {
  const inside = sum(game.put) - sum(game.bets);
  const { hands, rise } = game.o;
  return (
    <div class="middle">
      <p class="stakes">
        <span>Hand {game.hand}{hands > 0 && ` of ${hands}`}</span> <span>Blinds {game.small}/{game.big}{rise > 0 && game.hand % rise === 0 && hands !== game.hand && ', rising next'}</span>
      </p>
      <div class="pot" data-spot="pot" data-taken={told || undefined}>
        {inside > 0 && !told && <Chips points={inside} most={7} />}
        <span>{game.pots.length > 1 && !told ? game.pots.map((pot, n) => <span key={n}><small>{n ? `Side pot${game.pots.length > 2 ? ` ${n}` : ''}` : 'Main pot'}</small> <b>{pot.amount}</b></span>) : <span><small>Pot</small> <b>{sum(game.put)}</b></span>}</span>
      </div>
    </div>
  );
}

/** What a size of bet is called. */
function sizeName(game: Seen, seat: number, sizes: number[], n: number): string {
  const to = sizes[n]!, bet = Math.max(...game.bets), pot = sum(game.put) + game.ask!.call;
  if (to === game.bets[seat]! + game.stacks[seat]!) return 'All in';
  if (n === 0) return 'Least';
  // The last may be less than it seems: all that anyone else can answer.
  if (n === sizes.length - 1) return game.o.limit === 'pot' && to === game.ask!.raise!.max ? 'Pot' : 'Most';
  return (to - bet) / pot > 0.75 ? 'Pot' : 'Half pot';
}

/** Your turn: fold, check or call, and how much to raise. */
function Betting({ props, me }: { props: Props; me: number }) {
  const { game, moves, play, hint, table } = props;
  const kit = useKit();
  const [chosen, setChosen] = useState({ n: -1, to: 0 });
  const { call, raise } = game.ask!;
  const sizes = moves!.flatMap((move) => (move.do === 'raise' ? [move.to] : []));
  const [least = 0, most = 0] = [sizes[0], sizes.at(-1)];
  const to = chosen.n === table.n ? chosen.to : hint?.do === 'raise' ? hint.to : least;
  const choose = (points: number) => {
    setChosen({ n: table.n, to: Math.max(least, Math.min(most, points)) });
    kit.sound('tap');
  };
  // By fives, as the counters go. Any other number can be typed.
  const STEP = 5;
  const [typed, setTyped] = useState<string | null>(null);
  const type = (text: string) => {
    setTyped(text);
    const points = Number(text);
    // Half a number is no bet yet.
    if (Number.isInteger(points) && points >= least && points <= most) setChosen({ n: table.n, to: points });
  };
  // The slider stops at fives, and at both ends.
  const slideTo = (points: number) => choose(points >= most ? most : points - (points % STEP));
  const arrows = (event: KeyboardEvent) => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!way) return;
    event.preventDefault();
    choose(way > 0 ? (Math.floor(to / STEP) + 1) * STEP : (Math.ceil(to / STEP) - 1) * STEP);
  };
  const all = to === game.bets[me]! + game.stacks[me]!;
  const bets = Math.max(...game.bets) > 0;
  const said = all ? 'All in' : bets ? 'Raise to' : 'Bet';
  return (
    <>
      {raise && sizes.length > 1 ? (
        <>
          <div class="sizes">
            {sizes.map((one, n) => (
              <button key={n} type="button" data-can aria-pressed={to === one} onClick={() => choose(one)}>
                <small>{sizeName(game, me, sizes, n)}</small> <b>{one}</b>
              </button>
            ))}
          </div>
          <div class="slide">
            <button type="button" aria-label="Less" onClick={() => choose((Math.ceil(to / STEP) - 1) * STEP)}>−</button>
            <input
              type="range" min={least} max={most} step={1} value={to} aria-label="How much" aria-valuetext={`${said} ${to}`}
              style={{ '--at': `${((to - least) / (most - least)) * 100}%` }} onKeyDown={arrows} onInput={(event) => slideTo(Number(event.currentTarget.value))}
            />
            <button type="button" aria-label="More" onClick={() => choose((Math.floor(to / STEP) + 1) * STEP)}>+</button>
            <input
              class="amount" type="text" inputMode="numeric" maxLength={6} aria-label={`Your bet, from ${least} to ${most}`} value={typed ?? to}
              onFocus={(event) => event.currentTarget.select()} onInput={(event) => type(event.currentTarget.value)}
              onBlur={() => setTyped(null)} onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            />
          </div>
        </>
      ) : <span class="fill" />}
      <div class="acts">
        {call > 0 && <button type="button" class="act fold" data-can data-hint={hint?.do === 'fold' || undefined} onClick={() => void play({ do: 'fold' })}>Fold</button>}
        <button type="button" class="act" data-can data-hint={hint?.do === 'call' || hint?.do === 'check' || undefined} onClick={() => void play({ do: call ? 'call' : 'check' })}>
          {call ? <>{call === game.stacks[me] ? 'All in' : 'Call'} <b>{call}</b></> : 'Check'}
        </button>
        {raise && <button type="button" class="act raise" data-can data-hint={hint?.do === 'raise' || undefined} onClick={() => void play({ do: 'raise', to })}>{said} <b>{to}</b></button>}
      </div>
    </>
  );
}

/** While the last cards are turned: whoever cannot wait sees them all. */
const Rest = ({ can }: { can: boolean }) => (
  <div class="rest-of">
    <p>All in: the last cards</p>
    <Button data-can={can || undefined} onClick={() => [...waiting].forEach((rush) => rush())}>Turn them all</Button>
  </div>
);

/** The pots of a hand, those with the same winners as one: what else was in them tells nobody anything. */
function wins({ pots }: NonNullable<Seen['end']>) {
  const list: { amount: number; rivals: number[]; winners: number[]; name: string }[] = [];
  pots.forEach(({ amount, seats, winners }, n) => {
    const same = list.find((one) => one.winners.join() === winners.join());
    if (same) same.amount += amount;
    else list.push({ amount, rivals: seats, winners, name: n ? 'Side pot' : 'Main pot' });
  });
  return list;
}

/** After a hand: who won what, and with what. */
function Told(props: Props) {
  const { game, moves, play, hint, seats, side, over } = props;
  const { shown, how } = game.end!;
  const list = wins(game.end!);
  const out = !over && game.out[side]! > 0 && seats.filter((one) => one.you).length === 1;
  // Nobody who still plays is hurried: only computer players are left.
  const rush = out && moves?.some((move) => move.do === 'rush') && seats.every((one, seat) => one.bot || !game.stacks[seat]);
  return (
    <div class="told">
      <ul>
        {list.map(({ amount, rivals, winners, name }) => {
          const who = winners.map((seat) => nameOf(props, seat)).sort((a, b) => Number(b === 'You') - Number(a === 'You'));
          const hand = shown[winners[0]!]?.name;
          // Two pairs of kings: what else they hold has told between them.
          const close = rivals.some((seat) => !winners.includes(seat) && shown[seat]?.name === hand);
          return (
            <li key={name + winners}>
              <b>{who.join(' and ')} {who.length > 1 ? 'share' : who[0] === 'You' ? 'win' : 'wins'} {amount}</b>
              <span>{list.length > 1 && `${name} · `}{how === 'fold' ? 'All others folded' : `${hand}${close ? ', with the higher side card' : ''}`}</span>
            </li>
          );
        })}
        {out && <li><span>{rush ? 'You are out. See the rest quickly, or hand by hand.' : game.rush ? 'You are out. The rest is played quickly.' : 'You are out. Watch the others, or start a new game from the menu.'}</span></li>}
      </ul>
      {moves && !game.rush && (
        <div class="then">
          {rush && <Button kind="main" data-can onClick={() => void play({ do: 'rush' })}>Play to the end</Button>}
          <Button kind={rush ? undefined : 'main'} data-can data-hint={hint?.do === 'next' || undefined} onClick={() => void play({ do: 'next' })}>Next hand</Button>
        </div>
      )}
    </div>
  );
}

/** While others play: the last moves of this hand, the newest lowest. `since` is the move it began with. */
function News({ props, since }: { props: Props; since: number }) {
  const { game, last, table } = props;
  const made = Math.min(3, table.n - since);
  const lines = made ? table.log.slice(-made).map((one) => says(props, one)) : [];
  if (game.phase === 'deal') lines.push(`Hand ${game.hand}`);
  else if (last && last.seat < 0 && game.board.length) lines.push(['The first three cards', 'The fourth card', 'The last card'][game.board.length - 3]!);
  return (
    <div class="news">
      {lines.slice(-3).map((line, n, all) => <p key={n === all.length - 1 ? `${table.n}-${game.board.length}` : n}>{line}</p>)}
    </div>
  );
}

function View(props: Props) {
  const { game, seats, seat } = props;
  const kit = useKit();
  const { open, told } = useTurning(game);
  const best = counts(game, told);
  const me = near(props);
  const shared = seats.filter((one) => one.you).length > 1;
  // What you can do is shown at once: the line under it must not still speak of the player before you.
  useStatus(props.moves && told ? status(props) : null);
  const others = seats.map((_, n) => (me + 1 + n) % seats.length).slice(0, -1);
  // From four at the table, the first and the last sit at the sides.
  const sides = others.length > 2;
  const top = sides ? others.slice(1, -1) : others;
  const place = (one: number) => <Place key={one} props={props} seat={one} told={told} best={best} />;

  // Only those cards sound here that the page itself turns, and the points after them.
  const before = useRef(open);
  useEffect(() => {
    if (game.end && game.end.from < 5 && game.end.how === 'show') {
      if (told) kit.sound('coin');
      else if (open > before.current) kit.sound('flip');
    }
    before.current = open;
  }, [open, told]);

  const mine = !game.end ? game.mine : told && !shared ? game.mine : told && game.end.shown[me] ? game.end.shown[me]!.name : '';
  const [name = '', of] = mine.split(', ');
  const url = kit.skin.parts.cloth?.url;

  // The hand may have begun before this was drawn: then only what comes now is told.
  const began = useRef({ hand: game.hand, n: game.hand === 1 ? 0 : props.table.n });
  if (began.current.hand !== game.hand) began.current = { hand: game.hand, n: props.table.n };

  // Whoever plays by keyboard finds the next thing to press where the last one was.
  const controls = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  useEffect(() => {
    if (typed.current && document.activeElement === document.body) controls.current!.querySelector<HTMLElement>('.act:not(.fold):not(.raise), .btn')?.focus();
  }, [!game.ask, told, !game.end]);
  return (
    <div class="holdem" data-others={others.length} data-shared={shared || undefined}>
      <div class="cloth" style={{ borderImageSource: url && `url(${url})` }} />
      <div class="round">
        <div class="top">{top.map(place)}</div>
        {sides && <div class="left">{place(others[0]!)}</div>}
        {sides && <div class="right">{place(others.at(-1)!)}</div>}
        <Middle game={game} told={told} />
        <Board game={game} open={open} best={best} />
        <span class="deal" data-spot="deal" />
        <div class="near" data-spot={`place-${me}`} data-folded={game.folded[me] || undefined}>
          <div class="near-left">
            {game.button === me && <Part name="button" label="You have the button" class="button" />}
            <Stake props={props} seat={me} told={told} />
          </div>
          <Cards game={game} seat={me} best={best} open={seat !== null} kept={seat !== null && !shared} />
          <div class="near-right">
            {shared && <span class="plate"><b>{seats[me]!.name}</b><span class="num">{stackOf(game, me, told)}</span></span>}
            {mine && <p class="hand-name">{name}{of && <small>{of}</small>}</p>}
          </div>
        </div>
      </div>
      <div class="controls" ref={controls} data-fixed={game.o.limit === 'fixed' || undefined} onKeyDown={() => (typed.current = true)} onPointerDown={() => (typed.current = false)}>
        {told ? <Told {...props} /> : game.ask ? <Betting props={props} me={me} /> : game.end ? <Rest can={!!props.moves} /> : <News props={props} since={began.current.n} />}
      </div>
    </div>
  );
}

/** Points, and beside the board on a wide screen what each did. */
function Extra({ game, of }: Props & { of: number }) {
  const { told } = useTurning(game);
  const out = game.out[of]! > 0 && (game.out[of] !== game.hand || told);
  return (
    <span class="points">
      {out ? `Out in hand ${game.out[of]}` : <><Part name="chip-100" />{stackOf(game, of, told)}</>}
    </span>
  );
}

function status(props: Props): string | null {
  const { game, seats, yourTurn, turn } = props;
  const shared = seats.filter((one) => one.you).length > 1;
  if (game.rush) return 'The rest is played quickly';
  if (game.end) return game.end.how === 'fold' ? 'The hand is over' : 'The hands are open';
  if (game.phase === 'deal') return 'The cards are dealt';
  if (game.phase === 'sweep') return 'The bets go to the pot';
  if (!yourTurn) return game.out[near(props)] && !shared && seats[near(props)]!.you && turn.length ? `You are out. ${seats[turn[0]!]!.name} plays` : null;
  const { call } = game.ask!;
  const who = shared ? `${seats[turn[0]!]!.name}: ` : '';
  return who + (call ? `${call} to stay in` : 'Nothing to pay');
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: ({ game }) => (game.end?.how === 'fold' ? 2000 : 5600) });
