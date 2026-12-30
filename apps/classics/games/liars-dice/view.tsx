import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { Bar, Big, DicePlay, Tray } from '../../kit/engines/dice/view.tsx';
import { inPlay, isWild, matching, reach, words, type Bid, type Move, type Outcome, type View as Game } from './rules.ts';

type Props = PlayProps<Game, Move>;
type Seats = Props['seats'];

const NAMES = ['', 'Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'];
const CALLS = { liar: 'Liar', spot: 'Spot on' };
const isBid = (move: Move): move is Bid => 'count' in move;
const counts = (die: number, { bid, wild }: Outcome) => die === bid.face || (wild && die === 1);

// ---------- names ----------

const alone = (seats: Seats) => seats.filter((one) => one.you).length === 1;
const isYou = (seats: Seats, n: number) => !!seats[n]!.you && alone(seats);
const nameOf = (seats: Seats, n: number) => (isYou(seats, n) ? 'You' : seats[n]!.name);
const does = (seats: Seats, n: number, one: string, you: string) => `${nameOf(seats, n)} ${isYou(seats, n) ? you : one}`;

/** What the call cost: "Mabel loses a die". */
function upshot(seats: Seats, { change, by, call, bid, there }: Outcome, past = false): string {
  const dice = (n: number) => (n === 1 ? 'a die' : `${n} dice`);
  const losers = change.flatMap((one, n) => (one < 0 ? [n] : []));
  if (call === 'spot' && there === bid.count) {
    if (losers.length) return `Spot on. Everyone but ${isYou(seats, by) ? 'you' : seats[by]!.name} ${past ? 'lost' : 'loses'} a die`;
    if (!change[by]) return `Spot on. ${does(seats, by, past ? 'had' : 'has', past ? 'had' : 'have')} all the dice already`;
    return `Spot on. ${does(seats, by, past ? 'won' : 'wins', past ? 'won' : 'win')} a die back`;
  }
  const loser = losers[0]!;
  return `${does(seats, loser, past ? 'lost' : 'loses', past ? 'lost' : 'lose')} ${dice(-change[loser]!)}`;
}

/** "Only 4 there: 3 fives and 1 one". */
function sumUp(bid: Bid, there: number, ones: number): string {
  const what = ones && ones < there ? `: ${words({ count: there - ones, face: bid.face })} and ${words({ count: ones, face: 1 })}` : ones ? (there === 1 ? ', a one' : ', all of them ones') : '';
  return there < bid.count ? (there ? `Only ${there} there${what}` : 'None there at all') : there === bid.count ? `Exactly ${there}${what}` : what ? `${there} there${what}` : `${there - bid.count} more than the bid`;
}

// ---------- the count, once the cups are up ----------

const LIFT = 700;
const each = (there: number) => Math.min(260, 1700 / Math.max(1, there));
/** When the last die has been counted, in ms after the call. */
const counted = (there: number) => LIFT + each(there) * there + 250;

/** How many dice are counted so far, and one more once it is told what that means. The second part counts the rest at once. */
function useCount({ phase, outcome, round }: Game, mine: number | null): [step: number, skip: () => void] {
  const kit = useKit();
  const there = outcome?.there ?? 0;
  const shown = phase === 'shown';
  const [step, setStep] = useState(shown ? there + 1 : 0);
  const first = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => timers.current.splice(0).forEach(clearTimeout);
  const tell = () => {
    setStep(there + 1);
    const change = mine === null ? 0 : outcome!.change[mine]!;
    kit.sound(change < 0 ? 'bad' : change > 0 ? 'chime' : 'good');
  };
  useEffect(() => {
    const fresh = !first.current;
    first.current = false;
    if (!shown) return setStep(0);
    if (!fresh || still()) return setStep(there + 1);
    for (let n = 0; n < there; n++) timers.current.push(setTimeout(() => {
      setStep(n + 1);
      kit.sound('tap');
    }, LIFT + each(there) * n));
    timers.current.push(setTimeout(tell, counted(there)));
    return stop;
  }, [shown, round]);
  return [shown ? step : 0, () => {
    stop();
    tell();
  }];
}

// ---------- the parts ----------

