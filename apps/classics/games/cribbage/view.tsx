import { useEffect, useState } from 'preact/hooks';
import { nameOf, Rack } from '../../kit/engines/melds/view.tsx';
import { cardName, type Card as CardId } from '../../kit/rules/cards.ts';
import { Button, Card, defineView, Part, still, type PlayProps } from '../../kit/web/index.ts';
import { counts, scoreOf, type Line } from './count.ts';
import type { Counted, Move, View as Seen } from './rules.ts';
import { boardOf, holeAt } from './track.ts';

type Props = PlayProps<Seen, Move>;

/** "Your", "Ivy’s". */
const whose = (props: Props, seat: number): string => (nameOf(props, seat) === 'You' ? 'Your' : `${nameOf(props, seat)}’s`);
const lower = (text: string): string => (text.startsWith('Your') ? text.replace('Your', 'your') : text);
const percent = (part: number, whole: number): string => `${(part / whole) * 100}%`;

// ---------- the board ----------

function Pegboard(props: Props) {
  const { game: { o, pegs, seats } } = props;
  const { width, height } = boardOf(o.to, seats);
  return (
    <div class="pegboard" style={{ '--ratio': width / height, '--unit': `${100 / width}cqw` }} role="img" aria-label={pegs.map((_, seat) => `${nameOf(props, seat)} ${scoreOf(props.game, seat)}`).join(', ') + `, of ${o.to}`}>
      <Part name={`board-${o.to}-${seats}`} class="wood" />
      {pegs.flatMap((pair, seat) => pair.map((hole, n) => {
        const [x, y] = holeAt(hole, seat, o.to, seats);
        return (
          <span key={`${seat}-${n}`} class={hole === Math.max(...pair) ? 'front' : ''} data-fly={`peg-${seat}-${n}`} style={{ left: percent(x, width), top: percent(y, height), zIndex: Math.round(y * 10) }}>
            <Part name={`peg-${seat}`} />
          </span>
        );
      }))}
    </div>
  );
}

// ---------- what just happened ----------

const THREE = ['', '', 'a pair', 'three of a kind', 'four of a kind'];
/** What scored in the play, in a few words. */
function spoken({ kind, cards, points }: Line): string {
  switch (kind) {
    case 'fifteen': return '15 for 2';
    case 'thirtyone': return '31 for 2';
    case 'pair': return `${THREE[cards.length]} for ${points}`;
    case 'run': return `a run of ${points}`;
    case 'heels': return `${cardName(cards[0]!)} turned up, 2`;
    case 'start': return '3 for not dealing first';
    case 'last': return 'the last card, 1';
    default: return 'a go, 1';
  }
}
function news(props: Props): string {
  const { game, last } = props;
  const told: string[] = [];
  for (const { kind, data } of last?.notes ?? []) {
    const { seat = 0, lines = [] } = (data ?? {}) as { seat?: number; lines?: Line[] };
    const who = nameOf(props, seat);
    if (kind === 'pass') told.push(`${who} ${who === 'You' ? 'say' : 'says'} go`);
    if (kind === 'score' && lines.length) told.push(`${who}: ${lines.map(spoken).join(', ')}`);
  }
  if (!told.length && !game.no && game.phase === 'lay') {
    const who = nameOf(props, game.dealer);
    return `${who} cut the ${cardName(game.lots[game.dealer]!)}, the lowest card, and ${who === 'You' ? 'deal' : 'deals'} first`;
  }
  return told.join(' · ');
}

// ---------- the deal and the play ----------

/** The pack, with the starter on it once it is turned up. */
function Deck({ game }: Props) {
  return (
    <figure class="deck">
      <div class="pile" data-spot="stock">
        {[2, 1].map((n) => <Part key={n} name="back" class="pile-under" style={{ translate: `${n * 1.5}px ${n * 2}px` }} />)}
        <Card key={game.starter} card={game.starter < 0 ? null : game.starter} class={game.starter < 0 ? '' : 'turned'} />
      </div>
      <figcaption>{game.starter < 0 ? 'Pack' : 'Starter'}</figcaption>
    </figure>
  );
}

