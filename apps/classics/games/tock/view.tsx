import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ACE, cardName, isJoker, JACK, KING, QUEEN, rank } from '../../kit/rules/cards.ts';
import { Board, Button, Card, defineView, Part, still, useKit, usePick, type At, type Pick, type PlayProps } from '../../kit/web/index.ts';
import { placeAt, shapeOf } from './places.ts';
import { armOf, armsOf, HOME, movesFor, ownerOf, partnerOf, PART, startOf, YARD, type Move, type O, type View as Seen } from './rules.ts';

type Props = PlayProps<Seen, Move>;
type Walk = Extract<Move, { card: number }> & { marble: number; to: number };

/** Every place is drawn this wide, so that a finger finds it: far wider than the hollow. */
const WIDE = 1.5;
const SEVEN = 6, FOUR = 3;
const SHORT = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const WORDS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'];

// ---------- words ----------

const isYou = ({ seats }: Props, seat: number): boolean => seats[seat]!.you && seats.filter((one) => one.you).length === 1;
const nameOf = (props: Props, seat: number): string => (isYou(props, seat) ? 'You' : props.seats[seat]!.name);
const whose = (props: Props, seat: number): string => (isYou(props, seat) ? 'your' : `${props.seats[seat]!.name}’s`);
const stepsOf = (n: number): string => `${n} ${n === 1 ? 'step' : 'steps'}`;

/** What a card does, while it is picked. */
function does(o: O, of: number): string {
  const can = of === ACE ? 'bring one out, or go 1 or 11' : of === KING ? 'bring one out, or go 13' : of === QUEEN ? 'go 12 steps' : of === FOUR ? 'go 4 steps back'
    : of === JACK ? (o.jack === 'swap' ? 'swap with a marble on the ring' : 'go 11 steps')
    : of === SEVEN && o.seven === 'split' ? 'share 7 steps, and use them all' : `go ${of + 1} steps`;
  return `${WORDS[of]}: ${can}`;
}
/** What happened last. */
function told(props: Props): string {
  const { done } = props.game;
  if (!done) return props.game.no === 1 ? 'An ace or a king brings a marble out' : '';
  const card = isJoker(done.card) ? `the joker${done.as >= 0 ? ` as ${SHORT[done.as]}` : ''}` : cardName(done.card);
  const who = nameOf(props, done.seat);
  const sent = done.hit >= 0 ? `and sent ${whose(props, done.hit)} marble back` : '';
  const what = done.how === 'out' ? `came out ${sent}` : done.how === 'swap' ? `swapped with ${whose(props, done.hit)} marble` : done.how === 'away' ? 'threw it away'
    : done.how === 'home' ? 'went home' : `${done.how === 'back' ? '4 back' : stepsOf(done.steps)} ${sent}`;
  return `${who} played ${card}: ${what.trim()}`;
}

function status(props: Props): string | null {
  const { game, seat, yourTurn, over } = props;
  if (over || seat === null) return null;
  const partner = partnerOf(game.o, game.seats, seat);
  if (game.phase === 'give') return yourTurn ? `Choose a card for ${props.seats[partner]!.name}` : 'Waiting for the others to pass a card';
  if (!yourTurn) return null;
  if (game.seven) return `Seven: ${stepsOf(game.seven.left)} left`;
  const mover = movesFor(game, game.at, seat);
  return mover === seat ? null : `Your turn: move ${whose(props, mover)} marbles`;
}

// ---------- marbles on their way ----------

const HOP = 165;
/** Where the marbles are drawn: the one that moved goes along the ring, a few hollows at a time. */
function useWalk({ game, last }: Props, dropped: { current: boolean }): number[] {
  const kit = useKit();
  const [shown, setShown] = useState(game.at);
  const heard = useRef(last?.n);
  useLayoutEffect(() => {
    const walk = last?.n === heard.current ? undefined : (last?.notes.find((note) => note.kind === 'walk')?.data as { marble: number; way: number[] } | undefined);
    heard.current = last?.n;
    const here = dropped.current;
    dropped.current = false;
    const { how, hit } = game.done ?? {};
    const arrive = () => {
      setShown(game.at);
      if (walk) kit.sound(how === 'swap' ? 'slide' : hit !== undefined && hit >= 0 ? 'capture' : how === 'home' ? 'score' : 'stone');
    };
    const hops = walk && !still() && !here ? walk.way.slice(0, -1).filter((_, n) => n % 3 === 2 && n < walk.way.length - 2) : [];
    if (!hops.length) return arrive();
    const timers = [...hops, -1].map((place, n) => setTimeout(() => {
      if (place < 0) return arrive();
      kit.sound('stone');
      setShown((at) => at.map((was, marble) => (marble === walk!.marble ? place : was)));
    }, n * HOP));
    return () => timers.forEach(clearTimeout);
  }, [game]);
  return shown.length === game.at.length ? shown : game.at;
}

