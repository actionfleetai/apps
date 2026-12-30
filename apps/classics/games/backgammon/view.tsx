import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { Place, raceStatus, useRaceKeys } from '../../kit/engines/race/view.tsx';
import { Board, Button, defineView, Dice, Part, useKit, usePick, type Piece, type PlayProps } from '../../kit/web/index.ts';
import { mayDouble, OFF, pips, pointName, spotOf, type Move, type State } from './board.ts';
import { whyNot } from './words.ts';
import { CHECKER, placesFor, rise, TALL, turned, WIDE, type Box, type Layout } from './layout.ts';

type Props = PlayProps<State, Move>;
const COLOUR = ['light', 'dark'];
const mineOnly = ({ seats }: Props) => seats.filter((one) => one.you).length === 1;
const nameOf = (props: Props, seat: number): string => (props.seats[seat]!.you && mineOnly(props) ? 'You' : props.seats[seat]!.name);
/** "You win", "Ada wins". */
const does = (props: Props, seat: number, verb: string): string => `${nameOf(props, seat)} ${verb}${nameOf(props, seat) === 'You' ? '' : 's'}`;

/** Something laid over the board. */
const Laid = ({ at: [x, y, w, h], class: extra, children }: { at: Box; class: string; children: ComponentChildren }) => <Place x={x} y={y} w={w} h={h} class={extra}>{children}</Place>;

