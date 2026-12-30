import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Board, Button, defineView, Part, useKit, usePick, type Mark, type Pick, type Piece, type PlayProps } from '../../kit/web/index.ts';
import type { FireMove, Move, SeaView, View as Seen } from './rules.ts';
import { arrange, cellsOf, fits, FLEETS, nameOf, sureWater, type Ship } from './sea.ts';

type Props = PlayProps<Seen, Move>;

const NAMES = ['', 'launch', 'cutter', 'frigate', 'cruiser', 'flagship'];
const partOf = (ship: Ship) => `ship-${ship.size}${ship.down ? '-down' : ''}`;
const pieceOf = (ship: Ship, id: string, extra = ''): Piece => ({ at: ship.at, id, part: partOf(ship), size: ship.down ? [1, ship.size] : [ship.size, 1], class: `ship ${extra}` });

/** The lines of the grid and, on the large sea, the names of its columns and rows. */
function Lines({ size, names }: { size: number; names: boolean }) {
  return (
    // The more squares, the smaller they are, and the larger their names must be.
    <g class="grid" style={{ '--name': `${0.26 + size * 0.015}px` }}>
      {Array.from({ length: size + 1 }, (_, n) => (
        <path key={n} d={`M${n} 0V${size}M0 ${n}H${size}`} />
      ))}
      {names &&
        Array.from({ length: size }, (_, n) => (
          <g key={n}>
            <text x={n + 0.5} y={-0.12}>{nameOf(n, size)[0]}</text>
            <text x={-0.3} y={n + 0.64}>{n + 1}</text>
          </g>
        ))}
    </g>
  );
}
/** Water round the grid of the large sea, for the names, in squares. */
const EDGE = [0.52, 0.1, 0.1, 0.6] as const;

// ---------- laying out the fleet ----------