// ---------- the board ----------

function Ring({ pick, at, ...props }: Props & { pick: Pick<Walk>; at: number[] }) {
  const { game, side, over } = props;
  const { seats, o, done } = game;
  const arms = armsOf(seats);
  const { rim } = shapeOf(arms);
  const cells = useMemo(() => [...Array.from({ length: arms * PART }, (_, n) => n), ...[HOME, YARD].flatMap((from) => Array.from({ length: seats * 4 }, (_, n) => from + n).filter((place) => place % 4 < o.marbles))], [seats, o]);
  const spots = useMemo(() => new Map(cells.map((place) => [place, placeAt(arms, (seat) => armOf(seats, seat), place, armOf(seats, side))])), [cells, side]);
  const where = (place: At) => {
    const [x, y] = spots.get(place as number)!;
    return [x + rim - WIDE / 2, y + rim - WIDE / 2] as const;
  };
  const starts = Array.from({ length: seats }, (_, seat) => startOf(seats, seat));
  const kindOf = (place: number): { seat: number; label: string; class: string } => {
    if (place >= HOME) {
      const seat = Math.floor((place % 100) / 4);
      return { seat, label: `${whose(props, seat)} ${place >= YARD ? 'yard' : `home, hollow ${(place % 4) + 1}`}`, class: 'own' };
    }
    const seat = starts.indexOf(place);
    return seat < 0 ? { seat, label: `ring, hollow ${place + 1}`, class: '' } : { seat, label: `${whose(props, seat)} start`, class: 'own start' };
  };
  return (
    <Board
      label="Tock board" art={`board-${arms}`} cols={rim * 2} rows={rim * 2} cells={cells} where={where} pick={pick}
      spot={(place) => {
        const { seat, label, class: extra } = kindOf(place as number);
        return { label, class: extra, size: WIDE, ...(seat >= 0 && { content: <Part name={`nest-${seat}`} /> }) };
      }}
      pieces={at.map((place, marble) => ({ at: place, id: marble, part: `marble-${ownerOf(game, marble)}`, size: WIDE, label: `${whose(props, ownerOf(game, marble))} marble` }))}
      marks={done && done.to >= 0 && !over ? [{ at: done.from, kind: 'left' }, { at: done.to, kind: 'last' }] : []}
    />
  );
}

// ---------- the whole of it ----------

