import { useEffect, useRef, useState } from 'preact/hooks';
import { isJoker, KING, RANKS, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Card, defineView, Part, useKit, type PlayProps } from '../../kit/web/index.ts';
import { fits, type Move, type View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;
interface Sent {
  card: CardId;
  pile: number;
  seat: number;
  /** How often it came back because the game had moved on meanwhile. */
  tries: number;
}
interface Tap {
  card: CardId;
  seat: number;
}

const topOf = (pile: CardId[]) => pile.at(-1);
const both = ({ seats }: Pick<Props, 'seats'>) => seats.every((seat) => seat.you);
const nameOf = (props: Props, seat: number) => (props.seats[seat]!.you && !both(props) ? 'You' : props.seats[seat]!.name);
const moveOf = ({ card, pile, seat }: Sent, game: Seen): Move => ({ card, pile, ...(game.lent && seat === 1 && { other: true as const }) });

/** Whether it can still be played on the table as it is. */
const holds = (game: Seen, { card, pile, seat }: Sent) => game.phase === 'play' && !!game.hands[seat]?.includes(card) && fits(game.o, card, topOf(game.piles[pile]!));

/** The table with the cards on it that were sent and not answered yet: a tap shows at once, however far the host is. */
function ahead(game: Seen, sent: Sent[]): Seen {
  let now = game;
  for (const one of sent) {
    if (!holds(now, one)) continue;
    now = {
      ...now,
      hands: now.hands.map((hand, seat) => (seat === one.seat ? hand!.map((card) => (card === one.card ? null : card)) : hand)),
      piles: now.piles.map((pile, n) => (n === one.pile ? [...pile, one.card] : pile)),
      by: now.by.map((seat, n) => (n === one.pile ? one.seat : seat)),
    };
  }
  return now;
}

/** Cards on their way to the host, one after another, however fast they are tapped. */
function useSent({ game, play }: Props): [Sent[], (one: Omit<Sent, 'tries'>) => void] {
  const kit = useKit();
  const [sent, setSent] = useState<Sent[]>([]);
  const going = useRef(false);
  const latest = useRef(game);
  latest.current = game;
  const first = sent[0];
  useEffect(() => {
    if (!first || going.current) return;
    const rest = (all: Sent[]) => all.filter((one) => one !== first);
    if (!holds(game, first)) return setSent(rest);
    going.current = true;
    void play(moveOf(first, game)).then((taken) => {
      going.current = false;
      // Not taken, though it still fits: the other played in between, and it is sent once more.
      const again = !taken && first.tries < 4 && holds(latest.current, first);
      // A table tells someone who is stuck by now that it is not their turn. Here nobody has turns.
      if (!taken && !again) kit.say('Too late: the pile has changed');
      setSent((all) => (again ? [{ ...first, tries: first.tries + 1 }, ...rest(all)] : rest(all)));
    });
  });
  return [sent, (one) => setSent((all) => (all.some(({ card }) => card === one.card) ? all : [...all, { ...one, tries: 0 }]))];
}

/**
 * A tap counts when the finger comes down: that is quicker, and a click is only
 * made of the first finger, while here two thumbs, or two people, tap at once.
 * The click that follows is left alone; one without a finger, from a key or a
 * screen reader, counts.
 */
function useTap(act: () => void) {
  const at = useRef(-1000);
  const touched = () => void (at.current = performance.now());
  return {
    finger: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button) return;
        touched();
        act();
      },
      onPointerUp: touched,
    },
    click: () => void (performance.now() - at.current > 600 && act()),
  };
}

/** What a card goes on, for someone who tapped one that does not fit. */
function needs(game: Seen, card: CardId): string {
  const name = (one: number) => `${one === 0 || one === 7 ? 'an' : 'a'} ${RANKS[one]}`;
  const at = rank(card);
  const [down, up] = [(at + KING) % (KING + 1), (at + 1) % (KING + 1)];
  const text = `${name(at)} goes on ${name(down)}${game.o.doubles ? `, ${name(at)}` : ''} or ${name(up)}`;
  return text[0]!.toUpperCase() + text.slice(1);
}