function Placing({ game, seat, play, hint }: Props) {
  const { o } = game;
  const { size } = o;
  const kit = useKit();
  const [ships, setShips] = useState<Ship[]>(() => game.seas[seat!]!.ships);
  const [chosen, setChosen] = useState<number | null>(null);
  /** The square a finger is on, and so the part of the ship it holds. */
  const [held, setHeld] = useState<number | null>(null);
  const [sent, setSent] = useState(false);

  const shipAt = (cell: number) => ships.findIndex((ship) => cellsOf(ship, size).includes(cell));
  const others = (n: number) => ships.filter((_, k) => k !== n);
  const lay = (n: number, ship: Ship) => {
    setShips(ships.map((one, k) => (k === n ? ship : one)));
    setHeld(null);
    kit.sound('place');
  };
  const shuffle = (next: Ship[]) => {
    setShips(next);
    setChosen(null);
    setHeld(null);
    kit.sound('slide');
  };
  useEffect(() => {
    if (hint && 'ships' in hint) shuffle(hint.ships);
  }, [hint]);

  /** The ship with one of its squares on `cell`: the one named, or else the nearest to its middle that fits. */
  const over = (n: number, cell: number, down: boolean, part?: number): Ship | null => {
    const length = ships[n]!.size;
    const parts = Array.from({ length }, (_, k) => k).sort((a, b) => Math.abs(a - (length - 1) / 2) - Math.abs(b - (length - 1) / 2));
    for (const k of part === undefined ? parts : [part, ...parts]) {
      const ship = { at: cell - k * (down ? size : 1), size: length, down };
      if (fits(ship, others(n), o) && cellsOf(ship, size).includes(cell)) return ship;
    }
    return null;
  };
  const turn = (n: number, cell = ships[n]!.at) => {
    const ship = ships[n]!;
    if (ship.size === 1) return;
    const cells = cellsOf(ship, size);
    const tapped = cells.indexOf(cell);
    // About the square that was tapped. Where there is no room for that, about the nearest other one that has it.
    for (const k of cells.map((_, k) => k).sort((a, b) => Math.abs(a - tapped) - Math.abs(b - tapped))) {
      const turned = over(n, cells[k]!, !ship.down, k);
      if (turned) return lay(n, turned);
    }
    kit.sound('refuse');
    kit.say('No room to turn it there');
  };

  const inHand = held === null ? -1 : shipAt(held);
  /** Where the held ship may go, keeping the finger on the same part of it. */
  const targets = useMemo(() => {
    const out = new Map<number, Ship>();
    if (inHand < 0) return out;
    const ship = ships[inHand]!;
    for (let at = 0; at < size * size; at++) {
      const moved = { ...ship, at };
      if (at !== ship.at && fits(moved, others(inHand), o)) out.set(at + held! - ship.at, moved);
    }
    return out;
  }, [ships, held]);
  // The board's own dragging, for things longer than a square. Taps are `tap` below.
  const drag: Pick = {
    picked: held, targets: new Set(targets.keys()), sources: new Set(ships.flatMap((ship) => cellsOf(ship, size))),
    can: (at) => shipAt(at as number) >= 0, hint: null, hinted: new Set(), asking: null, answer: () => {}, clear: () => setChosen(null), face: () => ({ label: '' }),
    tap(at) {
      setHeld(at as number);
      return false;
    },
    drop(_, to) {
      const ship = targets.get(to as number);
      if (!ship) return false;
      setChosen(inHand);
      lay(inHand, ship);
      return true;
    },
  };
  const tap = (cell: number) => {
    const n = shipAt(cell);
    if (n >= 0 && n === chosen) return turn(n, cell);
    if (n >= 0) {
      setChosen(n);
      return kit.sound('tap');
    }
    if (chosen === null) return;
    const ship = over(chosen, cell, ships[chosen]!.down);
    if (ship) return lay(chosen, ship);
    kit.sound('refuse');
    kit.say(`The ${NAMES[ships[chosen]!.size]} does not fit there`);
  };
  const free = chosen === null ? null : new Set(Array.from({ length: size * size }, (_, cell) => cell).filter((cell) => shipAt(cell) < 0 && over(chosen, cell, ships[chosen]!.down)));
  const mark = chosen === null ? null : ships[chosen]!;

  return (
    <div class="placing">
      <div class="large">
        <Board
          label="Your sea" cols={size} rows={size} frame={EDGE} art="sea" class="sea" pick={drag} onTap={(at) => tap(at as number)} can={(at) => free?.has(at as number) ?? false}
          pieces={ships.map((ship, n) => pieceOf(ship, `ship-${n}`))} carry={(at) => [`ship-${shipAt(at as number)}`]}
          under={<Lines size={size} names />}
          over={mark && <rect class="chosen" x={(mark.at % size) + 0.06} y={Math.floor(mark.at / size) + 0.06} width={(mark.down ? 1 : mark.size) - 0.12} height={(mark.down ? mark.size : 1) - 0.12} rx="0.3" />}
          spot={(at) => {
            const n = shipAt(at as number);
            return { label: `${nameOf(at as number, size)}${n >= 0 ? `, your ${NAMES[ships[n]!.size]}${n === chosen ? ', chosen' : ''}` : ''}` };
          }}
        />
      </div>
      <div class="berth">
        <p>{chosen === null ? 'Drag a ship, or tap one to choose it.' : ships[chosen]!.size > 1 ? 'Tap a square to move it there. Tap the ship to turn it.' : 'Tap a square to move it there.'}{!o.touch && ' Ships may not touch.'}</p>
        <div class="berth-do">
          <Button data-can icon="again" onClick={() => shuffle(arrange(FLEETS[o.fleet], o, (n) => Math.floor(Math.random() * n)))}>Shuffle</Button>
          <Button data-can={(mark !== null && mark.size > 1) || undefined} disabled={!mark || mark.size === 1} onClick={() => turn(chosen!)}>Turn</Button>
          <Button kind="main" data-can icon="check" disabled={sent} onClick={() => { setSent(true); void play({ ships }).then((taken) => setSent(taken)); }}>Ready</Button>
        </div>
      </div>
    </div>
  );
}

// ---------- the battle ----------