/** Dice left, as many squares as there were at the start. After a call, those that are lost go once it is counted. */
function Left({ game, of }: { game: Game; of: number }) {
  const left = game.left[of]!;
  const change = game.phase === 'shown' ? game.outcome!.change[of]! : 0;
  return (
    <span class="left" role="img" aria-label={`${left} dice left`} style={{ '--wait': `${game.outcome ? counted(game.outcome.there) : 0}ms` }}>
      {Array.from({ length: game.o.dice }, (_, n) => (
        <i key={n} class={n < left ? (change > 0 && n === left - 1 ? 'has won' : 'has') : n < left - change ? 'lost' : ''} />
      ))}
    </span>
  );
}

/** "5 ×" and the face. */
function BidOf({ bid, class: extra = '' }: { bid: Bid; class?: string }) {
  return (
    <span class={`bid ${extra}`} role="img" aria-label={words(bid)}>
      {bid.count}<i>×</i><Part name={`die-${bid.face}`} />
    </span>
  );
}

/** A player's cup, and under it their dice once it is up. `before` is how many dice are counted ahead of theirs. */
function Cup({ game, seats, of, step, before, on }: { game: Game; seats: Seats; of: number; step: number; before: number; on: boolean }) {
  const { phase, outcome, bids, round } = game;
  const up = phase === 'shown';
  const dice = up ? game.hands[of]! : [];
  const last = [...bids].reverse().find((one) => one.seat === of);
  const out = !game.left[of] && !dice.length;
  let n = before;
  return (
    <li class="cup-place" data-up={up || undefined} data-on={on || undefined} data-out={out || undefined}>
      <span class="cup-says">
        {up && outcome!.by === of ? <b class="call">{CALLS[outcome!.call]}</b> : last && <BidOf key={bids.length} bid={last} class={last === bids.at(-1) ? 'now' : ''} />}
      </span>
      <span class="cup-stand">
        <span class="cup-dice" role="img" aria-label={dice.length ? dice.join(', ') : 'hidden dice'}>
          {dice.map((die, k) => {
            const count = counts(die, outcome!);
            return <Part key={k} name={`die-${die}`} class={!count ? 'off' : n++ < step ? 'lit' : ''} />;
          })}
        </span>
        {!out && <Part key={round} name={`cup-${of + 1}`} class="cup" />}
      </span>
      <b>{nameOf(seats, of)}</b>
      {out ? <small>out</small> : <Left game={game} of={of} />}
    </li>
  );
}

/** How the call ended, once the dice are counted: which ones made up the number, and who pays. */
function Verdict({ game, seats, on }: { game: Game; seats: Seats; on: boolean }) {
  const outcome = game.outcome!;
  const { bid, there, wild } = outcome;
  const ones = wild && bid.face !== 1 ? matching(game.hands.flatMap((dice) => dice ?? []), 1, true) : 0;
  return (
    <div class="verdict" data-on={on || undefined} role="status">
      <p>{on && sumUp(bid, there, ones)}</p>
      <p><b>{on && upshot(seats, outcome)}</b></p>
    </div>
  );
}

/** The bid that stands, or what has become of it. `whole` when nobody has a pad here: then it also says how the call ended. */
function Stage({ game, seats, step, whole }: { game: Game; seats: Seats; step: number; whole: boolean }) {
  const { phase, bids, outcome, left, o, fixed } = game;
  const last = bids.at(-1);
  if (phase === 'shown') {
    const { by, call, bidder, bid, there } = outcome!;
    const whose = isYou(seats, bidder) ? 'your' : `${seats[bidder]!.name}’s`;
    return (
      <div class="stage" data-whole={whole || undefined}>
        <p class="stage-call">{does(seats, by, 'calls', 'call')} {call === 'liar' ? 'liar on' : 'spot on for'} {whose} bid</p>
        <p class="stage-bid">
          <BidOf bid={bid} />
          <span class="tally" data-done={step > there || undefined}><b>{Math.min(step, there)}</b> there</span>
        </p>
        {whole && <Verdict game={game} seats={seats} on={step > there} />}
      </div>
    );
  }
  return (
    <div class="stage" data-whole={whole || undefined}>
      {last ? <p>{nameOf(seats, last.seat)} bid</p> : <p>{game.round === 1 ? 'Everyone has rolled' : `Round ${game.round}`}</p>}
      {last ? <p class="stage-bid"><BidOf key={bids.length} bid={last} class="now" /></p> : <p class="stage-open">{outcome ? `There ${outcome.there === 1 ? 'was' : 'were'} ${outcome.there || 'none'}. ${upshot(seats, outcome, true)}` : `${does(seats, game.seat, 'bids', 'bid')} first`}</p>}
      <p><b>{inPlay(left)} dice</b> in play{fixed ? ', and ones are not wild. The face stays' : o.ones === 'plain' ? '' : ', and ones are wild'}</p>
    </div>
  );
}

