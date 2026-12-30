import { useEffect, useRef, useState } from 'preact/hooks';
import { defineView, Icon, Part, still, useKit, useTicker, type PlayProps } from '../../kit/web/index.ts';
import type { Round, Throw, View as Game } from './rules.ts';

type Props = PlayProps<Game, Throw>;

const BEAT_MS = 350;
const COUNT = ['One', 'Two', 'Three'];
const NAMES: Record<Throw, string> = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors', well: 'Well', leaf: 'Leaf' };

/**
 * Where the count-in of the newest throw is: 0 to 2 while the fists come down,
 * 3 once the hands are open. A throw that was there when the page came is open.
 */
function useCount(round: number, each?: (beat: number) => void): number {
  const [at, setAt] = useState({ round, beat: 3 });
  useEffect(() => {
    if (at.round === round) return;
    if (round === 0 || still()) {
      setAt({ round, beat: 3 });
      if (round) each?.(3);
      return;
    }
    setAt({ round, beat: 0 });
    const timers = [1, 2, 3].map((beat) =>
      setTimeout(() => {
        setAt({ round, beat });
        each?.(beat);
      }, beat * BEAT_MS),
    );
    return () => timers.forEach(clearTimeout);
  }, [round]);
  return round === 0 ? 3 : at.round === round ? at.beat : 0;
}

/** What a player is called here: "You" only where one person looks. */
const nameOf = ({ seats }: Props, seat: number): string => (seats[seat]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[seat]!.name);
const list = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''));

/** With more than two on points one throw can bring several, and pass the goal. */
const byHands = ({ o, points }: Game): boolean => points.length > 2 && o.many === 'points';

/** What the game asks for, before the first throw. */
function opening(game: Game): [string, string] {
  const { goal, many, shot } = game.o;
  const secret = shot ? `${shot} seconds once someone has chosen` : game.points.length === 2 ? 'Both choose in secret' : 'Everyone chooses in secret';
  if (byHands(game)) return goal === 1 ? ['Most hands beaten wins', secret] : [`First to ${goal} points`, `A point for each hand you beat${shot ? `, ${shot} s to choose` : ''}`];
  return [many === 'stand' && game.points.length > 2 ? 'Last one standing' : goal === 1 ? 'One win decides it' : `First to ${goal}`, secret];
}

/** What came of a throw: what happened, and what it means. */
function tell(props: Props, round: Round): [string, string] {
  const { game } = props;
  const seats = round.shown.map((_, seat) => seat);
  const name = (seat: number) => nameOf(props, seat);
  if (seats.length === 2) {
    const won = round.up.findIndex((points) => points > 0);
    if (won < 0) return [`${NAMES[round.shown[0] as Throw]} against ${round.shown[0]}`, 'Nobody wins this one'];
    const lost = round.shown[1 - won]!;
    const how = lost === 'late' ? `${name(1 - won)} ${name(1 - won) === 'You' ? 'were' : 'was'} too late` : game.chart.find((one) => one.name === round.shown[won])!.beats.find((one) => one.name === lost)!.how;
    return [how, `${name(won)} ${name(won) === 'You' ? 'win' : 'wins'} the throw`];
  }
  if (game.o.many === 'stand') {
    const last = round.up.findIndex((points) => points > 0);
    if (last >= 0) return [`${name(last)} ${name(last) === 'You' ? 'are' : 'is'} the last one standing`, game.winners ? '' : 'Everyone is back in'];
    const before = game.rounds[game.rounds.indexOf(round) - 1];
    const back = !before || before.out.filter((out) => !out).length === 1;
    const gone = seats.filter((seat) => round.out[seat] && (back || !before.out[seat]));
    const left = seats.length - round.out.filter(Boolean).length;
    if (!gone.length) return ['Nobody is out', new Set(round.shown.filter(Boolean)).size === 1 ? 'All the same: throw again' : 'Every hand beat another: throw again'];
    return [gone.length > 2 ? `${gone.length} hands are out` : `${list(gone.map(name))} ${gone.length > 1 || name(gone[0]!) === 'You' ? 'are' : 'is'} out`, `${left} still in`];
  }
  const most = Math.max(...round.beat);
  const top = Math.max(...game.points);
  const winner = game.winners?.length === 1 ? game.winners[0]! : null;
  // Past the goal and nobody has won: without a word that would look like a mistake.
  const stands = winner !== null ? `${name(winner)} ${name(winner) === 'You' ? 'win' : 'wins'} with ${top} ${top === 1 ? 'point' : 'points'}` : top >= game.o.goal && !game.winners ? `Level at ${top}: play on until one is ahead` : '';
  if (!most) return ['Nobody scores', stands || 'All the same: throw again'];
  const mine = seats.find((seat) => name(seat) === 'You');
  const hands = (many: number) => `${many} ${many === 1 ? 'hand' : 'hands'}`;
  const best = seats.filter((seat) => round.beat[seat] === most && seat !== mine);
  const others = best.length > (mine === undefined ? 1 : 2) ? `${best.length} ${mine === undefined ? 'players' : 'others'} beat ${hands(most)} each` : best.length ? `${list(best.map(name))} beat ${hands(most)}${best.length > 1 ? ' each' : ''}` : 'The most of all';
  return mine === undefined ? [others, stands] : [round.beat[mine] ? `You beat ${hands(round.beat[mine]!)}` : 'You beat nobody', stands || others];
}