function View(props: Props) {
  const { game, moves, play, hint, seat, table } = props;
  const { o, hand, seven, phase } = game;
  const [chosen, setChosen] = useState<number | null>(null);
  const [as, setAs] = useState<number | null>(null);
  useEffect(() => {
    setChosen(null);
    setAs(null);
  }, [table.n]);
  useEffect(() => {
    if (!hint) return;
    setChosen('give' in hint ? hint.give : hint.card);
    setAs('card' in hint ? (hint.as ?? null) : null);
  }, [hint]);

  const cardOf = (move: Move) => ('give' in move ? move.give : move.card);
  const able = useMemo(() => new Set((moves ?? []).map(cardOf)), [moves]);
  // The only card that can be played is picked up already.
  const only = phase === 'play' && able.size === 1 && moves!.some((move) => 'to' in move) ? [...able][0]! : null;
  const picked = seven ? null : chosen !== null && able.has(chosen) ? chosen : only;
  const card = seven?.card ?? picked;
  const stands = seven?.as ?? as;
  const walks = useMemo(
    () => (moves ?? []).filter((move): move is Walk => 'card' in move && move.to !== undefined && move.card === card && (move.as === undefined || move.as === stands)),
    [moves, card, stands],
  );
  /** Nothing goes to a marble: the card itself goes, to a partner or away. */
  const lets = moves !== null && !moves.some((move) => 'to' in move);

  const dropped = useRef(false);
  const at = useWalk(props, dropped);
  const from = (move: Walk) => game.at[move.marble]!;
  const walkHint = hint && 'card' in hint && hint.to !== undefined ? (hint as Walk) : null;
  const one = usePick<Walk>({ moves: walks.length ? walks : null, play, from, to: (move) => move.to, hint: walkHint });
  // Before a marble is chosen, wherever only one can go is lit as well, and a tap there is enough.
  const straight = useMemo(() => {
    const by = new Map<number, Walk | null>();
    for (const move of walks) by.set(move.to, !by.has(move.to) || from(move) >= YARD ? move : null);
    return by;
  }, [walks]);
  const quick = (place: At) => (one.picked === null ? straight.get(place as number) : null);
  const pick: Pick<Walk> = {
    ...one,
    targets: one.picked === null ? new Set([...straight].flatMap(([to, move]) => (move ? [to] : []))) : one.targets,
    can: (place) => one.can(place) || !!quick(place),
    tap(place) {
      const move = one.sources.has(place) ? null : quick(place);
      if (!move) return one.tap(place);
      play(move);
      return true;
    },
    drop(start, end) {
      dropped.current = one.drop(start, end);
      return dropped.current;
    },
  };

  const partner = seat === null ? -1 : partnerOf(o, game.seats, seat);
  const tap = (tapped: number) => {
    if (tapped !== picked) {
      setAs(null);
      return setChosen(tapped);
    }
    if (lets) return void play(phase === 'give' ? { give: tapped } : { card: tapped });
    if (as !== null) setAs(null);
    else setChosen(null);
  };
  const verb = phase === 'give' ? 'Pass' : 'Throw';
  const asks = picked !== null && isJoker(picked) && as === null && !lets;
  const fresh = game.got >= 0 && hand.includes(game.got) && hand.length === (game.no % 3 === 1 ? 5 : 4);
  const tell =
    asks ? 'Which card is the joker?'
    : lets && picked !== null ? (phase === 'give' ? `Tap it again to pass it to ${props.seats[partner]!.name}` : 'Tap it again to throw it away')
    : seven && moves ? 'The rest goes to other marbles'
    : card !== null && walks.length ? does(o, stands ?? rank(card))
    // This tells of the hand, so it stands where the curtain hides it, never in the status.
    : lets && phase === 'play' ? 'Nothing can move: throw a card away'
    : fresh ? `${props.seats[partner]!.name} passed you ${isJoker(game.got) ? 'a joker' : cardName(game.got)}`
    : told(props);
  const ranks = asks ? new Set(moves!.flatMap((move) => ('card' in move && move.card === picked ? [move.as!] : []))) : null;
  const { done } = game;
  return (
    <div class="tock">
      <div class="field">
        <Ring {...props} pick={pick} at={at} />
        <div class="lies" data-spot="pile">
          {done && (
            <Card key={done.card} card={done.card} from={`seat-${done.seat}`} turn={(done.card % 7) - 3}>
              {isJoker(done.card) && done.as >= 0 && <b class="stands">{SHORT[done.as]}</b>}
            </Card>
          )}
        </div>
      </div>
      <div class="holds">
        <p class="tell" aria-live="polite">{tell}</p>
        {ranks ? (
          <div class="ranks" role="group" aria-label="The joker stands for">
            {SHORT.map((name, of) => (of !== JACK || o.jack === 'swap') && (
              <button key={name} type="button" class="rank" data-can={ranks.has(of) || undefined} disabled={!ranks.has(of)} aria-label={WORDS[of]} onClick={() => setAs(of)}>{name}</button>
            ))}
            {picked !== only && <Button kind="quiet" icon="close" aria-label="Another card" onClick={() => setChosen(null)} />}
          </div>
        ) : (
          <div class="cards" role="group" aria-label="Your cards">
            {hand.map((held) => {
              const can = able.has(held) && !seven;
              return (
                <Card key={held} card={held} from="pile" can={can} dim={!!moves && !can} picked={held === picked} {...(can && { onTap: () => tap(held) })}>
                  {held === picked && lets && <b class="verb">{verb}</b>}
                  {held === picked && as !== null && <b class="stands">{SHORT[as]}</b>}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Beside a name: whose marbles are which, how many are home, and the cards left. */
function Extra({ game, of, seat }: Props & { of: number }) {
  const home = game.at.filter((place, marble) => ownerOf(game, marble) === of && place >= HOME && place < YARD).length;
  return (
    <>
      <Part name={`marble-${of}`} />
      <span aria-label={`${home} of ${game.o.marbles} marbles home`}>{home}/{game.o.marbles}</span>
      <span class="left-over" aria-label={`${game.counts[of]} cards`}>{game.counts[of]}</span>
      {seat !== null && partnerOf(game.o, game.seats, seat) === of && (
        <span class="partner" aria-label="your partner"><svg viewBox="0 0 26 18" aria-hidden="true"><circle cx="9" cy="9" r="7" /><circle cx="17" cy="9" r="7" /></svg><b>partner</b></span>
      )}
    </>
  );
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 1900 });