/** Ships and shots of one sea, as pieces: ships below, and what fell on them above. */
function floating(sea: SeaView): Piece[] {
  return [
    ...sea.ships.map((ship) => pieceOf(ship, `ship-${ship.at}-${ship.size}`, ship.sunk ? 'sunk' : '')),
    ...sea.known.flatMap((known, at): Piece[] => {
      if (!known) return [];
      const turn = sea.last.indexOf(at);
      return [{ at, id: `shot-${at}`, part: known === 1 ? 'miss' : 'hit', class: `${['', 'miss', 'hit', 'hit spent'][known]}${turn >= 0 ? ` fresh wait-${turn}` : ''}`, delay: Math.max(0, turn) * 110 }];
    }),
  ];
}
const lastShots = (sea: SeaView, on: boolean): Mark[] => (on ? sea.last.map((at) => ({ at, kind: 'shot' })) : []);
const WORDS = ['', 'a miss', 'a hit', 'sunk'];

/** How many lines these ships take when a line is `width` squares long, with a third of a square between two. */
function linesOf(lengths: readonly number[], width: number): number {
  let lines = 1;
  let used = 0;
  for (const length of lengths) {
    if (used && used + 0.3 + length > width) [lines, used] = [lines + 1, 0];
    used += length + (used ? 0.3 : 0);
  }
  return lines;
}

