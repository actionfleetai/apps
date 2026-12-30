import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, defineView, Part, useKit, useTicker, type PlayProps } from '../../kit/web/index.ts';
import { awayFrom, BASE } from './hands.ts';
import { aimOf, outlook, spare, waitsOf, windOf, worth, type Chance, type Meld, type Move, type View as Seen } from './table.ts';
import { countsOf, isFlower, kindOf, nameOf, partOf, WIND_NAMES, wordsOf, type Kind, type Tile } from './tiles.ts';

type Props = PlayProps<Seen, Move>;

const ACTS: Record<string, string> = { pung: 'Pung', chow: 'Chow', kong: 'Kong', flower: 'Flower', win: 'Mahjong' };
const isYou = ({ seats }: Props, seat: number) => !!seats[seat]!.you && seats.filter((one) => one.you).length === 1;
const nameAt = (props: Props, seat: number) => (isYou(props, seat) ? 'You' : props.seats[seat]!.name);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const signed = (n: number, plus = '') => (n < 0 ? `−${-n}` : `${n ? plus : ''}${n}`);
/** Some tile of a kind, to show the kind. */
const sample = (kind: Kind): Tile => kind * 4;

interface TileProps {
  tile: Tile;
  /** It is drawn face down, though everyone knows it: the outer ones of four from the hand. */
  down?: boolean;
  /** One that lies on the table and flies from place to place, not a picture of its kind. */
  from?: string | undefined;
  class?: string;
}
function TileFace({ tile, down, from, class: extra }: TileProps) {
  const name = wordsOf(tile);
  return (
    <span class={`mj-tile ${extra ?? ''}`} role="img" aria-label={name} title={name} data-name={name} {...(from !== undefined && { 'data-fly': `tile-${tile}`, 'data-from': from })}>
      <Part name={down ? 'back' : 'tile'} class="blank" />
      {!down && <Part name={partOf(tile)} class="face-of" />}
    </span>
  );
}

function MeldOf({ meld, from }: { meld: Meld; from?: string | undefined }) {
  const act = meld.chow ? 'chow' : meld.tiles.length > 3 ? 'kong' : 'pung';
  return (
    <span class={`mj-meld ${act}`} role="group" aria-label={ACTS[act]}>
      {meld.tiles.map((tile, n) => <TileFace key={tile} tile={tile} from={from} down={meld.from < 0 && (n === 0 || n === 2)} class={n === 3 ? 'fourth' : ''} />)}
    </span>
  );
}
function Open({ game, seat, still, class: extra }: { game: Seen; seat: number; /** A second picture of them: they do not fly. */ still?: boolean; class?: string }) {
  const from = still ? undefined : `place-${seat}`;
  if (!game.melds[seat]!.length && !game.flowers[seat]!.length) return null;
  return (
    <div class={`mj-open ${extra ?? ''}`}>
      {game.melds[seat]!.map((meld) => <MeldOf key={meld.tiles[0]} meld={meld} from={from} />)}
      {game.flowers[seat]!.length > 0 && <span class="mj-meld flowers" role="group" aria-label="Flowers">{game.flowers[seat]!.map((tile) => <TileFace key={tile} tile={tile} from={still ? undefined : 'wall'} />)}</span>}
    </div>
  );
}

/** What a player threw away, the last of all with a ring; and, beside it, what they just called. */
function River(props: Props & { of: number; place: string; named?: boolean }) {
  const { game, of, place, last, named = place !== 'near' } = props;
  const { offer, thrown } = game;
  const tiles = [...game.rivers[of]!, ...(offer && !offer.kong && offer.from === of ? [offer.tile] : [])];
  const newest = thrown.at(-1)?.tile;
  const call = last?.notes.map((note) => note.data as { seat?: number; act?: string } | undefined).filter((data) => data?.seat === of && data.act).at(-1)?.act;
  return (
    <section class={`mj-seat ${place}`} aria-label={`${nameAt(props, of)}, ${WIND_NAMES[windOf(game, of)]}`}>
      <i class="mj-spot" data-spot={`place-${of}`} />
      {named && (
        <header>
          <b>{nameAt(props, of)}</b>
          <span class="mj-held" role="img" aria-label={plural(game.counts[of]!, 'tile')}>{Array.from({ length: game.counts[of]! }, (_, n) => <Part key={n} name="back" />)}</span>
        </header>
      )}
      {named && <Open game={game} seat={of} />}
      <div class="mj-river" role="group" aria-label="Thrown away">
        {tiles.map((tile) => <TileFace key={tile} tile={tile} from={`place-${of}`} class={tile === newest ? 'newest' : ''} />)}
      </div>
      {call && <p class="mj-call" key={last!.n}>{ACTS[call]}</p>}
    </section>
  );
}