/** The next bid. It can only ever be a legal one: a face brings the number it needs along. */
function usePad({ game, seat, moves, yourTurn, table, hint }: Props) {
  const { hands, bids } = game;
  const last = bids.at(-1);
  const bidding = yourTurn && game.phase === 'bid';
  const range = reach(bidding ? moves! : []);
  const can = (face: number) => range[face]![0] > 0;
  const own = (seat !== null && hands[seat]) || [];
  const wild = isWild(game);
  const have = (face: number) => matching(own, face, wild);
  // It starts at the lowest raise of the same face, or, for the first bid, at what the player holds.
  const start = (): Bid => {
    const able = [1, 2, 3, 4, 5, 6].filter(can);
    if (last) return { face: can(last.face) ? last.face : (able[0] ?? last.face), count: able.length ? 0 : last.count };
    const face = able.reduce((best, one) => (have(one) >= have(best) ? one : best), able[0] ?? 2);
    return { face, count: have(face) };
  };
  const [mine, setMine] = useState<{ n: number; bid: Bid | null }>({ n: -1, bid: null });
  const wish = mine.n === table.n && mine.bid ? mine.bid : start();
  const set = (bid: Bid) => setMine({ n: table.n, bid });
  useEffect(() => {
    if (hint && isBid(hint)) set(hint);
  }, [hint]);
  const [least, most] = range[wish.face]!;
  return { bid: { face: wish.face, count: Math.max(1, least, Math.min(most, wish.count)) }, least, most, can, set, bidding, have, able: least > 0 };
}