type Half = 'near' | 'far';
/** The half of a pile that was touched: on a shared screen, each player reaches for it from their own side. */
const halfOf = (event: PointerEvent, pile: HTMLElement): Half => {
  const box = pile.getBoundingClientRect();
  return event.clientY < box.top + box.height / 2 ? 'far' : 'near';
};

function Slot({ card, seat, can, lit, nudge, picked, wrong, count, digit, onAct, onLet }: { card: CardId | null; seat: number; can: boolean; lit: boolean; nudge: boolean; picked: boolean; wrong: number; count: number; digit?: number; onAct?(): void; onLet?(pile: number): void }) {
  const { finger, click } = useTap(() => onAct?.());
  const press = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    // A mouse, unlike a finger, would tell the pile that it was let go, and not the card.
    event.currentTarget.setPointerCapture(event.pointerId);
    finger.onPointerDown(event);
  };
  // Whoever drags a card that goes on two piles lets go of it over one of them.
  const letGo = (event: PointerEvent) => {
    finger.onPointerUp();
    const pile = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.middle-pile .pile');
    if (pile) onLet?.(Number(pile.dataset.spot!.slice(5)));
  };
  return (
    <div class="slot" data-lit={(can && lit) || undefined} data-nudge={(can && nudge) || undefined} {...(onAct && { onPointerDown: press, onPointerUp: letGo })}>
      {card !== null && (
        <div class={wrong ? 'no' : ''} key={`${card}-${wrong}`}>
          <Card key={card} card={card} from={count ? `stock-${seat}` : ''} picked={picked} {...(onAct && { can, onTap: click })} />
        </div>
      )}
      {digit !== undefined && card !== null && <kbd aria-hidden="true">{digit}</kbd>}
    </div>
  );
}

/** Cards face down, as thick as there are many, with their number. */
function Backs({ count, spot, label }: { count: number; spot: string; label: string }) {
  const deep = Math.min(5, Math.ceil(count / 3));
  return (
    <div class="backs" data-spot={spot} role="img" aria-label={`${label}, ${count === 1 ? '1 card' : `${count} cards`}`}>
      {Array.from({ length: deep }, (_, n) => <Part key={n} name="back" style={{ translate: `${n * -0.7}px ${n * -1.3}px` }} />)}
      <b class="count">{count}</b>
    </div>
  );
}

/** One of the middle piles: the last few cards, as they fell. */
function Middle({ cards, by, side, n, can, digit, onAct }: { cards: CardId[]; by: number; side: number; n: number; can: boolean; digit?: number | undefined; onAct(half: Half): void }) {
  const half = useRef<Half>('near');
  const { finger, click } = useTap(() => onAct(half.current));
  const turned = by < 0;
  const shown = cards.slice(-4);
  const top = shown.at(-1);
  return (
    <div class="middle-pile" data-by={turned ? 'none' : by === side ? 'near' : 'far'}>
      <Part name="rest" class="rest" />
      <button
        type="button" class="pile" data-spot={`pile-${n}`} data-place={`Pile ${n + 1}`} data-can={can || undefined} aria-disabled={!can} aria-label={`Pile ${n + 1}${top === undefined ? ', empty' : isJoker(top) ? ', joker' : `, ${RANKS[rank(top)]}`}`}
        onPointerDown={(event) => {
          half.current = halfOf(event, event.currentTarget);
          finger.onPointerDown(event);
        }}
        onPointerUp={finger.onPointerUp} onClick={click}
      >
        {shown.map((card, k) => {
          const last = k === shown.length - 1;
          return (
            <Card key={card} card={card} from={last && turned ? `spare-${n % 2}` : 'far'} turn={((card * 5) % 11) - 5} class={last && turned ? 'turned' : ''}>
              {last && !turned && <i class="flash" />}
            </Card>
          );
        })}
      </button>
      {digit !== undefined && <kbd aria-hidden="true">{digit}</kbd>}
    </div>
  );
}

/** The bell. Everyone rings when they are ready, and then it begins. */
function Bell({ text, done, onRing, far }: { text: string; done: boolean; onRing?: (() => void) | undefined; far?: boolean }) {
  return (
    <button type="button" class={`bell${done ? ' done' : ''}${far ? ' for-far' : ''}`} data-can={!!onRing || undefined} disabled={!onRing} onClick={onRing}>
      <Part name="bell" />
      <b>{text}</b>
    </button>
  );
}

