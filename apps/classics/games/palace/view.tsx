import { ACE, cardName, cardPart, high, rank, type Card as CardId } from '../../kit/rules/cards.ts';
import { ChooseHand, Did, Heap, Left, nameOf, rankWords, says, SetHand, type ShedProps } from '../../kit/engines/shedding/view.tsx';
import { Button, Card, defineView, Hand, Part, useKit } from '../../kit/web/index.ts';
import { does, from, target, type Does, type Move, type State, type View as Seen } from './rules.ts';

type Props = ShedProps<State, Move>;

const SIGNS: Record<Does, string> = { reset: 'any next', pass: 'only 3 next', under: 'or lower', glass: 'see-through', burn: 'burns' };
/** The cards that do something in this variant, by the number on them. */
const special = (o: State['o']) => [1, 2, 6, 7, 9].flatMap((card) => (does(o, card) ? [{ number: card + 1, what: does(o, card)! }] : []));

/** A seat's rows: face up on face down. Your own can be played once the hand is empty. */
function Rows({ of, ...props }: Props & { of: number }) {
  const { game, moves, play, hint, seat, side } = props;
  const { down, up } = game.own;
  const mine = of === side && seat !== null;
  const turning = mine && moves?.some((move) => move.down !== undefined);
  // The top row is played from below, like a hand. So is it chosen.
  const below = mine && (game.phase === 'choose' ? !game.own.ready[of] : from(game, of) === 'up');
  const shown = below ? [] : up[of]!;
  return (
    <div class="rows-of" data-spot={`rows-${of}`} data-out={game.out.includes(of) || undefined} data-on={game.turn === of && game.phase === 'play' && !props.over ? true : undefined}>
      {of !== side && <span class="who">{nameOf(props, of)}</span>}
      <div class="row" style={{ '--n': game.o.rows }}>
        {Array.from({ length: Math.max(down[of]!.length, shown.length) }, (_, n) => (
          <div key={n}>
            {n < down[of]!.length && (
              <Card card={down[of]![n] ?? null} name={`down-${of}-${n}`} from="stock" {...(turning && { can: true, picked: hint?.down === n, onTap: () => void play({ down: n }) })} />
            )}
            {shown[n] !== undefined && <Card card={shown[n]!} from="stock" />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The card just turned over blind, and whether it went. */
const turned = ({ last }: Props) => last?.notes.find((note) => note.kind === 'flip')?.data as { seat: number; card: CardId; fits: boolean } | undefined;

/** What was played, or what became of the pile. */
function news(props: Props): string {
  const { game, last } = props;
  if (game.phase === 'choose') return props.moves ? 'You play these last, so choose good ones' : '';
  const flipped = turned(props);
  if (flipped && !flipped.fits) return `${says(props, flipped.seat, 'turned', 'turned')} ${cardName(flipped.card)}, and took the pile`;
  const took = last?.notes.find((note) => note.kind === 'take')?.data as { seat: number; n: number } | undefined;
  if (took) return `${says(props, took.seat, 'took', 'took')} ${took.n === 1 ? 'one card' : `${took.n} cards`}`;
  if (!game.pile.length) return '';
  const top = game.pile.at(-1)!;
  return `${says(props, top.by, 'played', 'played')} ${rankWords(top.cards[0]!, top.cards.length)}${game.closed ? ': the pile burns' : ''}`;
}

function View(props: Props) {
  const { game, moves, play, hint, seat, side, seats, last, table, turn } = props;
  const others = seats.map((_, n) => (side + n) % seats.length).slice(1);
  const take = moves?.some((move) => move.take);
  const choosing = game.phase === 'choose';
  const row = seat !== null && !choosing && from(game, side) === 'up';
  const playing = row ? game.own.up[side]! : game.hand;
  const sets = moves?.flatMap((move) => (move.cards ? [move.cards] : [])) ?? [];
  const signs = special(game.o);
  const { parts } = useKit().skin;
  const flipped = turned(props);
  const missed = flipped && !flipped.fits ? flipped : null;
  const stuck = !!take && moves!.length === 1;
  const burns = game.o.ten || game.o.four;
  // What has just burnt still lies there to be seen.
  const burnt = game.gone.length + (game.closed ? game.pile.reduce((sum, one) => sum + one.cards.length, 0) : 0);
  return (
    <div
      class="shed palace" data-seats={seats.length} data-many={playing.length > 10 || undefined} data-blind={(!choosing && seat !== null && from(game, side) === 'down') || undefined} data-does={signs.map(({ what }) => what).join(' ')}
      style={Object.fromEntries(signs.map(({ what }) => [`--mark-${what}`, `url("${new URL(parts[`mark-${what}`]?.url ?? '', document.baseURI).href}")`]))}
    >
      <div class="rows-others">{others.map((of) => <Rows key={of} {...props} of={of} />)}</div>
      <div class="middle">
        {/* Before the pile, whose own place for cards that go for good is only its edge. */}
        {burns && (
          <div class="bowl" data-spot="away">
            <Part name="bowl" />
            {last?.notes.some((note) => note.kind === 'clear') && <i class="flare" key={table.n} />}
            <span>{burnt ? `${burnt} burnt` : 'Burns here'}</span>
          </div>
        )}
        <div class="stock" data-spot="stock" role="img" aria-label={`${game.stock.length} cards to draw`}>
          {game.stock.length > 0 ? <><Card card={null} /><b class="count">{game.stock.length}</b></> : <span class="heap-empty">None left</span>}
        </div>
        <Heap
          {...props} note={news(props)} empty={choosing ? 'Pile' : 'Any card'} counted
          flies={(card, by) => ({ from: `${flipped?.card === card ? 'rows' : 'seat'}-${by}`, gone: game.closed ? 'away' : `seat-${turn[0]}` })}
          // It is in a hand by now, but everyone may see what it was.
          mark={missed && <div class="missed" key={table.n} aria-hidden="true"><Part name={cardPart(missed.card)} /></div>}
        />
      </div>
      {(signs.length > 0 || game.o.four) && (
        <ul class="signs" aria-label="What the special cards do">
          {signs.map(({ number, what }) => <li key={number}><b>{number}</b><Part name={`mark-${what}`} />{what === 'burn' && game.o.four ? 'or 4 alike burn' : SIGNS[what]}</li>)}
          {game.o.four && !game.o.ten && <li><b>4 alike</b> burn</li>}
        </ul>
      )}
      <Rows {...props} of={side} />
      {choosing && moves ? (
        <ChooseHand cards={[...game.own.up[side]!, ...game.hand].sort((a, b) => high(a) - high(b) || a - b)} start={game.own.up[side]!} count={game.o.rows} button={(missing) => (missing ? `Choose ${missing} more` : 'Lay these face up')} props={props} move={(up) => ({ up }) as Move} />
      ) : seat === null ? (
        <Hand cards={Array(game.hands[side]!.length).fill(null)} label="Cards, face down" />
      ) : (
        <SetHand cards={playing} sets={sets} props={props} single={(card) => !!does(game.o, card)} {...(row && { label: 'Your cards, face up' })} {...(missed && { from: 'pile' })} dim={stuck} refuse={(card) => void (props.yourTurn && play({ cards: [card] }))}>
          {take && <Button data-can kind={stuck ? 'main' : 'plain'} class={hint?.take ? 'hinted' : ''} onClick={() => void play({ take: true })}>Take the pile</Button>}
        </SetHand>
      )}
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const did = game.did[of];
  const left = game.hands[of]!.length + game.own.up[of]!.length + game.own.down[of]!.length;
  return (
    <>
      {left ? <Left n={left} /> : <span class="shed-rank">out</span>}
      {did && left > 0 && <Did>{did === 'take' ? 'took' : 'burnt'}</Did>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn, side, seat, over } = props;
  if (over) return null;
  if (game.phase === 'choose') return yourTurn ? `Choose ${game.o.rows === 3 ? 'three' : 'four'} cards to lie face up` : 'Waiting for the others to choose';
  if (seat !== null && game.out.includes(side)) return 'You are out, and safe';
  if (!yourTurn) return null;
  const on = target(game);
  const what = on !== null && does(game.o, on);
  const more = on === null ? '' : what === 'pass' ? 'only a three goes' : what === 'under' ? 'seven or lower' : rank(on) === ACE ? 'an ace' : `${rankWords(on).replace(/^an? /, '')} or higher`;
  if (from(game, side) === 'down') return `Turn over a card${more && `: ${more}`}`;
  if (!more) return 'Play what you like';
  if (props.moves!.length === 1) return `${what === 'pass' ? 'You have no three' : what === 'under' ? 'You have no seven or lower' : `You cannot beat ${rankWords(on!)}`}: take the pile`;
  return `${more.replace(/^./, (letter) => letter.toUpperCase())}, or take the pile`;
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 2000 });