/** What is left to draw, two high: as much of it as the tiles thrown away leave room for. New tiles come from its end. */
function Wall({ left }: { left: number }) {
  const stacks = Math.max(1, Math.ceil(left / 2));
  return (
    <div class="mj-wall" aria-hidden="true">
      <div>
        {Array.from({ length: stacks }, (_, n) => (
          <span key={n} class="mj-stack" {...(n === stacks - 1 && { 'data-spot': 'wall' })}>
            {left > n * 2 && <Part name="back" />}
            {left > n * 2 + 1 && <Part name="back" />}
          </span>
        ))}
      </div>
    </div>
  );
}
function Middle({ game }: Props) {
  const { round, stayed, wall, o, dealer } = game;
  return (
    <p class="mj-middle">
      {o.length !== 'hand' && <span>{WIND_NAMES[round]} round, hand {dealer + 1}{stayed > 0 && ' again'}</span>}
      <span><b class="num">{wall}</b> {wall === 1 ? 'tile' : 'tiles'} left to draw</span>
    </p>
  );
}

/** The time left to claim a tile. */
function TimeLeft({ table, game, now }: Props) {
  useTicker(100, table.wakes > 0 && !table.paused);
  if (!table.wakes) return null;
  const left = Math.max(0, table.wakes - (table.paused || now()));
  return <i class="mj-time" style={{ width: `${Math.min(100, left / (game.o.claim * 10))}%` }} data-low={left < 4000 || undefined} />;
}

const same = (a: Move | null, b: Move) => !!a && JSON.stringify(a) === JSON.stringify(b);

/** What can be claimed, and how. */
function Claims(props: Props) {
  const { game, moves, play, hint } = props;
  const { tile } = game.offer!;
  const kind = kindOf(tile);
  return (
    <div class="mj-claims" role="group" aria-label={`Claim the ${nameOf(kind)}?`}>
      <TimeLeft {...props} />
      {moves!.map((move) => {
        const [name, kinds] = move.win ? ['Mahjong', [kind]] : move.chow !== undefined ? ['Chow', [0, 1, 2].map((n) => move.chow! + n)] : move.pung ? ['Pung', [kind]] : move.kong !== undefined ? ['Kong', [kind]] : ['Pass', []];
        return (
          <button key={JSON.stringify(move)} type="button" class={`mj-do${move.win ? ' main' : move.pass ? ' quiet' : ''}${same(hint, move) ? ' hinted' : ''}`} data-can onClick={() => void play(move)}
            aria-label={move.chow !== undefined ? `Chow, ${kinds.map((one) => (one % 9) + 1).join(' ')}` : name}>
            <span>{name}</span>
            {kinds.map((one) => <TileFace key={one} tile={sample(one)} class={move.chow !== undefined && one === kind ? 'taken' : ''} />)}
          </button>
        );
      })}
    </div>
  );
}

/** What a hand waits for, as far as it can be seen. */
function Waits({ game, seat, tiles }: { game: Seen; seat: number; tiles: Tile[] }) {
  const waits = waitsOf(game, seat, tiles);
  const left = waits.reduce((all, one) => all + one.left, 0);
  const { least } = game.o;
  const claimed = waits.some((one) => one.fan >= least), drawn = waits.some((one) => one.drawn >= least);
  return (
    <span class="mj-waits">
      <span>Waits for</span>
      <span class="kinds">{waits.map((one) => <TileFace key={one.kind} tile={sample(one.kind)} class={!one.left || one.drawn < least ? 'poor' : ''} />)}</span>
      <span>{!left ? 'none left' : claimed ? `${left} left` : drawn ? 'if you draw it' : `under ${least} fan`}</span>
    </span>
  );
}