function View(props: Props) {
  const { side, moves, seat: mine, play, over, table } = props;
  const kit = useKit();
  const them = 1 - side;
  const [sent, send] = useSent(props);
  const game = ahead(props.game, sent);
  const { o, lent, phase, piles } = game;
  const [picked, setPicked] = useState<(CardId | null)[]>([null, null]);
  const [wrong, setWrong] = useState<(Tap & { n: number }) | null>(null);
  const [nudge, setNudge] = useState(false);

  const open = (card: CardId) => (phase === 'play' ? piles.flatMap((pile, n) => (fits(o, card, topOf(pile)) ? [n] : [])) : []);
  const plays = (seat: number) => mine !== null && !table.paused && (seat === side || lent);
  /** The card a seat holds up, while it can still go somewhere. */
  const held = picked.map((card, seat) => (card !== null && game.hands[seat]?.includes(card) && open(card).length ? card : null));
  const hold = (seat: number, card: CardId | null) => setPicked((all) => all.map((one, n) => (n === seat ? card : one)));

  // Whoever does not see a card that fits is shown it after a while, so that nobody thinks they are stuck.
  useEffect(() => {
    setNudge(false);
    const timer = setTimeout(() => setNudge(true), 7000);
    return () => clearTimeout(timer);
  }, [game.plays, game.turned, phase, sent.length]);

  const tap = (seat: number, card: CardId, at: number) => {
    if (phase !== 'play') return;
    const to = open(card);
    if (!to.length) {
      kit.sound('wrong');
      return setWrong({ card, seat, n: (wrong?.n ?? 0) + 1 });
    }
    setWrong(null);
    const ranks = new Set(to.map((n) => (isJoker(topOf(piles[n]!)!) ? -1 : rank(topOf(piles[n]!)!))));
    // Two piles that show the same are as good as one: it goes to the nearer.
    if (ranks.size === 1) {
      hold(seat, null);
      send({ card, pile: at < o.hand / 2 ? to[0]! : to.at(-1)!, seat });
    } else {
      kit.sound('tap');
      hold(seat, held[seat] === card ? null : card);
    }
  };
  const drop = (pile: number, half: Half = 'near') => {
    const seats = [side, them].filter((seat) => held[seat] !== null && open(held[seat]!).includes(pile));
    // On a shared screen each player reaches for a pile from their own side.
    const seat = seats.length > 1 && half === 'far' ? them : seats[0];
    if (seat === undefined) return;
    send({ card: held[seat]!, pile, seat });
    hold(seat, null);
  };

  // Keys: the digits are the cards, and the piles while a card is held up.
  const key = useRef((_: KeyboardEvent) => {});
  key.current = (event) => {
    const n = Number(event.key) - 1;
    if (!plays(side) || lent || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
    if (event.key === 'Escape') return hold(side, null);
    if (!(n >= 0)) return;
    if (held[side] !== null) return drop(n);
    const card = game.hands[side]?.[n];
    if (card !== null && card !== undefined) tap(side, card, n);
  };
  useEffect(() => {
    const press = (event: KeyboardEvent) => key.current(event);
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);

  const hand = (seat: number) => {
    const cards = game.hands[seat];
    const able = plays(seat);
    return (
      <div class={`hand-${seat === side ? 'near' : 'far'}${cards ? ' open' : ''}`} data-spot={seat === side ? 'near' : 'far'} data-hand={o.hand} role="group" aria-label={able && seat === side ? 'Your cards' : `Cards of ${nameOf(props, seat)}`}>
        {cards
          ? cards.map((card, n) => (
              <Slot
                key={n} card={card} seat={seat} count={game.stocks[seat]!} can={able && card !== null && open(card).length > 0} lit={o.lit} nudge={nudge} picked={card !== null && held[seat] === card}
                wrong={wrong?.card === card && wrong?.seat === seat ? wrong.n : 0} {...(able && seat === side && !lent && { digit: n + 1 })} {...(able && card !== null && { onAct: () => tap(seat, card, n), onLet: (pile: number) => drop(pile, seat === side ? 'near' : 'far') })}
              />
            ))
          : Array.from({ length: game.held[seat]! }, (_, n) => <Card key={n} card={null} />)}
        <Backs count={game.stocks[seat]!} spot={`stock-${seat}`} label={seat === side ? 'Your stock' : `Stock of ${nameOf(props, seat)}`} />
      </div>
    );
  };

  const waiting = !over && (phase === 'deal' || phase === 'won');
  const ring = (seat: number) => {
    const can = moves?.some((move) => move.ready && !!move.other === (lent && seat === 1));
    return can ? () => void play({ ready: true, ...(lent && seat === 1 && { other: true }) }) : undefined;
  };
  const bell = phase === 'won' ? 'Next game' : 'Ready';
  const said = waiting ? '' : held[side] !== null ? 'Which pile?' : wrong && phase === 'play' ? needs(game, wrong.card) : '';
  const halves = [Math.ceil(game.spare / 2), Math.floor(game.spare / 2)];
  return (
    <div class={`speed${lent ? ' lent' : ''}`} data-phase={phase} data-piles={o.piles}>
      {hand(them)}
      <div class="middle">
        <Backs count={halves[0]!} spot="spare-0" label="Cards to turn" />
        <div class="piles">
          {piles.map((pile, n) => (
            <Middle key={n} n={n} cards={pile} by={game.by[n]!} side={side} can={[0, 1].some((seat) => plays(seat) && held[seat] !== null && open(held[seat]!).includes(n))} digit={held[side] !== null && !lent ? n + 1 : undefined} onAct={(half) => drop(n, half)} />
          ))}
          {waiting && (
            <div class="bells">
              {lent && <Bell far text={bell} done={game.ready[them]!} onRing={ring(them)} />}
              <Bell text={game.ready[side] && !lent ? 'Waiting' : bell} done={game.ready[side]!} onRing={ring(side)} />
            </div>
          )}
        </div>
        <Backs count={halves[1]!} spot="spare-1" label="Cards to turn" />
      </div>
      {!lent && <p class="said">{said}</p>}
      {hand(side)}
    </div>
  );
}

/** Cards left, games won, and who has nothing to play. */
function Extra(props: Props & { of: number }) {
  const { game, of, play, moves, seat } = props;
  const left = game.held[of]! + game.stocks[of]!;
  // Two on one device: the second seat lends its hand to the first, and both lie open on one screen.
  const lends = both(props) && of === 1 && seat === 1 && !!moves?.some((move) => move.lend);
  useEffect(() => {
    if (lends) void play({ lend: true });
  }, [lends]);
  return (
    <>
      <span class={`left${left < 6 ? ' few' : ''}`} aria-label={left === 1 ? '1 card left' : `${left} cards left`}>
        <Part name="back" />
        {left}
      </span>
      {game.o.best > 1 && (
        <span class="wins" role="img" aria-label={`Games won: ${game.wins[of]}`}>
          {Array.from({ length: (game.o.best + 1) / 2 }, (_, n) => <i key={n} data-won={n < game.wins[of]! || undefined} />)}
        </span>
      )}
      {game.phase === 'play' && !game.able[of] && <span class="does">stuck</span>}
      {(game.phase === 'deal' || game.phase === 'won') && game.ready[of] && <span class="does">ready</span>}
      {both(props) && <span class="shared" />}
    </>
  );
}

function status(props: Props): string {
  const { game, side, seat } = props;
  const them = nameOf(props, 1 - side);
  if (game.phase === 'won') return `${nameOf(props, game.winner)} won this game`;
  if (game.phase === 'turning') return game.turned ? 'Both stuck. New cards are coming' : 'Here we go';
  if (game.phase === 'deal') return seat === null ? 'Not begun yet' : game.lent ? 'Ring when you are both ready' : game.ready[side] ? `Waiting for ${them}` : 'Ring the bell when you are ready';
  if (seat === null || game.lent) return '';
  return game.able[side] ? 'You can play' : `Nothing fits. ${them} can still play`;
}

export default defineView<Seen, Move>({ View, Extra, status, timed: true, ends: 1500 });