/** A fleet's ships by length, those that sank struck out. Where that is not told, all of them. */
function Fleet({ lengths, afloat }: { lengths: readonly number[]; afloat: number[] | null }) {
  const left = [...(afloat ?? lengths)];
  return (
    <div class="roll" style={{ '--tall': linesOf(lengths, 7.7), '--flat': linesOf(lengths, 10.7) }}>
      <ul>
        {lengths.map((length, n) => {
          const at = left.indexOf(length);
          if (at >= 0) left.splice(at, 1);
          return (
            <li key={n} class={at < 0 ? 'gone' : ''} style={{ '--n': length }}>
              <Part name={`ship-${length}`} />
              <span class="heard">{NAMES[length]}, {length} long{at < 0 ? ', sunk' : ''}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Battle({ game, side, seat, moves, yourTurn, play, hint, over, table }: Props) {
  const { o, shots } = game;
  // On one device `side` stays the first player's: the small sea is that of whoever is looking.
  const near = seat ?? side;
  const { size } = o;
  const kit = useKit();
  const [aims, setAims] = useState<number[]>([]);
  useEffect(() => setAims([]), [table.n]);
  const theirs = game.seas[1 - near]!;
  const mine = game.seas[near]!;
  const salvo = yourTurn && shots > 1;
  useEffect(() => {
    if (salvo && hint && 'fire' in hint) setAims(hint.fire);
  }, [hint]);
  const one = usePick<Move>({ moves, play, to: (move) => (move as FireMove).fire[0]!, hint: salvo ? null : hint });
  const large = useRef<HTMLDivElement>(null);
  const pick: Pick = {
    ...one,
    tap(at) {
      // Squares too small for a finger: the first tap aims, the second fires.
      const tiny = matchMedia('(pointer: coarse)').matches && large.current!.clientWidth / (size + EDGE[1] + EDGE[3]) < 30;
      if (!tiny || !one.targets.has(at) || aims[0] === at) return one.tap(at);
      setAims([at as number]);
      kit.sound('tap');
      return true;
    },
  };
  const aim = (cell: number) => {
    if (aims.includes(cell)) setAims(aims.filter((one) => one !== cell));
    // One too many: the first gives way.
    else setAims([...aims, cell].slice(-shots));
    kit.sound('tap');
  };
  const fire = (at: number) => {
    if (theirs.known[at] !== 0) {
      if (yourTurn) kit.say('You have fired there already');
    } else if (salvo) aim(at);
  };
  const water = sureWater(theirs.known, o);
  const names = (sea: SeaView) => (at: number) => `${nameOf(at, size)}${sea.known[at] ? `, ${WORDS[sea.known[at]!]}` : ''}`;
  const caption = (n: number) => (n === seat && !(over && table.seats.every((one) => one.you)) ? 'Your sea' : `${table.seats[n]!.name}’s sea`);
  return (
    <div class="battle">
      <div class="large" ref={large}>
        <Board
          label={caption(1 - near)} cols={size} rows={size} frame={EDGE} art="sea" class="sea" sure={false} onTap={(at) => fire(at as number)} {...(salvo ? { can: (at) => theirs.known[at as number] === 0 } : { pick })}
          pieces={floating(theirs)} marks={lastShots(theirs, o.last && !over)}
          under={
            <>
              <Lines size={size} names />
              {!over && water.map((cell) => <circle key={cell} class="calm" cx={(cell % size) + 0.5} cy={Math.floor(cell / size) + 0.5} r="0.1" />)}
            </>
          }
          over={aims.map((cell) => (
            <g key={cell} class="aim" transform={`translate(${(cell % size) + 0.5} ${Math.floor(cell / size) + 0.5})`}>
              <circle r="0.29" />
              <path d="M0 -.42V-.14M0 .42V.14M-.42 0H-.14M.42 0H.14" />
            </g>
          ))}
          spot={(at) => ({ label: `${names(theirs)(at as number)}${aims.includes(at as number) ? ', aimed at' : ''}` })}
        />
      </div>
      <div class="near">
        <div class="yours">
          <h3>{caption(near)}</h3>
          <Board
            label={caption(near)} cols={size} rows={size} art="sea" class="sea" pieces={floating(mine)} marks={lastShots(mine, o.last && !over)} under={<Lines size={size} names={false} />}
            spot={(at) => {
              const ship = mine.ships.find((one) => cellsOf(one, size).includes(at as number));
              return { label: `${names(mine)(at as number)}${ship ? `, ${NAMES[ship.size]}` : ''}` };
            }}
          />
        </div>
        <div class="report">
          <h3>{!salvo && aims.length ? `Tap ${nameOf(aims[0]!, size)} again to fire` : theirs.afloat && !over ? 'Still to sink' : 'Their ships'}</h3>
          <Fleet lengths={FLEETS[o.fleet]} afloat={theirs.afloat} />
          {salvo && (
            <Button kind="main" class="fire" data-can={aims.length === shots || undefined} disabled={aims.length !== shots} onClick={() => play({ fire: aims })}>
              {aims.length === shots ? `Fire ${shots} shots` : `${aims.length} of ${shots} aimed`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function View(props: Props) {
  const { game, seat, table, yourTurn } = props;
  return seat !== null && yourTurn && !game.ready[seat] ? <Placing key={`${table.round}-${seat}`} {...props} /> : <Battle key={`${table.round}-${seat}`} {...props} />;
}

function Extra({ game, of }: Props & { of: number }) {
  if (!game.ready.every(Boolean)) return <>{game.ready[of] ? 'Ready' : 'Laying out ships'}</>;
  const { afloat, known } = game.seas[of]!;
  const hits = known.filter((one) => one > 1).length;
  return <>{afloat ? `${afloat.length} ${afloat.length === 1 ? 'ship' : 'ships'} afloat` : `${hits} ${hits === 1 ? 'hit' : 'hits'} taken`}</>;
}

/** What the last shots did: "Pip missed at B4". */
function news({ game, last, seats }: Props): string {
  if (!last || last.seat < 0 || !last.notes.some(({ kind }) => ['splash', 'thud', 'sink'].includes(kind))) return '';
  const sea = game.seas[1 - last.seat]!;
  const who = seats[last.seat]!.you && !seats.every((one) => one.you) ? 'You' : seats[last.seat]!.name;
  const hits = sea.last.filter((cell) => sea.known[cell]! > 1).length;
  const sank = last.notes.filter(({ kind }) => kind === 'sink').length;
  const size = game.o.size;
  if (sea.last.length > 1 && !hits) return `${who} missed with all ${sea.last.length}. `;
  if (sea.last.length > 1) return `${who} hit ${hits} of ${sea.last.length}${sank ? `, ${sank} sunk` : ''}. `;
  const at = nameOf(sea.last[0]!, size);
  return `${who} ${sank ? 'sank a ship at' : hits ? 'hit' : 'missed at'} ${at}. `;
}

export default defineView<Seen, Move>({
  View,
  Extra,
  hint: true,
  ends: 1900,
  status(props) {
    const { game, seats, turn, yourTurn } = props;
    const several = seats.filter((one) => one.you).length !== 1;
    if (!game.ready.every(Boolean)) return yourTurn ? (several ? `${seats[props.seat!]!.name}: lay out your fleet` : 'Lay out your fleet') : 'Waiting for the other fleet';
    const next = several || !yourTurn ? `${seats[turn[0]!]?.name} to fire` : game.shots > 1 ? `Choose ${game.shots} squares` : 'Your shot';
    return news(props) + next;
  },
});