/** One line over your hand: how it stands, or what the tile you lifted would leave. */
function Advice({ props, tiles, picked, chances }: { props: Props; tiles: Tile[]; picked: Tile | null; chances: Chance[] }) {
  const { game, seat, yourTurn } = props;
  const { o } = game;
  if (picked !== null) {
    const rest = tiles.filter((tile) => tile !== picked);
    const then = chances.find((one) => one.kind === kindOf(picked));
    return (
      <p class="mj-advice">
        <b>{nameOf(kindOf(picked))}</b>
        {o.help && then && (then.away === 1 ? <Waits game={game} seat={seat!} tiles={rest} /> : <span>then {then.away} to go, {plural(then.help, 'tile')} would help</span>)}
      </p>
    );
  }
  // On one device the hand is that of whoever looks: the page has the first player's name below it.
  const whose = props.seats.filter((one) => one.you).length > 1 && <b>{props.seats[seat!]!.name}</b>;
  if (!o.help) return <p class="mj-advice">{whose}</p>;
  if (yourTurn) return <p class="mj-advice">{whose}<span>A dot marks what you need least</span></p>;
  const away = awayFrom(countsOf(tiles), aimOf(o, game.melds[seat!]!));
  return <p class="mj-advice">{whose}{away === 1 ? <Waits game={game} seat={seat!} tiles={tiles} /> : <span>{away} tiles to go for a whole hand</span>}</p>;
}

