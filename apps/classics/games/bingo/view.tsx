import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Bar, Big } from '../../kit/engines/dice/view.tsx';
import { isKept, type Mask } from '../../kit/engines/dice/rules.ts';
import { Button, defineView, Part, Sheet, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { columnOf, nameOf, nearest, PICTURES, PRIZE_NAMES, prizesOf, shapeOf, waysOf, type Card, type Move, type Prize, type View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;
type Spot = { card: number; at: number };
const keyOf = ({ card, at }: Spot) => `${card}-${at}`;
const pictureOf = (n: number) => `picture-${PICTURES[n - 1]!.toLowerCase()}`;
const prizeOf = (game: Seen): Prize => prizesOf(game.o)[Math.min(game.prize, prizesOf(game.o).length - 1)]!;
const winning = (prize: Prize): string => `${PRIZE_NAMES[prize]} ${prize === 'two' || prize === 'corners' ? 'win' : 'wins'}`;
const GOALS: Record<Prize, string> = { line: 'a line', two: 'two lines', corners: 'four corners', cross: 'an X', full: 'the full card' };

const isYou = (seats: Props['seats'], n: number) => seats[n]!.you && seats.filter((one) => one.you).length === 1;
function names(seats: Props['seats'], list: number[]): string {
  const said = list.map((n) => (isYou(seats, n) ? 'You' : seats[n]!.name));
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : (said[0] ?? '');
}

/** A number is called from its two figures, so that 13 and 30 are not mixed up. */
function spoken(kind: number, n: number): string {
  if (kind !== 90) return '';
  const [ten, one] = [Math.floor(n / 10), n % 10];
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  return !ten ? 'On its own' : ten === one ? `Two ${words[one]}${one === 6 ? 'es' : 's'}` : `${words[ten]![0]!.toUpperCase()}${words[ten]!.slice(1)} and ${words[one]}`;
}

/** What was called: a painted ball with its number, or a small picture card. */
function Call({ kind, n, fly }: { kind: number; n: number; fly?: boolean }) {
  if (kind === 36) return <span class="call picture"><Part name="paper" class="paper-art" /><Part name={pictureOf(n)} /></span>;
  return (
    <span class="call">
      <Part name={`ball-${(columnOf(kind, n) % 5) + 1}`} />
      <span class="call-text">{fly && kind === 75 && <small>{'BINGO'[columnOf(75, n)]}</small>}<b>{n}</b></span>
    </span>
  );
}

/** The pattern to fill, as a tiny card. */
function Goal({ kind, prize }: { kind: number; prize: Prize }) {
  const { cols, rows } = shapeOf(kind);
  // On a 3 × 9 card any five of a row are a line, so whole rows show it.
  const all = Array.from({ length: cols * rows }, (_, at) => at);
  const lit = (at: number) =>
    kind === 90 ? (prize === 'corners' ? [0, 8, 18, 26].includes(at) : at < 9 * { line: 1, two: 2, full: 3, cross: 3 }[prize])
    : isKept(prize === 'two' ? waysOf(kind, all.map(() => 1), 'line').slice(0, 2).reduce((mask, one) => mask | one, 0) : prize === 'line' ? waysOf(kind, all.map(() => 1), 'line')[2]! : waysOf(kind, all.map(() => 1), prize)[0]!, at);
  return (
    <svg class="goal" viewBox={`0 0 ${cols} ${rows}`} style={{ aspectRatio: `${cols} / ${rows}` }} aria-hidden="true">
      {all.map((at) => <rect key={at} x={(at % cols) + 0.08} y={Math.floor(at / cols) + 0.08} width={0.84} height={0.84} rx={0.16} class={lit(at) ? 'lit' : ''} />)}
    </svg>
  );
}

/** One card. Without `onTap` it is only to be looked at. */
function Paper({ kind, card, n, dabs, win = 0, wrong, hint, can, onTap }: { kind: number; card: Card; n: number; dabs: Mask; win?: Mask; wrong?: string | null; hint?: number; can?(at: number): boolean; onTap?(at: number): void }) {
  const { cols } = shapeOf(kind);
  const Cell = onTap ? 'button' : 'span';
  return (
    <div class="paper" data-kind={kind} role="group" aria-label={`Card ${n + 1}`}>
      <Part name="paper" class="paper-art" />
      {kind === 75 && <div class="heads" aria-hidden="true">{[...'BINGO'].map((one) => <b key={one}>{one}</b>)}</div>}
      <div class="cells" style={{ '--cols': cols }}>
        {card.nums.map((num, at) => {
          const marked = isKept(dabs, at);
          // What won jumps one after another, across and down.
          const look = { 'data-win': isKept(win, at) || undefined, style: { '--nth': (at % cols) + Math.floor(at / cols) } };
          if (!num) return <span key={at} class={kind === 75 ? 'cell free' : 'cell blank'} {...look}>{kind === 75 && <><Part name="free" label="Free" /><small aria-hidden="true">Free</small></>}</span>;
          return (
            <Cell
              key={at} class="cell" {...look}
              {...(onTap && {
                type: 'button', 'aria-pressed': marked, 'aria-label': nameOf(kind, num), 'data-can': (!marked && can?.(at)) || undefined,
                'data-hint': hint === at || undefined, 'data-wrong': wrong === keyOf({ card: n, at }) || undefined, onClick: () => onTap(at),
              })}
            >
              {kind === 36 ? <><Part name={pictureOf(num)} /><small>{PICTURES[num - 1]}</small></> : <b>{num}</b>}
              {/* Turned by its place, so that no two beside each other look the same. */}
              {marked && <span class="dab" style={{ '--turn': `${(at * 67 + n * 40) % 360}deg` }}><Part name={`dab-${((at * 2 + n + Math.floor(at / cols)) % 3) + 1}`} /></span>}
            </Cell>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Marks go down at once and are sent one after another: with four cards a
 * finger is faster than the line. A mark made while the seat waits for the
 * next call is sent with it.
 */
function useDabs({ game, side, yourTurn, play, table, over, moves }: Props): { pending: string[]; dab(spot: Spot): void; then(move: Move): void; may(name: 'bingo' | 'next' | 'pass'): boolean } {
  const [list, setList] = useState<Spot[]>([]);
  // The button pressed last, and at which call: after the next one it means nothing any more.
  const [button, setButton] = useState<{ move: Move; call: number } | null>(null);
  const busy = useRef(false);
  const [, again] = useState(0);
  const hand = game.hands[side] ?? [];
  const open = list.filter(({ card, at }) => hand[card] && !isKept(hand[card].dabs, at));
  const pressed = button?.call === game.called.length ? button : null;
  useEffect(() => {
    setList([]);
    setButton(null);
  }, [table.round, side, !!over]);
  useEffect(() => {
    if (busy.current || !yourTurn || !(open.length || pressed)) return;
    busy.current = true;
    const [first, last] = [open[0], pressed];
    void play(first ? { card: first.card, at: first.at } : last!.move).then((taken) => {
      busy.current = false;
      if (taken && first) setList((now) => now.filter((one) => keyOf(one) !== keyOf(first)));
      else if (!first && last) setButton((now) => (now === last ? null : now));
      // It crossed with a move of somebody else. The card is still there: once more.
      else setTimeout(() => again((n) => n + 1), 120);
    });
  });
  return {
    pending: open.map(keyOf),
    dab: (spot) => setList((now) => [...now, spot]),
    then: (move) => setButton({ move, call: game.called.length }),
    may: (name) => !pressed && !!moves?.some((move) => name in move),
  };
}

function Cards(props: Props & { inks: ReturnType<typeof useDabs> }) {
  const { game, side, hint, over, seat, inks } = props;
  const { kind } = game.o;
  const kit = useKit();
  const [wrong, setWrong] = useState<string | null>(null);
  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(null), 450);
    return () => clearTimeout(timer);
  }, [wrong]);
  const won = game.won.at(-1);
  const prize = won && game.done ? won.prize : prizeOf(game);
  // Whoever lost sees the card that won, and theirs is one tap away.
  const winner = over && won && over.winners.length ? (won.seats.includes(side) ? side : won.seats[0]!) : side;
  const [own, setOwn] = useState(false);
  const shown = own ? side : winner;
  const hand = game.hands[shown] ?? [];
  const live = !over && seat !== null && !game.o.mark;
  const tap = (card: number, at: number) => {
    const { nums, dabs } = hand[card]!;
    if (isKept(dabs, at) || inks.pending.includes(keyOf({ card, at }))) return;
    if (!game.called.includes(nums[at]!)) {
      kit.sound('wrong');
      kit.say(`${nameOf(kind, nums[at]!)} has not been called.`);
      return setWrong(keyOf({ card, at }));
    }
    inks.dab({ card, at });
  };
  if (!hand.length) return <p class="bingo-watch">The cards are shown when it is over.</p>;
  return (
    <div class="hand-area">
      {winner !== side && (
        <div class="whose">
          <b>{own && isYou(props.seats, side) ? 'Your' : `${props.seats[shown]!.name}’s`} {hand.length > 1 ? 'cards' : 'card'}</b>
          {game.hands[side]!.length > 0 && seat !== null && <Button onClick={() => setOwn(!own)}>{own ? 'See the winner' : isYou(props.seats, side) ? 'See yours' : `See ${props.seats[side]!.name}’s`}</Button>}
        </div>
      )}
      <div class="hand-cards" data-many={hand.length} data-kind={kind}>
        {hand.map((card, n) => {
          const dabs = card.nums.reduce((mask, _, at) => (shown === side && inks.pending.includes(keyOf({ card: n, at })) ? mask | (1 << at) : mask), card.dabs);
          const { way, left } = nearest(game.o, { ...card, dabs }, prize);
          return (
            <Paper
              key={n} kind={kind} card={card} n={n} dabs={dabs} win={left ? 0 : way} wrong={wrong} {...(hint && 'at' in hint && hint.card === n && { hint: hint.at })}
              can={(at) => game.called.includes(card.nums[at]!)} {...(live && { onTap: (at: number) => tap(n, at) })}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Everything that was called, in its place. */
function Board({ game }: { game: Seen }) {
  const { kind } = game.o;
  return (
    <ol class="called" data-kind={kind}>
      {Array.from({ length: kind }, (_, k) => k + 1).map((n) => {
        const is = game.called.includes(n);
        return <li key={n} data-is={is || undefined} data-last={game.called.at(-1) === n || undefined}>{kind === 36 ? <><Part name="paper" class="paper-art" /><Part name={pictureOf(n)} /><small>{PICTURES[n - 1]}</small></> : n}{is && <span class="heard"> called</span>}</li>;
      })}
    </ol>
  );
}

/** How long it is until the next call: a ring round the ball that runs out. */
function Ring({ table, now, call }: { table: Props['table']; now(): number; call: number }) {
  const ring = useRef<SVGCircleElement>(null);
  const runs = table.wakes > 0 && !table.paused && !table.result;
  useLayoutEffect(() => {
    if (!runs || still()) return;
    const going = ring.current!.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 100 }], { duration: Math.max(1, table.wakes - now()), fill: 'forwards' });
    return () => going.cancel();
  }, [table.wakes, runs, call]);
  return <svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle ref={ring} cx="18" cy="18" r="16.9" pathLength="100" stroke-dasharray="100" opacity={runs ? 1 : 0} /></svg>;
}

function Caller({ game, table, now, seats }: Props) {
  const { kind } = game.o;
  const [open, setOpen] = useState(false);
  const last = game.called.at(-1);
  const before = game.called.slice(-5, -1).reverse();
  const says = last ? spoken(kind, last) : '';
  // A bingo takes the caller's place until the next call.
  const won = game.won.at(-1);
  const got = game.claims.length ? { title: 'Bingo', seats: game.claims } : won?.calls === game.called.length ? { title: PRIZE_NAMES[won.prize], seats: won.seats } : null;
  return (
    <section class="caller" aria-label="The calls">
      <div class="now">
        <Ring table={table} now={now} call={game.called.length} />
        {last ? <span class="now-call" key={game.called.length}><Call kind={kind} n={last} fly /></span> : <span class="now-wait">Ready?</span>}
      </div>
      <div class="caller-side">
        {got ? (
          <p class="caller-name got" key={got.title}>
            <b>{got.title}</b>
            <small>{names(seats, got.seats)}</small>
          </p>
        ) : (
          <p class="caller-name" data-before={!last || undefined} aria-live="polite">
            <b>{last ? nameOf(kind, last) : 'Look at your cards'}</b>
            {says && <small>{says}</small>}
          </p>
        )}
        <button type="button" class="before" aria-label={`All ${game.called.length} calls`} onClick={() => setOpen(true)}>
          {before.map((n) => <Call key={n} kind={kind} n={n} />)}
          <span class="before-count">{game.called.length} <small>of {kind}</small></span>
        </button>
      </div>
      <div class="aim">
        <Goal kind={kind} prize={prizeOf(game)} />
        <small>{PRIZE_NAMES[prizeOf(game)]}</small>
      </div>
      {open && <Sheet title="Called so far" onClose={() => setOpen(false)}><Board game={game} /></Sheet>}
    </section>
  );
}

/** On one device `side` stays with the first player, but the cards to show are those of whoever holds it now. */
const holder = ({ seat, side }: Pick<Props, 'seat' | 'side'>): number => seat ?? side;

function View(given: Props) {
  const side = holder(given);
  const props = { ...given, side };
  const { game, moves, play, over, hint, seat, seats, yourTurn } = props;
  const inks = useDabs(props);
  const mine = seats.filter((one) => one.you).length;
  const others = seats.some((one) => one.who && !one.you);
  const pass = mine > 1 && !others && yourTurn && !game.byHand && !!moves;
  useEffect(() => {
    if (pass) void play({ byHand: true });
  }, [pass]);
  const waits = game.waits.includes(side);
  const hasIt = game.o.call && inks.may('bingo');
  return (
    <div class="bingo" data-kind={game.o.kind} data-cards={game.o.cards}>
      <Caller {...props} />
      <div class="bingo-board" aria-hidden="true"><Board game={game} /></div>
      <Cards {...props} inks={inks} />
      {!over && seat !== null && (
        <Bar>
          {others && game.o.speed > 0 && <Button class="hold" icon={waits ? 'play' : 'pause'} aria-pressed={waits} disabled={!yourTurn} aria-label="Let the calls wait for me" title="Let the calls wait for me" onClick={() => void play({ wait: !waits })} />}
          {game.claims.length
            ? <Big ready={inks.may('pass')} hint={!!hint && 'pass' in hint} onPress={() => inks.then({ pass: true })}>Not me</Big>
            : <Big ready={inks.may('next')} hint={!!hint && 'next' in hint} onPress={() => inks.then({ next: game.called.length })}>Next</Big>}
          {game.o.call && <Big main ready={hasIt} hint={!!hint && 'bingo' in hint} onPress={() => inks.then({ bingo: true })}><span class={hasIt ? 'has-it' : ''}>Bingo</span></Big>}
        </Bar>
      )}
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  if (game.claims.includes(of)) return <b class="togo claims">Bingo</b>;
  const [left, prizes] = [game.left[of]!, game.won.filter((one) => one.seats.includes(of)).length];
  return (
    <span class="togo" data-near={left < 2 || undefined}>
      {!game.done && <><b>{left}</b> to go</>}
      {prizesOf(game.o).length > 1 && prizes > 0 && <span class="prizes" aria-label={`${prizes} won`}>{' '}{'★'.repeat(prizes)}</span>}
    </span>
  );
}

export default defineView<Seen, Move>({
  View, Extra, hint: true, ends: 2200,
  status({ game, seats, side: first, seat, over, turn, yourTurn }) {
    const side = holder({ seat, side: first });
    if (over) return null;
    if (game.claims.length) return `${names(seats, game.claims)} called bingo${game.claims.includes(side) && seat !== null ? '. Does anyone else have it?' : ''}`;
    const won = game.won.at(-1);
    if (won && won.calls === game.called.length) return `${PRIZE_NAMES[won.prize]}: ${names(seats, won.seats)}. Now ${GOALS[prizeOf(game)]}`;
    // On one device the players round the table stay where they are, so say who holds it.
    const who = seat !== null && !isYou(seats, seat) ? `${seats[seat]!.name}: ` : '';
    if (seat === null || !game.called.length) return who + winning(prizeOf(game)).replace(/^./, (one) => (who ? one.toLowerCase() : one));
    // Marked after they were done with this call: bingo can be called again at the next.
    if (!yourTurn && game.o.call && !game.left[side]) return `${who}${who ? 'you' : 'You'} have it. Call bingo at the next call`;
    if (!yourTurn) return turn.length < 4 ? `Waiting for ${names(seats, turn)}` : 'Waiting for the others';
    if (!game.left[side]) return game.o.call ? `${who}${who ? 'you' : 'You'} have it. Call bingo` : '';
    return game.o.mark ? `${who}${who ? 'your' : 'Your'} cards mark themselves` : who ? `${who}tap what is called` : `Tap what is called to get ${GOALS[prizeOf(game)]}`;
  },
});
