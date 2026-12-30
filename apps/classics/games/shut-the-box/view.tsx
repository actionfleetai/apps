import { useEffect, useState } from 'preact/hooks';
import { defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { Bar, Big, DicePlay, Tray, useHold } from '../../kit/engines/dice/view.tsx';
import { isKept, sum } from '../../kit/engines/dice/rules.ts';
import { fitsNow, numbersOf, pointsOf, type Move, type State } from './rules.ts';

/** How long the dice tumble. What they show is told after it. */
const TUMBLE = 640;
const added = (numbers: number[]) => numbers.join(' + ');

/** Whether the dice lie still. */
function useLanded(thrown: number): boolean {
  const [seen, setSeen] = useState(thrown);
  useEffect(() => {
    const timer = setTimeout(() => setSeen(thrown), still() ? 0 : TUMBLE);
    return () => clearTimeout(timer);
  }, [thrown]);
  return seen === thrown;
}

interface FlapProps {
  n: number;
  open: boolean;
  picked: boolean;
  /** It was shut last. */
  latest: boolean;
  /** It fits the dice, together with those that are picked. */
  fits: boolean;
  /** Dark, because it does not fit now. */
  dim: boolean;
  onTap: (() => void) | null;
}
function Flap({ n, open, picked, latest, fits, dim, onTap }: FlapProps) {
  const state = open ? (picked ? 'chosen' : 'open') : 'shut';
  return (
    <button
      type="button" class="flap" style={{ '--k': n }} data-state={state} data-dim={dim || undefined} data-latest={latest || undefined} data-can={onTap ? true : undefined}
      disabled={!onTap} aria-pressed={picked} aria-label={`Flap ${n}, ${state}${fits && !picked ? ', fits' : ''}`} data-place={`Flap ${n}`} onClick={() => onTap?.()}
    >
      <span class="leaf">
        <Part name={`flap-${n}`} class="face-side" />
        <Part name="flap-shut" class="back-side" />
      </span>
      <Part name="hinge" class="hinge" />
    </button>
  );
}

function View({ game, seats, yourTurn, play, moves, hint, table, over }: PlayProps<State, Move>) {
  const { o, turns, open, dice, rolled, before } = game;
  const { skin } = useKit();
  const landed = useLanded(game.thrown);
  const [picked, tap, pick] = useHold(table.n, 0);
  useEffect(() => {
    if (hint && 'shut' in hint) pick(hint.shut);
  }, [hint]);

  const sets = (yourTurn && moves ? moves : []).flatMap((move) => ('shut' in move ? [move.shut] : []));
  const rolls = (yourTurn && moves ? moves : []).flatMap((move) => ('roll' in move ? [move.roll] : []));
  const mayEnd = yourTurn && !!moves?.some((move) => 'end' in move);
  /** The flaps that can still be added to those picked. */
  const goesWith = sets.filter((set) => (set & picked) === picked).reduce((all, set) => all | set, 0);
  const fitsAtAll = sets.reduce((all, set) => all | set, 0);
  const ready = sets.includes(picked);
  const total = sum(dice);
  const chosen = numbersOf(picked);

  const mine = seats.filter((one) => one.you).length === 1;
  const name = (seat: number) => (seats[seat]!.you && mine ? 'You' : seats[seat]!.name);
  const says = () => {
    if (!landed) return '';
    // Before that, someone may have given up.
    if (turns.done && open) return seats.length === 1 ? `${before!.points} left open` : `${name(turns.seat)} left ${before!.points} open`;
    if (!open) return 'The box is shut';
    if (picked) return `${added(chosen)}${ready ? (sum(chosen) === total && chosen.length > 1 ? ` = ${total}` : '') : o.match === 'sum' ? `, and ${total - sum(chosen)} more` : ', and …'}`;
    if (rolled) {
      const fits = fitsNow(game);
      if (!fits.length) return `Nothing fits ${o.match === 'sum' || dice.length === 1 ? total : dice.join(' and ')}`;
      return dice.length === 1 ? `${total}` : o.match === 'sum' ? `${added(dice)} = ${total}` : fits.map((set) => added(numbersOf(set))).join(', or ');
    }
    if (game.latest) return `${name(turns.seat)} shut ${added(numbersOf(game.latest))}`;
    return before ? `${name(before.seat)} left ${before.points} open` : '';
  };

  // What is to be beaten, in the last round, by whoever comes later in it.
  const rivals = turns.round === o.rounds && !over ? turns.scores.slice(0, turns.seat) : [];
  const under = rivals.length ? Math.min(...rivals) - turns.scores[turns.seat]! : null;
  const toBeat = (under: number): [string, string | number] =>
    under > 0 ? ['Stay under', under] : o.shut === 'wins' || under === 0 ? ['To win', 'shut all'] : ['Stay under', 'too late'];
  const facts: [string, string | number][] = [
    ['Open', pointsOf(o, open)],
    ...(o.rounds > 1 ? [['Round', `${turns.round} of ${o.rounds}`] as [string, string]] : []),
    ...(under === null ? [] : [toBeat(under)]),
  ];
  const art = (part: string) => (skin.parts[part] ? `url("${skin.parts[part]!.url}")` : 'none');

  return (
    <DicePlay
      hand={
        <Bar>
          {over ? null : rolls.length ? (
            [...rolls].sort().map((count) => (
              <Big key={count} main={count === 2 || rolls.length === 1} ready hint={!!hint && 'roll' in hint && hint.roll === count} onPress={() => void play({ roll: count })}>
                {rolls.length === 1 ? 'Roll' : count === 1 ? 'One die' : 'Two dice'}
              </Big>
            ))
          ) : mayEnd && landed ? (
            <Big main ready sub={open ? `${pointsOf(o, open)} ${pointsOf(o, open) === 1 ? 'point' : 'points'}` : 'No points'} onPress={() => void play({ end: true })}>End turn</Big>
          ) : yourTurn ? (
            <Big main ready={ready && landed} hint={ready && !!hint} onPress={() => void play({ shut: picked })}>{ready ? `Shut ${added(chosen)}` : 'Shut'}</Big>
          ) : (
            <Big main ready={false} onPress={() => {}}>Roll</Big>
          )}
        </Bar>
      }
    >
      <div class="shut-box" style={{ '--n': o.flaps }}>
        <dl class="facts">{facts.map(([what, value]) => <div key={what}><dt>{what}</dt><dd class="num" data-long={String(value).length > 7 || undefined}>{value}</dd></div>)}</dl>
        <div class="box" data-done={!open || undefined} style={{ borderImageSource: art('box') }}>
          <div class="flaps" role="group" aria-label="Flaps" style={{ backgroundImage: art('bed') }}>
            {Array.from({ length: o.flaps }, (_, k) => {
              const up = isKept(open, k);
              const fits = isKept(goesWith, k);
              return (
                <Flap
                  key={k} n={k + 1} open={up} picked={up && isKept(picked, k)} latest={isKept(game.latest, k)} fits={fits} dim={up && landed && sets.length > 0 && !fits}
                  // One that does not go with those picked starts again with itself.
                  onTap={up && isKept(fitsAtAll, k) ? () => (fits ? tap(k) : pick(1 << k)) : null}
                />
              );
            })}
          </div>
          <Tray dice={dice} count={2} roll={game.thrown} dim={rolled || over ? 0 : (1 << dice.length) - 1} empty={yourTurn ? 'Roll to begin' : ''}>{says() || ' '}</Tray>
        </div>
      </div>
    </DicePlay>
  );
}

function Extra({ game, of, over }: PlayProps<State, Move> & { of: number }) {
  const { o, turns } = game;
  if (turns.scores.length === 1) return o.rounds > 1 ? <span>Total {turns.scores[0]}</span> : null;
  if (o.rounds > 1) return <span>{turns.scores[of]}</span>;
  if (over && game.winner >= 0) return <span>{of === game.winner ? 'Shut' : ''}</span>;
  return <span>{turns.done || of < turns.seat ? turns.scores[of] : ''}</span>;
}

export default defineView<State, Move>({
  View, Extra, hint: true, ends: 1700, points: (n) => `${n || 'None'} left open`,
  status({ game, seats, yourTurn, over, moves }) {
    if (!yourTurn || over || !moves) return null;
    // On one device it is always somebody's turn here, so say whose.
    const whose = seats.filter((one) => one.you).length > 1 ? seats[game.turns.seat]!.name : 'Your turn';
    if (moves.some((move) => 'roll' in move)) return `${whose}: ${moves.length > 1 ? 'roll one die, or two' : 'roll'}`;
    if (moves.some((move) => 'shut' in move)) return game.o.match === 'sum' ? 'Shut flaps that add up to the roll' : 'Shut the numbers rolled, or their sum';
    return 'End your turn';
  },
});