/** The board that gives the larger checkers in the room there is. */
function useLayout(box: RefObject<HTMLDivElement>) {
  const [layout, setLayout] = useState<Layout>(TALL);
  /** How wide a cell is, in px. */
  const [unit, setUnit] = useState(0);
  useLayoutEffect(() => {
    const look = () => {
      const { clientWidth: w, clientHeight: h } = box.current!;
      const wide = Math.min(w / WIDE.long, h / WIDE.deep), tall = Math.min(w / TALL.deep, h / TALL.long);
      setLayout(wide > tall ? WIDE : TALL);
      setUnit(Math.max(wide, tall));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return { layout, unit };
}

function View(props: Props) {
  const { game, side, moves, play, hint, yourTurn, last } = props;
  const { x, steps, turn } = game;
  const keys = useRaceKeys(props as never);
  const { layout, unit } = useLayout(keys.ref);
  const kit = useKit();
  const { tall, long, deep, rim, bar } = layout;
  const places = placesFor(layout, side);

  const [doubling, setDoubling] = useState<number | null>(null);
  const asking = doubling === game.count && mayDouble(game) && yourTurn;

  // Either die may bear off the same checker, and it comes to the same: one of them is enough to offer.
  const ways = moves?.filter((move) => move.piece !== undefined) ?? [];
  const from = (move: Move) => spotOf(turn, steps[turn]![move.piece!]!);
  const to = (move: Move) => spotOf(turn, move.to!);
  const pick = usePick<Move>({
    moves: moves && ways.filter((move, n) => ways.findIndex((one) => from(one) === from(move) && one.to === move.to) === n),
    play: (move) => void play(move), hint: hint?.piece === undefined ? null : hint, from, to,
  });

  const stacks = new Map<string, number>();
  for (const seat of [0, 1]) for (const step of steps[seat]!) stacks.set(spotOf(seat, step), (stacks.get(spotOf(seat, step)) ?? 0) + 1);
  /** Where the n-th checker of a stack lies, from the corner of its place. */
  const lies = (at: string, n: number, count: number, w = CHECKER, h = CHECKER): readonly [number, number] => {
    const { box: [, , wide, high], far } = places.get(at)!;
    const up = rise(layout, at, n, count);
    const along = ((tall ? high : wide) - w) / 2;
    const across = far ? up : (tall ? wide : high) - up - h;
    return tall ? [across, along] : [along, across];
  };

  const went = x.hops.length ? x.hops : x.before;
  // Whoever is hit leaves when the hitter is there.
  const hit = last?.notes.some(({ kind }) => kind === 'capture');
  const pieces: Piece[] = [...stacks].flatMap(([at, count]) => {
    const seat = at.includes('-') ? Number(at.slice(-1)) : steps[0]!.some((step) => spotOf(0, step) === at) ? 0 : 1;
    const off = at.startsWith('off');
    const thick = tall ? 0.28 : 0.36;
    return Array.from({ length: count }, (_, n): Piece => {
      const [dx, dy] = off ? lies(at, n, count, 0.9, thick) : lies(at, n, count);
      const top = n === count - 1;
      const marks = `${top ? ' top' : ''}${top && pick.sources.has(at) ? ' able' : ''}${top && !off && went.some((one) => one.to === at) ? ' went' : ''}`;
      return {
        at, part: off ? `${COLOUR[seat]}-edge` : COLOUR[seat]!, class: `checker ${COLOUR[seat]}${marks}`, dx, dy,
        // Turned about its middle, so its corner is not where it seems.
        ...(off ? { size: [0.9, thick] as const, ...(tall && { turn: 90, dx: dx - (0.9 - thick) / 2, dy: dy + (0.9 - thick) / 2 }) } : { size: CHECKER }),
        ...(top && count > 5 && !off && { text: count }),
        ...(top && at.startsWith('bar') && hit && { delay: 260 }),
      };
    });
  });
  // The cube: in the middle of the bar, at its owner's end, or pushed across.
  if (game.o.cube) {
    const [along, across] = x.offered ? [rim + 3, deep / 2] : [rim + 6 + bar / 2, x.owner < 0 ? deep / 2 : x.owner === side ? deep - rim - 0.55 : rim + 0.55];
    const [cx, cy, w, h] = turned(layout, along - 0.4, across - 0.4, 0.8, 0.8);
    const [bx, by] = places.get('bar-0')!.box;
    pieces.push({ at: 'bar-0', id: 'cube', part: 'cube', class: `cube${x.crawford === 'now' ? ' asleep' : ''}`, size: [w, h], dx: cx - bx, dy: cy - by, text: x.offered ? x.cube * 2 : x.cube });
  }

  const cells = [...places.keys()];
  const words = (at: string): string => {
    const count = stacks.get(at) ?? 0;
    const held = count ? `, ${count} ${steps[0]!.some((step) => spotOf(0, step) === at) ? 'light' : 'dark'}` : '';
    const [kind, seat] = at.split('-');
    return `${seat === undefined ? `point ${pointName([...Array(OFF).keys()].find((step) => step && spotOf(side, step) === at)!)}` : `${kind === 'bar' ? 'the bar' : 'the tray'}, ${COLOUR[Number(seat)]}`}${held}`;
  };
  /** The half of the board where a seat's dice roll: yours has the home boards. */
  const half = (own: boolean) => turned(layout, own ? rim + 6 + bar : rim, deep / 2 - 1.1, 6, 2.2);
  const rolls = game.rolling && !x.end && !x.offered && !props.over;

  // The numbers that the list of moves speaks of. It is beside the wide board; on a phone's rim they would be too small.
  const numbered = !tall && unit >= 38;
  const numbers = Array.from({ length: 24 }, (_, n) => {
    const { far, box: [left] } = places.get(spotOf(side, n + 1))!;
    return <text key={`n${n}`} class="number" x={left + 0.5} y={far ? rim / 2 : deep - rim / 2}>{pointName(n + 1)}</text>;
  });

  return (
    <div class="race backgammon" {...keys} data-tall={tall || undefined} style={{ '--across': tall ? deep : long, '--down': tall ? long : deep, '--left': 0, '--top': 0 }}>
      <Board
        label="Backgammon board" cols={tall ? deep : long} rows={tall ? long : deep} art={tall ? 'board-tall' : 'board'} sure={false}
        cells={cells} where={(at) => places.get(at as string)!.box as unknown as readonly [number, number]} pieces={pieces} pick={pick}
        onTap={(at) => {
          const why = yourTurn && whyNot(game, at as string, pick.picked as string | null);
          if (why) kit.say(why);
        }}
        spot={(at) => {
          const { box: [, , w, h] } = places.get(at as string)!;
          const count = stacks.get(at as string) ?? 0;
          const foe = count === 1 && !pick.sources.has(at) && !String(at).startsWith('off');
          const [lx, ly] = lies(at as string, foe ? 0 : count, foe ? 1 : count + 1);
          return { label: words(at as string), size: [w, h], ...(pick.targets.has(at) && { content: String(at).startsWith('off') ? <i class="lands tray" /> : <i class={`lands${foe && steps[1 - turn]!.some((step) => spotOf(1 - turn, step) === at) ? ' hits' : ''}`} style={{ '--lx': lx, '--ly': ly }} /> }) };
        }}
        under={[...(numbered ? numbers : []), ...went.map(({ from: at }, n) => {
          const place = places.get(at)!;
          const count = stacks.get(at) ?? 0;
          const [lx, ly] = lies(at, count, count + 1);
          return <circle key={n} class="left" cx={place.box[0] + lx + CHECKER / 2} cy={place.box[1] + ly + CHECKER / 2} r={0.3} />;
        })]}
      />
      <div class="race-over">
        {[0, 1].map((seat) => {
          const values = game.faces[0] === game.faces[1] ? [...game.faces, ...game.faces] : game.faces;
          const left = [...game.left];
          const used = values.map((face) => {
            const at = left.indexOf(face);
            if (at >= 0) left.splice(at, 1);
            return at < 0;
          });
          const lie = game.by === seat && !x.offered && !(rolls && turn === seat);
          return (
            <Laid key={seat} at={half(seat === side)} class="tray-dice">
              <div class={`thrown ${COLOUR[seat]}`} data-lie={lie || undefined} aria-hidden={!lie}>
                <Dice values={values} roll={game.rolls} dim={used} label={`${COLOUR[seat]} rolled ${game.faces.join(' and ')}`} part={(value) => `die-${value}`} />
              </div>
              {rolls && turn === seat && yourTurn && !asking && <Button kind="main" class="to-roll" data-can data-hint={hint?.roll || undefined} onClick={() => void play({ roll: true })}>Roll</Button>}
              {game.by === seat && moves?.[0]?.pass && <Button kind="main" class="to-roll" data-can onClick={() => void play({ pass: true })}>Pass</Button>}
            </Laid>
          );
        })}
        {rolls && yourTurn && mayDouble(game) && !asking && (
          <Laid at={turned(layout, rim + 6 + bar / 2 - 0.6, deep / 2 - 0.6 + (x.owner < 0 ? 0 : (x.owner === side ? 1 : -1) * (deep / 2 - rim - 0.55)), 1.2, 1.2)} class="over-cube">
            <button type="button" class="to-double" data-can data-hint={hint?.double || undefined} data-place="Doubling cube" aria-label={`Double to ${x.cube * 2}`} onClick={() => setDoubling(game.count)} />
          </Laid>
        )}
        {asking && (
          <Laid at={half(false)} class="over-all">
            <div class="ask">
              <p>Double to {x.cube * 2}?</p>
              <div>
                <Button data-can onClick={() => setDoubling(null)}>Not yet</Button>
                <Button kind="main" data-can onClick={() => void play({ double: true })}>Double</Button>
              </div>
            </div>
          </Laid>
        )}
        {x.offered && yourTurn && (
          <Laid at={half(true)} class="over-all">
            <div class="ask">
              <p>Play on for {x.cube * 2}, or give up {x.cube} {x.cube === 1 ? 'point' : 'points'}?</p>
              <div>
                {/* First, for the keyboard goes to the first: giving up is never an accident. */}
                <Button kind="main" data-can data-hint={hint?.take || undefined} onClick={() => void play({ take: true })}>Take it</Button>
                <Button data-can data-hint={hint?.drop || undefined} onClick={() => void play({ drop: true })}>Give up</Button>
              </div>
            </div>
          </Laid>
        )}
        {x.end && !props.over && (
          <Laid at={[0, 0, tall ? deep : long, tall ? long : deep]} class="over-all">
            <div class="ask">
              <h2>{does(props, x.end.seat, 'win')} {{ game: 'the game', gammon: 'a gammon', backgammon: 'a backgammon', drop: 'the game', limit: 'the game' }[x.end.how]}</h2>
              <p>{x.end.how === 'drop' && 'The double was refused. '}{x.end.points} {x.end.points === 1 ? 'point' : 'points'}. The match stands at {x.score[side]} to {x.score[1 - side]}, and goes to {game.o.points}.</p>
              {yourTurn && <Button kind="main" data-can onClick={() => void play({ next: true })}>Next game</Button>}
            </div>
          </Laid>
        )}
      </div>
    </div>
  );
}

function status(props: Props): string | null {
  const { game, yourTurn } = props;
  const { x, turn, rolls, by, steps } = game;
  const you = mineOnly(props);
  const who = you ? '' : `${props.seats[props.turn[0] ?? turn]!.name}: `;
  if (x.end) return yourTurn ? 'This game is over' : `Waiting for ${props.seats[x.end.seat]!.name} to go on`;
  if (x.offered) return yourTurn ? `${does(props, turn, 'double')} to ${x.cube * 2}` : `Will ${props.seats[1 - turn]!.name} take it?`;
  if (rolls === 1 && by === turn && !x.hops.length) return `${does(props, turn, 'start')} with ${game.faces.join(' and ')}${x.crawford === 'now' ? '. No doubling in this game' : yourTurn && you ? '. Tap a checker' : ''}`;
  if (yourTurn && game.rolling && mayDouble(game)) return `${who}${you ? 'R' : 'r'}oll, or tap the cube to double`;
  if (yourTurn && !game.rolling && steps[turn]!.includes(0) && !props.moves?.[0]?.pass) return `${who}${you ? 'C' : 'c'}ome in from the bar with ${[...new Set(game.left)].join(' or ')}`;
  return raceStatus(props as never);
}

export default defineView<State, Move>({
  View, status, hint: true, sides: ['Light', 'Dark'],
  Extra: ({ game, of }) => (
    <>
      <Part name={COLOUR[of]!} />
      <span>{pips(game, of)} to go</span>
      {game.o.points > 1 && <span class="score">{game.x.score[of]} of {game.o.points}<span class="heard"> points</span></span>}
      {game.x.owner === of && <span class="owns" aria-label={`has the cube at ${game.x.cube}`}>{game.x.cube}</span>}
    </>
  ),
});