function Pad({ pad, children }: { pad: ReturnType<typeof usePad>; children: ComponentChildren }) {
  const { bid, least, most, can, set, able } = pad;
  const step = (by: number): { 'data-can'?: true; disabled: boolean; onClick(): void } => {
    const ready = able && bid.count + by >= least && bid.count + by <= most;
    return { ...(ready && { 'data-can': true as const }), disabled: !ready, onClick: () => set({ ...bid, count: bid.count + by }) };
  };
  const turn = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const faces = [1, 2, 3, 4, 5, 6].filter(can);
    const face = by && faces[(faces.indexOf(bid.face) + by + faces.length) % faces.length];
    if (!face) return;
    event.preventDefault();
    set({ ...bid, face });
    (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-face='${face}']`)?.focus();
  };
  // How the call ended is told where the pad was: the eye is there, by the button, and nothing else moves.
  return (
    <div class="pad" data-shown={!!children || undefined}>
      {children}
      <div class="pad-count" role="group" aria-label="How many dice">
        <Button aria-label="One fewer" {...step(-1)}>−</Button>
        <output aria-label={`${bid.count} dice`}>{able ? bid.count : ''}</output>
        <Button aria-label="One more" {...step(1)}>+</Button>
      </div>
      <div class="pad-faces" role="radiogroup" aria-label="Which face" onKeyDown={turn}>
        {[1, 2, 3, 4, 5, 6].map((face) => (
          <button key={face} type="button" role="radio" data-face={face} tabIndex={face === bid.face ? 0 : -1} aria-checked={able && face === bid.face} aria-label={NAMES[face]} disabled={!can(face)} data-can={can(face) ? true : undefined} onClick={() => set({ ...bid, face })}>
            <Part name={`die-${face}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

function View(props: Props) {
  // On one device the seat goes round with it: whoever holds it sees their own dice. Somebody who only watches sees every cup alike.
  const { game, seats, side, seat: mine, turn, yourTurn, play, hint, over } = props;
  const { phase, hands, outcome, bids, o } = game;
  const [step, skip] = useCount(game, mine);
  const pad = usePad(props);
  const round = Array.from({ length: seats.length }, (_, k) => ((mine ?? side) + k) % seats.length).filter((n) => n !== mine);
  const shown = phase === 'shown';
  const own = mine === null ? [] : (hands[mine] ?? []);
  const told = shown && step > outcome!.there;
  const last = bids.at(-1);
  // Dice that do not count for the bid are drawn faint: one's own already before the call.
  const about = pad.bidding ? pad.bid.face : last?.face;
  const counting = (die: number) => (shown ? counts(die, outcome!) : !about || matching([die], about, isWild(game)) === 1);
  const dim = own.reduce((mask, die, n) => (counting(die) ? mask : mask | (1 << n)), 0);
  // The count begins with one's own.
  const owned = shown ? own.filter(counting).length : 0;
  let before = owned;
  const cups: ComponentChildren = round.map((n) => {
    const cup = <Cup key={n} game={game} seats={seats} of={n} step={step} before={before} on={turn.includes(n) && !shown && !over} />;
    if (shown) before += hands[n]!.filter((die) => counts(die, outcome!)).length;
    return cup;
  });
  const has = pad.have(pad.bid.face);
  const hand = mine !== null && (
    <>
      <div class="own" data-lit={(shown && step >= owned) || undefined}>
        <Tray dice={own} count={o.dice} roll={game.round} dim={dim} empty="You are out. Watch how it ends" />
        {own.length > 0 && <Part name={`cup-${mine + 1}`} class="own-cup" />}
      </div>
      {own.length > 0 && (
        <>
          <Pad pad={pad}>{shown && <Verdict game={game} seats={seats} on={told} />}</Pad>
          <Bar>
            {shown ? (
              <Big main={told} ready={yourTurn} hint={!!hint} onPress={() => (told ? void play({ roll: true }) : skip())}>{over && told ? 'All counted' : !told ? (yourTurn ? 'Skip the count' : 'Counting the dice') : yourTurn ? 'Next round' : `${seats[turn[0]!]!.name} rolls next`}</Big>
            ) : (
              <>
                <Big ready={pad.bidding && !!last} hint={!!hint && 'call' in hint && hint.call === 'liar'} onPress={() => void play({ call: 'liar' })}>Liar</Big>
                {o.spot !== 'off' && <Big ready={pad.bidding && !!last} hint={!!hint && 'call' in hint && hint.call === 'spot'} onPress={() => void play({ call: 'spot' })}>Spot on</Big>}
                <Big main ready={pad.bidding && pad.able} hint={!!hint && isBid(hint)} sub={pad.bidding && pad.able ? `You have ${has}` : ''} onPress={() => void play(pad.bid)}>{pad.bidding && pad.able ? `Bid ${words(pad.bid)}` : 'Bid'}</Big>
              </>
            )}
          </Bar>
        </>
      )}
    </>
  );
  return (
    <DicePlay hand={hand}>
      <div class="round" data-same={(!alone(seats) && mine !== null && !over) || undefined}>
        <ol class="cups" data-many={round.length > 3 || undefined} style={{ '--n': round.length, '--twos': Math.ceil(o.dice / 2), '--threes': Math.ceil(o.dice / 3) }}>{cups}</ol>
        <Stage game={game} seats={seats} step={step} whole={!own.length} />
      </div>
    </DicePlay>
  );
}

export default defineView<Game, Move>({
  View, hint: true, ends: 4200,
  // The others have theirs under their cups.
  Extra: ({ game, seats, of }) => (isYou(seats, of) ? <Left game={game} of={of} /> : null),
  status({ game, seats, yourTurn, over, turn }) {
    if (over) return null;
    if (game.phase === 'shown') return yourTurn ? 'Look at the dice, then roll again' : `${seats[turn[0]!]!.name} rolls for the next round`;
    if (!yourTurn) return null;
    // On one device the turn is a name's.
    return `${alone(seats) ? 'Your turn' : seats[turn[0]!]!.name}: ${!game.bids.length ? 'make the first bid' : game.o.spot === 'off' ? 'bid higher, or call liar' : 'bid higher, or call'}`;
  },
});