function View(props: Props) {
  const { game, side, table, yourTurn } = props;
  const { chosen, o, phase, points, rounds } = game;
  const kit = useKit();
  const round = rounds.at(-1);
  const count = useCount(rounds.length, (beat) => {
    if (beat < 3) return kit.sound('place');
    kit.sound('flip');
    const { up, shown } = rounds.at(-1)!;
    if (game.seat !== null && shown[game.seat] && !game.winners) kit.sound(up[game.seat] ? 'good' : up.some(Boolean) ? 'bad' : 'even');
  });
  const duel = points.length === 2;

  // The last throw stays until you have chosen, or, if you only watch, until someone has.
  const plays = game.seat !== null && game.in[game.seat]!;
  const next = phase === 'choose' && !game.winners && (plays ? game.mine !== null : chosen.some(Boolean));
  const seen = next ? undefined : round;
  const counting = seen !== undefined && count < 3;
  const [what, so] = counting ? [COUNT[count]!, ''] : seen ? tell(props, seen) : next ? (plays ? [`${NAMES[game.mine!]} it is`, 'Hidden until everyone has chosen'] : ['The next throw', '']) : opening(game);

  // Another player's choice may arrive between this screen and the host, which
  // then takes the move for one meant for an earlier position. Here it is not.
  const live = useRef(props);
  live.current = props;
  const choose = async (move: Throw) => {
    for (let tries = 0; tries < points.length; tries++) {
      const { n } = live.current.table;
      if (await live.current.play(move)) return;
      await new Promise((done) => setTimeout(done, 200));
      const now = live.current;
      if (!now.yourTurn || now.table.n === n || now.game.rounds.length !== rounds.length) return;
    }
  };

  // You are the last, nearest to your thumb.
  const order = points.map((_, k) => (side + 1 + k) % points.length);
  return (
    <div class="throwing" data-shot={o.shot || undefined} data-five={o.throws === 5 || undefined}>
      <div class="told" data-count={counting || undefined} aria-live="polite">
        <b key={what}>{what}</b>
        {o.shot > 0 && phase === 'choose' && !game.winners && chosen.some(Boolean) ? <Shot {...props} /> : <span>{so}</span>}
      </div>
      <div class="hands" data-many={points.length}>
        {order.map((seat) => {
          const shown = seen?.shown[seat];
          const out = seen ? shown === null : !game.in[seat];
          const open = seen && !counting && shown && shown !== 'late';
          const won = !counting && !!seen?.up[seat];
          const beaten = seen && !counting && !seen.beat[seat] && !!shown && seen.beat.some(Boolean) && (duel || o.many === 'points' || seen.out[seat]);
          const ready = phase === 'choose' && !game.winners && chosen[seat];
          return (
            <figure key={seat} data-seat={seat} data-state={out ? 'out' : counting ? 'count' : won ? 'won' : beaten ? 'lost' : seen ? 'even' : ready ? 'ready' : 'rest'}>
              <div class="big" key={open ? `open-${rounds.length}` : 'closed'}>
                <Part name={open ? shown : 'closed'} />
                {won && <i class="up">+{seen!.up[seat]}</i>}
              </div>
              <figcaption>
                <b>{nameOf(props, seat)}</b>
                {points.length > 3 && (o.goal > 1 || byHands(game)) && <em>{points[seat]! - (counting ? round!.up[seat]! : 0)}</em>}
                <span class={shown && !ready ? 'word' : undefined}>{ready ? <><Icon name="check" /><span class={duel ? '' : 'heard'}>Ready</span></> : out ? 'Out' : counting ? '' : shown === 'late' ? 'Too late' : shown ? NAMES[shown] : ''}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
      {duel && o.goal > 1 && <Past {...props} rounds={counting ? rounds.slice(0, -1) : rounds} />}
      <div class="picks" role="group" aria-label="Your throw">
        {/* Not `disabled`: that would take the keyboard's place away after each throw. */}
        {game.chart.map(({ name, beats }) => (
          <button key={name} type="button" class="pick" aria-disabled={!yourTurn} data-can={yourTurn || undefined} aria-pressed={game.mine === name} aria-label={`${NAMES[name]}: beats ${list(beats.map((one) => one.name))}`} onClick={() => yourTurn && choose(name)}>
            <Part name={name} />
            <b>{NAMES[name]}</b>
            <small>beats {beats.map((one) => <span key={one.name}>{one.name}</span>)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** How long is left to choose: the table's own timer. */
function Shot({ table, options, yourTurn, now }: Props) {
  const kit = useKit();
  const left = Math.max(0, table.wakes - now());
  useTicker(100, !table.paused);
  const second = Math.ceil(left / 1000);
  useEffect(() => {
    if (yourTurn && second > 0 && second <= 5) kit.sound('tick');
  }, [second]);
  return (
    <span class="shot" data-low={second <= 3 || undefined}>
      <i style={{ width: `${Math.min(100, left / ((options.shot as number) * 10))}%` }} />
      <em>{second} s</em>
    </span>
  );
}

/** Two players' throws so far, one above the other: where the patterns are. */
function Past(props: Props & { rounds: Round[] }) {
  const { rounds, side } = props;
  const order = [1 - side, side];
  return (
    <div class="past">
      <div class="who">{rounds.length > 0 && order.map((seat) => <span key={seat}>{nameOf(props, seat)}</span>)}</div>
      <ol aria-label="Throws so far">
        {rounds.map((round, n) => (
          <li key={n}>
            {order.map((seat) => {
              const shown = round.shown[seat]!;
              const word = shown === 'late' ? 'too late' : shown;
              return (
                <span key={seat} data-won={round.up[seat] ? '' : undefined}>
                  {shown === 'late' ? <Part name="closed" class="late" label={word} /> : <Part name={shown} label={`${word}${round.up[seat] ? ', won' : ''}`} />}
                </span>
              );
            })}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Extra({ game, of }: Props & { of: number }) {
  const { o, points, rounds, phase } = game;
  // The score waits for the hands to open.
  const open = useCount(rounds.length) === 3;
  const have = points[of]! - (open ? 0 : rounds.at(-1)!.up[of]!);
  const out = o.many === 'stand' && phase === 'choose' && !game.winners && !game.in[of];
  return (
    <>
      {points.length === 2 && o.goal > 1 && o.goal <= 5 ? (
        <span class="pips" role="img" aria-label={`${have} of ${o.goal}`}>
          {Array.from({ length: o.goal }, (_, n) => <i key={n} data-on={n < have || undefined} />)}
        </span>
      ) : (
        (o.goal > 1 || byHands(game)) && <span>{o.goal > 1 && have < o.goal ? `${have} of ${o.goal}` : have}</span>
      )}
      {out && <span>out</span>}
    </>
  );
}

export default defineView<Game, Throw>({
  View,
  Extra,
  status: ({ game, yourTurn, seat }) =>
    game.phase === 'show' ? '' : yourTurn ? 'Choose your throw' : seat !== null && !game.in[seat] ? 'You are out until someone wins' : undefined,
  // The count-in, and a look at the hands: long enough for six of them.
  ends: 3600,
});