/** The end of a hand: what won and what it was worth, and what each paid. */
function Count(props: Props) {
  const { game, moves, play, over } = props;
  const { end, hands, melds, scores, seats } = game;
  const { seat, from, tile, fan, fans, won } = end!;
  const order = Array.from({ length: seats }, (_, n) => n).sort((a, b) => won[b]! - won[a]! || scores[b]! - scores[a]!);
  const base = BASE[fan]!;
  const price = from >= 0 && game.o.pays === 'one' ? `${plural(base * seats, 'point')}, all from ${nameAt(props, from).replace('You', 'you')}` : `${plural(base, 'point')}, double from ${from < 0 ? 'everyone' : nameAt(props, from).replace('You', 'you')}`;
  const laid = (of: number) => (
    <>
      {melds[of]!.map((meld) => <MeldOf key={meld.tiles[0]} meld={meld} from="" />)}
      <span class="mj-meld">{hands![of]!.filter((one) => of !== seat || one !== tile).map((one) => <TileFace key={one} tile={one} from="" />)}</span>
      {of === seat && <span class="mj-meld last"><TileFace tile={tile} from="" class="newest" /></span>}
    </>
  );
  return (
    <div class="mj-count">
      {seat < 0 ? (
        <p class="mj-title">The wall is empty, and nobody won</p>
      ) : (
        <>
          <p class="mj-title">{nameAt(props, seat)} won {from < 0 ? 'with a tile from the wall' : `with ${isYou(props, from) ? 'your' : `${nameAt(props, from)}’s`} tile`}</p>
          <div class="mj-won">{laid(seat)}</div>
          <ul class="mj-fans">
            {fans.map((one) => <li key={one.name}><span>{one.name}</span><b class="num">{one.fan}</b></li>)}
            <li class="all"><span>{fan} fan</span><b>{price}</b></li>
          </ul>
        </>
      )}
      <table>
        <tbody>
          {order.map((of) => (
            <tr key={of} data-won={of === seat || undefined}>
              <th scope="row"><i class="mj-wind">{WIND_NAMES[windOf(game, of)]![0]}</i>{nameAt(props, of)}</th>
              <td class="mj-rest">{of !== seat && <div>{laid(of)}</div>}</td>
              <td class="num">{won[of] ? signed(won[of]!, '+') : '·'}</td>
              <td class="num"><b>{signed(scores[of]!)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!over && <Button kind="main" data-can={!!moves || undefined} disabled={!moves} onClick={() => void play({ next: true })}>Deal the next hand</Button>}
    </div>
  );
}

const HOLD_MS = 380;

function View(props: Props) {
  const { game, moves, play, hint, side, seat, table, yourTurn } = props;
  const kit = useKit();
  const { offer, end, o, seats } = game;
  const [lifted, setLifted] = useState<{ n: number; tile: Tile } | null>(null);
  const [skip, setSkip] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const holding = useRef<{ timer: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const picked = lifted && lifted.n === table.n && yourTurn && !offer ? lifted.tile : null;
  const tiles = game.drawn < 0 ? game.hand : [...game.hand, game.drawn];
  const throws = !!moves && !offer && !end;

  const chances = useMemo(() => (throws && o.help && seat !== null ? outlook(game, seat, tiles) : []), [table.n, throws, seat]);
  const best = spare(chances, tiles);

  // Asked not to be asked: only a win is worth a question.
  const passes = skip && !!offer && !!moves && !moves.some((move) => move.win);
  useEffect(() => {
    if (passes) void play({ pass: true });
  }, [passes, table.n]);
  useEffect(() => setSkip(false), [game.no]);

  // By keyboard: a tile thrown away or a button that goes takes the focus with it, so it returns to the hand.
  const held = useRef(-1);
  useEffect(() => {
    if (held.current < 0 || (document.activeElement && document.activeElement !== document.body)) return;
    const all = root.current!.querySelectorAll<HTMLElement>('.mj-hand button');
    all[Math.min(held.current, all.length - 1)]?.focus({ preventScroll: true });
  }, [table.n]);
  const focused = (event: FocusEvent) => {
    const on = event.target as HTMLElement;
    const at = [...root.current!.querySelectorAll('.mj-hand button')].indexOf(on);
    if (!on.matches(':focus-visible')) held.current = -1;
    else if (at >= 0 || held.current < 0) held.current = Math.max(0, at);
  };

  const tap = (tile: Tile) => {
    if (!throws) return;
    if (picked === tile) return void play({ discard: tile });
    kit.sound('tap');
    setLifted({ n: table.n, tile });
  };
  const letGo = () => {
    if (holding.current) clearTimeout(holding.current.timer);
    setTip(null);
  };
  const hold = (event: PointerEvent) => {
    letGo();
    holding.current = null;
    const on = (event.target as HTMLElement).closest<HTMLElement>('[data-name]');
    if (!on) return;
    const mine = {
      done: false,
      timer: setTimeout(() => {
        mine.done = true;
        const [tile, all] = [on.getBoundingClientRect(), root.current!.getBoundingClientRect()];
        setTip({ x: Math.max(70, Math.min(all.width - 70, tile.left + tile.width / 2 - all.left)), y: tile.top - all.top, text: on.dataset.name! });
      }, HOLD_MS),
    };
    holding.current = mine;
  };
  const arrow = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const all = step ? [...root.current!.querySelectorAll<HTMLElement>('.mj-hand button')] : [];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    all[(at + step! + all.length) % all.length]!.focus();
    event.preventDefault();
  };

  const wins = moves?.find((move) => move.win);
  const kongs = moves?.filter((move) => move.kong !== undefined) ?? [];
  // On the page they sit as at a table: the next player at the right, the one before at the left.
  const places = seats === 4 ? ['right', 'far', 'left'] : ['right', 'left'];
  const others = places.map((place, n) => ({ place, of: (side + 1 + n) % seats }));
  // How much there is to show decides how large the small tiles can be: rows for the others, rows of yours.
  const rowsOf = (wide: number) => Math.max(...others.map(({ of }) => Math.ceil(game.melds[of]!.length / Math.floor(wide / 3)) + Math.ceil(game.flowers[of]!.length / wide) + Math.ceil((game.rivers[of]!.length + 1) / wide)));
  const holder = seat ?? side;
  const lies = (of: number) => (game.melds[of]!.length || game.flowers[of]!.length ? 1 : 0);
  // On one device the hand below may be another's than that of the nearest place, which then needs its name.
  const named = holder !== side;
  const near = Math.ceil((game.rivers[side]!.length + 1) / (seats === 4 ? 15 : 13)) + (named ? 1 + lies(side) : 0);

  return (
    <div
      class="mj" ref={root} data-ends={!!end || undefined} data-offer={!!offer || undefined} data-many={(!!offer && !!moves && moves.length > 3) || undefined} data-seats={seats} style={{ '--four': Math.max(6, rowsOf(4)), '--five': Math.max(5, rowsOf(5)), '--six': Math.max(4, rowsOf(6)), '--ten': rowsOf(10), '--near': near, '--open': lies(holder), '--lines': Math.ceil(tiles.length / 7) }}
      onPointerDown={hold} onPointerUp={letGo} onPointerCancel={letGo} onPointerLeave={letGo} onContextMenu={(event) => holding.current && event.preventDefault()} onKeyDown={arrow} onFocusIn={focused}
      onClickCapture={(event) => {
        // A long look at a tile is not a tap on it.
        if (!holding.current?.done) return;
        holding.current = null;
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      {end ? (
        <Count {...props} />
      ) : (
        <>
          <div class="mj-table">
            {others.map(({ place, of }) => <River key={of} {...props} of={of} place={place} />)}
            <Wall left={game.wall} />
            <Middle {...props} />
            <River {...props} of={side} place="near" named={named} />
          </div>
          <Open game={game} seat={holder} still={named} class="mine-open" />
          {seat !== null && (
            <>
              <div class="mj-tools">
                {offer && moves && !passes ? (
                  <Claims {...props} />
                ) : (
                  <>
                    <Advice props={props} tiles={tiles} picked={picked} chances={chances} />
                    {kongs.map((move) => (
                      <button key={move.kong} type="button" class={`mj-do${same(hint, move) ? ' hinted' : ''}`} data-can aria-label={`Kong of ${nameOf(move.kong!)}`} onClick={() => void play(move)}>
                        <span>Kong</span><TileFace tile={sample(move.kong!)} />
                      </button>
                    ))}
                    {wins && <button type="button" class={`mj-do main${hint?.win ? ' hinted' : ''}`} data-can onClick={() => void play({ win: true })}>Mahjong</button>}
                    {picked !== null && <button type="button" class="mj-do main" data-can onClick={() => void play({ discard: picked })}>Throw away</button>}
                    {!throws && <button type="button" class="mj-do quiet" aria-pressed={skip} data-can onClick={() => setSkip(!skip)}>{skip ? 'Ask me again' : 'Only ask to win'}</button>}
                  </>
                )}
              </div>
              <div class="mj-hand" role="group" aria-label="Your tiles">
                {tiles.map((tile) => (
                  <button
                    key={tile} type="button" data-fly={`tile-${tile}`} data-from="wall" data-can={throws || undefined} aria-disabled={!throws} aria-pressed={picked === tile} title={nameOf(kindOf(tile))} data-name={nameOf(kindOf(tile))}
                    class={`mj-tile${picked === tile ? ' lifted' : ''}${tile === game.drawn ? ' drawn' : ''}${hint?.discard === tile ? ' hinted' : ''}`}
                    aria-label={[nameOf(kindOf(tile)), tile === game.drawn && 'just drawn', best.includes(kindOf(tile)) && 'what you need least'].filter(Boolean).join(', ')} onClick={() => tap(tile)}
                  >
                    <Part name="tile" class="blank" />
                    <Part name={partOf(tile)} class="face-of" />
                    {best.includes(kindOf(tile)) && <i class="mj-best" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {tip && <p class="mj-tip" style={{ left: `${tip.x}px`, top: `${tip.y}px` }}>{tip.text}</p>}
    </div>
  );
}

/** Their wind and their points. */
function Extra({ game, of }: Props & { of: number }) {
  const wind = windOf(game, of);
  return (
    <>
      <span class={`mj-wind${wind ? '' : ' east'}`} role="img" aria-label={WIND_NAMES[wind]}>{WIND_NAMES[wind]![0]}</span>
      {game.o.length !== 'hand' && <span aria-label={plural(game.scores[of]!, 'point')}>{signed(game.scores[of]!)}</span>}
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves } = props;
  const { offer, end } = game;
  if (end) return end.seat < 0 ? 'Nobody won this hand' : `${nameAt(props, end.seat)} won this hand`;
  if (offer) {
    const tile = nameOf(kindOf(offer.tile));
    if (moves) return moves.length === 2 && moves[0]!.win ? `Win with the ${tile}?` : `Claim the ${tile}?`;
    return isYou(props, offer.from) ? 'Will anyone claim your tile?' : `${nameAt(props, offer.from)} ${offer.kong ? 'adds' : 'threw away'} the ${tile}`;
  }
  if (!moves) return null;
  if (moves.some((move) => move.win)) return 'Your hand is complete';
  if (game.after !== 'claim' && props.seat !== null) {
    // Nobody should wonder where the button is.
    const won = worth(game, props.seat, game.drawn < 0 ? game.hand : [...game.hand, game.drawn], { self: true, left: game.wall });
    if (won) return `Your hand is complete, but has ${won.fan} fan and needs ${game.o.least}`;
  }
  const drawn = props.last?.notes.some((note) => note.kind === 'chime' && isFlower((note.data as { tile: Tile }).tile) && (note.data as { seat: number }).seat === props.seat);
  return drawn ? 'You drew a flower, and another tile for it' : 'Your turn: throw a tile away';
}

export default defineView<Seen, Move>({ View, Extra, status, hint: true, ends: 3200 });
