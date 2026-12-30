import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { Did, Left, says, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, Card, defineView, Hand, Part, useKit, useTicker } from '../../kit/web/index.ts';
import { claims, said, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;

const SIGNS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const big = (text: string) => text.replace(/^./, (letter) => letter.toUpperCase());
/** "two sevens", "no sevens". With two packs, up to eight. */
const holding = (as: number, n: number) => (n === 0 ? `no ${said(as)}` : n > 4 ? `${n} ${said(as)}` : said(as, n));
const held = (hand: readonly CardId[], as: number) => hand.filter((card) => rank(card) === as);
/** The most cards drawn on the pile. Under them, more would not be seen. */
const DRAWN = 18;

// ---------- the pile ----------

/** Cards thrown on a heap, the last play fanned out on top of it, and turned over once somebody doubts it. */
function Pile({ game, side, seat }: Props) {
  const { shown } = game.own;
  const cards = game.pile.flatMap((play, k) => play.cards.map((card, n) => ({ card: card as CardId | null, by: play.by, n, of: play.cards.length, top: k === game.pile.length - 1, as: play.as })));
  const goes = shown && (shown.loser !== side || seat === null) ? { gone: `seat-${shown.loser}` } : {};
  return (
    <div class="mound" data-spot="pile" data-shown={shown ? true : undefined} role="group" aria-label={cards.length ? `The pile, ${cards.length === 1 ? '1 card' : `${cards.length} cards`}` : 'No cards on the table'}>
      {!cards.length && <span class="none">The pile</span>}
      {cards.map(({ card, by, n, of, top, as }, k) => {
        if (k < cards.length - DRAWN) return null;
        const open = top && shown !== null;
        const false_ = open && rank(card!) !== as;
        // Your own card keeps its name, so that it flies from your hand to the pile, face down, and back.
        const name = card === null ? `pile-${k}` : `card-${card}`;
        return (
          <div key={k} class={`thrown${top ? ' top' : ''}`} style={{ '--k': k, '--n': n - (of - 1) / 2, '--x': ((k * 37) % 23) - 11, '--y': ((k * 29) % 17) - 8, '--turn': `${((k * 53) % 61) - 30}deg` }}>
            <Card card={open ? card : null} name={name} from={`seat-${by}`} {...goes} class={open ? 'turned' : ''}>
              {false_ && <Part name="lie" class="stamp" label="not what was said" />}
            </Card>
          </div>
        );
      })}
      {cards.length > 0 && <b class="count" aria-hidden="true">{cards.length}</b>}
    </div>
  );
}

/** What was said last, as large as it is important; then whether it was true. */
function Claim(props: Props) {
  const { game, last, over } = props;
  const play = game.pile.at(-1);
  const took = last?.notes.find((note) => note.kind === 'take')?.data as { seat: number; n: number } | undefined;
  const { shown } = game.own;
  if (!play && over && game.out.length) return <p class="claim quiet" key="out">It was true. {says(props, game.out[0]!, 'have', 'has')} no cards left</p>;
  if (!play) return <p class="claim quiet" key="none">{took ? <>{says(props, took.seat, 'took', 'took')} {took.n === 1 ? 'one card' : `${took.n} cards`}</> : <>{says(props, game.turn, 'begin', 'begins')} with aces</>}</p>;
  const true_ = play.cards.every((card) => rank(card) === play.as);
  if (shown || over) {
    const n = game.pile.reduce((sum, one) => sum + one.cards.length, 0);
    return (
      <div class="claim" key="verdict">
        {shown && <p class="before" aria-hidden="true">{says(props, shown.doubter, 'doubt it', 'doubts it')}</p>}
        <p class="verdict" data-true={true_}>
          <Part name={true_ ? 'true' : 'lie'} />
          <span>
            <b>{true_ ? 'It was true' : 'It was a lie'}</b>
            <small>{shown ? `${says(props, shown.loser, 'take', 'takes')} ${n === 1 ? 'the card' : n === 2 ? 'both cards' : `all ${n} cards`}` : `${says(props, play.by, 'said', 'said')} ${said(play.as, play.cards.length)}`}</small>
          </span>
        </p>
      </div>
    );
  }
  return (
    <p class="claim" key={game.own.plays}>
      <small>{game.own.asked.length ? says(props, play.by, 'say', 'says') : says(props, play.by, 'said', 'said')}</small>
      <b>{big(said(play.as, play.cards.length))}</b>
    </p>
  );
}

/** The time there is left to doubt. */
function Fuse({ table, game, now }: Props) {
  const on = table.wakes > 0 && game.own.asked.length > 0;
  useTicker(100, on && !table.paused);
  if (!on) return <i class="fuse" />;
  const left = Math.max(0, table.wakes - (table.paused || now()));
  return <i class="fuse" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds to doubt`}><i style={{ scale: `${Math.min(1, left / (game.o.time * 1000))} 1` }} /></i>;
}

/** The ranks in a row: what was said, what comes next, and in how many turns it is yours. */
function Ranks({ game, side, seat }: Props) {
  const { last, asked, shown } = game.own;
  const open = asked.length > 0 || shown !== null;
  const next = claims(game);
  // Whose turn it is once this play is settled.
  const from = open ? (game.turn + 1) % game.seats : game.turn;
  const yours = game.o.ranks === 'up' && seat !== null ? (last + 1 + ((side - from + game.seats) % game.seats)) % 13 : -1;
  return (
    <ol class="ranks" aria-label="The ranks in order">
      {SIGNS.map((sign, as) => (
        <li key={sign} data-now={open ? as === last : next.includes(as)} data-yours={as === yours || undefined} aria-current={(open ? as === last : next.includes(as)) || undefined}>
          {sign}
          {as === yours && <span class="heard">, yours next</span>}
        </li>
      ))}
    </ol>
  );
}

// ---------- what you do ----------

const Do = ({ text, children }: { text: ComponentChildren; children?: ComponentChildren }) => (
  <div class="do">
    <p>{text}</p>
    <div>{children}</div>
  </div>
);

/** To believe it or not. */
function Answer({ game, play, hint }: Props) {
  const { as } = game.pile.at(-1)!;
  return (
    <Do text={`You hold ${holding(as, held(game.hand, as).length)}`}>
      <button type="button" class={`doubt${hint?.doubt ? ' hinted' : ''}`} data-can data-place="Doubt" onClick={() => void play({ doubt: true })}>
        <Part name="bell" />
        I doubt it
      </button>
      <Button class={`trust${hint?.trust ? ' hinted' : ''}`} data-can onClick={() => void play({ trust: true })}>Let it go</Button>
    </Do>
  );
}

function View(props: Props) {
  const { game, play, hint, yourTurn, seat, side, table, over } = props;
  const kit = useKit();
  const asked = game.own.asked.length > 0;
  const mine = yourTurn && !asked;
  const able = claims(game);
  const best = able.reduce((one, other) => (held(game.hand, other).length > held(game.hand, one).length ? other : one));
  const [wish, setWish] = useState<{ n: number; as: number; cards: CardId[] | null }>({ n: -1, as: 0, cards: null });
  useEffect(() => void (hint?.cards && setWish({ n: table.n, as: hint.as!, cards: hint.cards })), [hint]);
  const own = wish.n === table.n && able.includes(wish.as);
  const as = own ? wish.as : best;
  const honest = held(game.hand, as).slice(0, game.o.most);
  // The true cards are picked to begin with: to be honest takes one tap.
  const picked = !mine ? [] : ((own && wish.cards) || honest);
  const tap = (card: CardId) => {
    kit.sound('tap');
    setWish({ n: table.n, as, cards: picked.includes(card) ? picked.filter((one) => one !== card) : [...picked, card].slice(-game.o.most) });
  };
  const bluff = picked.some((card) => rank(card) !== as);
  return (
    <div class={`shed cheat${game.hand.length > 26 ? ' many' : ''}`}>
      <Ranks {...props} />
      <div class="middle">
        <Claim {...props} />
        <Pile {...props} />
        <Fuse {...props} />
      </div>
      {mine ? (
        <Do text={`You hold ${holding(as, held(game.hand, as).length)}${honest.length ? '' : ', so bluff with any cards'}`}>
          {able.length > 1 && (
            <div class="which" role="radiogroup" aria-label="What to say">
              {able.map((one) => <button key={one} type="button" role="radio" data-can aria-checked={one === as} aria-label={said(one)} onClick={() => setWish({ n: table.n, as: one, cards: null })}>{SIGNS[one]}</button>)}
            </div>
          )}
          <Button kind="main" class="say" data-can={picked.length > 0 || undefined} disabled={!picked.length} onClick={() => void play({ cards: picked, as })}>
            {picked.length ? <>{bluff && <Part name="lie" />}Say “{said(as, picked.length)}”</> : `Choose 1${game.o.most > 1 ? ` to ${game.o.most}` : ''}`}
          </Button>
        </Do>
      ) : yourTurn ? (
        <Answer {...props} />
      ) : (
        <Do text="" />
      )}
      {seat === null ? (
        <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" />
      ) : (
        game.hand.length > 0 && !over && <Hand cards={game.hand} rows={4} from="pile" picked={picked} {...(mine && { can: () => true, onTap: tap })} />
      )}
    </div>
  );
}

// ---------- beside a name ----------

function Extra({ game, of, over }: Props & { of: number }) {
  const { asked, shown } = game.own;
  const play = game.pile.at(-1);
  const did = play?.by === of && (asked.length > 0 || shown) ? 'says' : { doubt: 'doubts', trust: 'ok' }[game.did[of]!];
  return (
    <>
      <Left n={game.hands[of]!.length} />
      {!over && did && <Did>{did}</Did>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, seats, over, side, seat } = props;
  if (over) return null;
  const { asked, shown } = game.own;
  if (shown) return `${says(props, shown.doubter, 'doubted', 'doubted')} it`;
  if (yourTurn) return asked.length ? 'Do you believe it?' : `Your turn: say ${claims(game).map((as) => said(as)).join(' or ')}`;
  if (!asked.length) return null;
  if (seat !== null && game.turn === side) return seats.length === 2 ? 'Do they believe you?' : 'Does anyone doubt you?';
  return 'The others may still doubt';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2600 });