/** The crib, face down on the dealer's side. With cards picked, a tap on it lays them there. */
function Crib(props: Props & { lay: Move | null }) {
  const { game, lay, play, last, side } = props;
  const name = `${whose(props, game.dealer)} crib`;
  // Where one device is passed round, all of this comes again with every turn: only what is new flies.
  const from = game.phase !== 'lay' ? undefined : last && last.seat >= 0 && last.seat !== side ? `seat-${last.seat}` : 'hand';
  return (
    <figure class="crib-pile">
      <button type="button" class="pile" data-spot="crib" data-place={name} data-can={lay ? true : undefined} aria-disabled={!lay} aria-label={`${name}, ${game.cribbed} cards`} onClick={() => lay && void play(lay)}>
        {!game.cribbed && <span class="pile-empty">Crib</span>}
        {Array.from({ length: game.cribbed }, (_, n) => <Card key={n} card={null} name={`crib-${n}`} from={from} turn={(n * 7) % 9 - 4} />)}
      </button>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

/** The cards played on the way to 31, and before them, smaller and darker, those that are done with. */
function Table(props: Props) {
  const { game, side } = props;
  const newest = game.table.at(-1)?.card;
  const past = game.table.slice(0, game.from), now = game.table.slice(game.from);
  const row = (cards: Seen['table'], kind: string) => (
    <div class={kind} style={{ '--n': cards.length }}>
      {cards.map(({ card, seat }) => (
        <span key={card} class={seat === side ? 'near' : ''}><Card card={card} from={card === newest ? `seat-${seat}` : undefined} dim={kind === 'past' || (!game.count && game.phase === 'play')} /></span>
      ))}
    </div>
  );
  return (
    <div class="table-cards" data-spot="table" data-place="Played cards">
      {past.length > 0 && row(past, 'past')}
      {now.length > 0 && row(now, 'now')}
    </div>
  );
}

// ---------- the count ----------

const KINDS: Record<string, string> = { fifteen: 'Fifteen', run: 'Run', flush: 'Flush', nobs: 'His nobs' };
const nameOfLine = ({ kind, cards }: Line): string => (kind === 'pair' ? ['', '', 'Pair', 'Three of a kind', 'Four of a kind'][cards.length]! : kind === 'run' ? `Run of ${cards.length}` : KINDS[kind]!);
/** How long each line is looked at, in ms. */
const BEAT = 560;

/** The five cards, the starter a little apart. */
function Five({ cards, starter, lit, from }: { cards: readonly CardId[]; starter: CardId; lit: readonly CardId[] | null; from: string }) {
  const one = (card: CardId) => <Card key={card} card={card} from={from} dim={!!lit && !lit.includes(card)} class={lit?.includes(card) ? 'lit' : ''} />;
  return (
    <div class="five">
      {cards.map(one)}
      <i />
      {one(starter)}
    </div>
  );
}

/** One hand counted: its combinations come one after another, and each lights its cards. */
function Lines({ one, starter, at, onLook, look }: { one: Counted; starter: CardId; at: number; look: number | null; onLook(n: number | null): void }) {
  const lit = look ?? (at < one.lines.length ? at : null);
  let sum = 0;
  return (
    <>
      <Five cards={one.cards} starter={starter} lit={lit === null ? null : one.lines[lit]!.cards} from={one.crib ? 'crib' : `seat-${one.seat}`} />
      <ol class="combos" data-many={one.lines.length > 5 || undefined}>
        {!one.lines.length && <li class="none">Nothing in it</li>}
        {one.lines.slice(0, at + 1).map((line, n) => {
          sum += line.points;
          return (
            <li key={n}>
              <button type="button" aria-pressed={look === n} data-lit={lit === n || undefined} onClick={() => onLook(look === n ? null : n)}>
                <span>{nameOfLine(line)}</span>
                <small>{line.cards.map(cardName).join(' ')}</small>
                <b>{line.points}</b>
                <i aria-label={`${sum} so far`}>{sum}</i>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

const PAD = Array.from({ length: 30 }, (_, n) => n);

function Show(props: Props) {
  const { game, moves, play, over, table, hint } = props;
  const { counted, seats, dealer, starter } = game;
  const next = counts(game);
  const asked = !!moves?.some((move) => move.say !== undefined);
  // Before you say what your own is worth, the last count stays until you have seen it.
  const [ready, setReady] = useState(-1);
  const saying = asked && (!counted.length || ready === table.n);
  // Any hand that is counted can be looked at again.
  const [back, setBack] = useState<{ n: number; of: number } | null>(null);
  const shown = back?.n === table.n ? back.of : counted.length - 1;
  const one = saying ? undefined : counted[shown];
  const newest = shown === counted.length - 1 && back?.n !== table.n;
  const many = one?.lines.length ?? 0;
  const [at, setAt] = useState(0);
  const [look, setLook] = useState<number | null>(null);
  const [said, setSaid] = useState<number | null>(null);
  useEffect(() => {
    setLook(null);
    if (!newest || still()) return setAt(many);
    setAt(0);
    const timer = setInterval(() => setAt((now) => Math.min(now + 1, many)), BEAT);
    return () => clearInterval(timer);
  }, [`${game.no}/${shown}`, newest]);
  useEffect(() => setSaid(hint?.say ?? null), [table.n, hint]);

  const crib = counted.length === seats;
  const title = (of: number, isCrib: boolean) => `${whose(props, of)} ${isCrib ? 'crib' : 'hand'}`;
  const points = one ? one.lines.slice(0, at + 1).reduce((sum, line) => sum + line.points, 0) : 0;
  const order = [...Array.from({ length: seats }, (_, n) => (dealer + 1 + n) % seats), dealer];
  const missed = one && one.said !== null && one.said !== one.points;
  return (
    <div class="show">
      {!saying && (
        <header>
          <h2>{one ? title(one.seat, one.crib) : title(next, crib)}</h2>
          {one && <output key={points}>{points}</output>}
        </header>
      )}
      {one ? <Lines one={one} starter={starter} at={at} look={look} onLook={setLook} /> : <Five cards={(crib ? game.crib : game.hands![next])!} starter={starter} lit={null} from={crib ? 'crib' : `seat-${next}`} />}
      {!one && !saying && <div class="combos" />}
      {missed && at >= many && <p class="missed">{nameOf(props, one.seat)} said {one.said}. {nameOf(props, one.taker)} {nameOf(props, one.taker) === 'You' ? 'take' : 'takes'} {Math.abs(one.points - one.said!)}</p>}
      {saying && (
        <div class="pad" role="group" aria-label="What it is worth">
          {PAD.map((n) => (
            <button key={n} type="button" disabled={!moves!.some((move) => move.say === n)} data-can={moves!.some((move) => move.say === n) || undefined} aria-pressed={said === n} onClick={() => setSaid(n)}>{n}</button>
          ))}
        </div>
      )}
      <footer>
        {saying ? <h2>{title(next, crib)}: how many?</h2> : (
          <div class="sums">
            {order.map((seat, n) => (
              <button key={n} type="button" disabled={!counted[n]} aria-pressed={!saying && shown === n && !!counted[n]} onClick={() => setBack({ n: table.n, of: n })}>
                <span>{n === seats ? 'Crib' : nameOf(props, seat)}</span>
                <b>{!counted[n] || (n === shown && at < many) ? '–' : counted[n]!.points}</b>
              </button>
            ))}
          </div>
        )}
        {over ? null
          : saying ? <Button kind="main" data-can={said !== null || undefined} disabled={said === null} onClick={() => said !== null && void play({ say: said })}>{said === null ? 'Choose a number' : `Say ${said}`}</Button>
          : asked ? <Button kind="main" data-can onClick={() => setReady(table.n)}>Count {lower(title(next, crib))}</Button>
          : <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play(moves![0]!)}>{next < 0 ? 'Next deal' : `Count ${lower(title(next, crib))}`}</Button>}
      </footer>
    </div>
  );
}

// ---------- all of it ----------

function View(props: Props) {
  const { game, moves, play, hint, table } = props;
  const [chosen, setChosen] = useState<{ no: number; cards: CardId[] }>({ no: -1, cards: [] });
  const [order, setOrder] = useState<CardId[]>([]);
  useEffect(() => {
    if (hint?.lay) setChosen({ no: game.no, cards: hint.lay });
  }, [hint]);
  const laying = game.phase === 'lay';
  const picked = laying && chosen.no === game.no && moves ? chosen.cards.filter((card) => game.left.includes(card)) : [];
  const lay = laying && picked.length === game.lays ? (moves?.find((move) => move.lay!.every((card) => picked.includes(card))) ?? null) : null;
  const playable = (card: CardId) => !!moves?.some((move) => move.card === card);
  const pick = (card: CardId) => setChosen({ no: game.no, cards: picked.includes(card) ? picked.filter((one) => one !== card) : [...picked, card].slice(-game.lays) });
  const hand = [...order.filter((card) => game.left.includes(card)), ...game.left.filter((card) => !order.includes(card))];
  const told = news(props);
  const showing = game.phase === 'show';
  const waits = laying && !moves && game.left.length > 0;
  return (
    <div class="cribbage" data-phase={game.phase}>
      <Pegboard {...props} />
      {showing ? <Show key={game.no} {...props} /> : (
        <>
          <div class="cloth">
            <p class="news" key={told}>{told}</p>
            <div class="spread-out">
              <Deck {...props} />
              {laying ? (
                <div class="choice-of">
                  <p>{waits ? `Waiting for ${game.seats === 2 ? nameOf(props, 1 - props.side) : 'the others'}` : <>{game.lays === 1 ? 'One card' : 'Two cards'} for<b>{lower(`${whose(props, game.dealer)} crib`)}</b></>}</p>
                  {moves && <Button kind="main" data-can={lay ? true : undefined} disabled={!lay} onClick={() => lay && void play(lay)}>Lay away</Button>}
                </div>
              ) : <Table {...props} />}
              <div class="right">
                {!laying && <p class="sum" aria-label={`The count is ${game.count}`}><b key={game.count}>{game.count}</b><span>of 31</span></p>}
                <Crib {...props} lay={lay} />
              </div>
            </div>
          </div>
          {hand.length > 0 ? (
            <Rack
              key={game.no} groups={[hand]} picked={hint?.card !== undefined ? [hint.card] : picked} live={!!moves} rows={1}
              face={(card) => ({ class: moves && !laying && !playable(card) ? 'dim' : '' })}
              onTap={(card) => (laying ? pick(card) : void play({ card }))}
              onOrder={setOrder}
              onDrop={(card, over) => {
                const to = over.getAttribute('data-spot');
                if (laying && to === 'crib') pick(card);
                else if (to === 'table' && playable(card)) void play({ card });
                else return false;
                return true;
              }}
            />
          ) : <div class="rack" />}
        </>
      )}
    </div>
  );
}

/** Its peg, its points, what it just scored, whose crib it is, and a go. */
function Extra({ game, of, last }: Props & { of: number }) {
  const won = (last?.notes ?? []).reduce((sum, { data }) => sum + (((data as { seat?: number })?.seat === of && (data as { points?: number }).points) || 0), 0);
  const score = scoreOf(game, of);
  return (
    <>
      <span class="score" aria-label={`${score} points`}><Part name={`peg-${of}`} />{score}</span>
      {won > 0 && <span class="won" key={last!.n}>+{won}</span>}
      {game.dealer === of && <span class="deals">crib</span>}
      {game.gone[of] && <span class="go">Go</span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn, over } = props;
  if (over) return null;
  if (game.phase === 'show') {
    const next = counts(game);
    if (next < 0) return 'All counted';
    return yourTurn && moves?.[0]?.say !== undefined ? 'Say what yours is worth' : 'The hands are counted';
  }
  if (!yourTurn) return null;
  if (game.phase === 'lay') return game.lays === 1 ? 'Choose a card for the crib' : 'Choose two cards for the crib';
  return game.count ? `Play a card: ${31 - game.count} to 31` : 'Lead a card';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
