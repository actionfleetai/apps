import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { Bar, Big, DicePlay, Track, Tray } from '../../kit/engines/dice/view.tsx';
import { MOST, type Move, type State } from './rules.ts';
import { tell } from './words.ts';

type Props = PlayProps<State, Move>;

/** How long the dice tumble, in ms. */
const TUMBLE = 660;
/**
 * What was true until the dice lie still, so that nothing tells what they show
 * before they do.
 */
function useLanded<T extends { game: State }>(now: T, landed?: (game: State) => void): T {
  const [seen, setSeen] = useState(now);
  const latest = useRef(now);
  latest.current = now;
  const { thrown } = now.game;
  useLayoutEffect(() => {
    if (thrown === seen.game.thrown) return;
    // A new game begins at once.
    if (thrown < seen.game.thrown) return setSeen(now);
    const land = () => {
      setSeen(latest.current);
      landed?.(latest.current.game);
    };
    if (still()) return land();
    const timer = setTimeout(land, TUMBLE);
    return () => clearTimeout(timer);
  }, [thrown]);
  return thrown === seen.game.thrown ? now : seen;
}

function View({ game: now, seats, seat, side, turn, yourTurn, play: send, moves, hint }: Props) {
  const { sound, skin } = useKit();
  const seen = useLanded({ game: now, turn, yourTurn, moves }, ({ fell, won, banked }) => {
    if (fell) {
      sound('oink');
      sound('bad');
    } else if (banked && now.o.mode === 'hog') sound('good');
    // Each safe roll sounds higher than the one before: there is more to lose.
    else sound(`rise-${Math.min(6, 1 + Math.floor((won.reduce((all, one) => all + one, 0) * 100) / (now.o.big ? 700 : 500)))}`);
  });
  const { game } = seen;
  const { o, turns, fell, banked, chose } = game;
  const { pot, scores } = turns;
  const lies = game === now;
  const together = o.mode === 'together';
  const told = tell(game, seats);
  const may = (move: Move) => seen.yourTurn && !!seen.moves?.some((able) => JSON.stringify(able) === JSON.stringify(move));
  // A second tap in haste is not a second roll.
  const play = (move: Move) => void (lies && send(move));
  const bank: Move = { bank: true };
  // Standing: whoever has not sat down in an earlier roll.
  const up = turns.done ? [] : together ? chose.flatMap((what, n) => (what === 3 ? [] : [n])) : [turns.seat];
  const mark = (n: number) => (turns.done ? '' : chose[n] === 3 ? 'sits' : chose[n] ? 'ready' : seen.turn.includes(n) ? 'choosing' : '');
  const player = together ? (seat ?? side) : turns.seat;
  const makes = scores[player]! + pot;
  // Eight times "Player…" would tell nobody which lane is theirs.
  const called = seats.length > 4 ? seats.map((each) => ({ ...each, name: each.name.replace(/^(\S)\S* (\d+)$/, '$1$2') })) : seats;
  const url = (part: string) => `url("${new URL(skin.parts[part]!.url, document.baseURI).href}")`;
  return (
    <div class="pig" data-lies={lies || undefined} data-mode={o.mode} style={{ '--lane': url('lane'), '--dish': url('dish'), '--goal': url('goal'), '--seats': seats.length }}>
      <DicePlay
        hand={
          <>
            <Tray dice={now.dice} roll={now.thrown} dim={game.rolls || fell || banked || !lies ? 0 : (1 << now.dice.length) - 1} empty={seen.yourTurn ? (together ? 'All stand, and the dice are rolled' : 'Roll to begin') : ''} />
            <Bar>
              {o.mode === 'hog' ? (
                <div class="many" role="group" aria-label="How many dice to roll">
                  {Array.from({ length: MOST }, (_, n) => {
                    const move = { roll: n + 1 };
                    return (
                      <button key={n} type="button" class={hint && 'roll' in hint && hint.roll === n + 1 ? 'hinted' : ''} disabled={!may(move)} data-can={may(move) || undefined} aria-label={`Roll ${n + 1} ${n ? 'dice' : 'die'}`} onClick={() => play(move)}>
                        {n + 1}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <Big ready={may(bank)} hint={!!hint && 'bank' in hint} sub={may(bank) ? (scores[player] ? `${scores[player]} + ${pot} = ${makes}` : `${pot} points`) : ''} onPress={() => play(bank)}>{together ? 'Sit down' : 'Bank'}</Big>
                  <Big main ready={may({ roll: o.dice })} hint={!!hint && 'roll' in hint} onPress={() => play({ roll: o.dice })}>{together ? (pot ? 'Stay up' : 'Stand up') : pot ? 'Roll again' : 'Roll'}</Big>
                </>
              )}
            </Bar>
          </>
        }
      >
        <Track scores={scores} target={o.target} seats={called} side={side} turn={up} pot={pot} piece={(n) => `pig-${n + 1}`} ahead {...(together && { note: mark })} />
        <p class="pot" data-kind={told.kind} aria-live="polite">
          <b key={game.thrown} class="num" data-gone={told.gone} style={{ '--grow': Math.min(30, pot) / 100 }}>{told.number || null}</b>
          <span>{told.words}</span>
        </p>
      </DicePlay>
    </div>
  );
}

function Extra({ game: now, of, seats }: Props & { of: number }) {
  const { scores, round } = useLanded({ game: now }).game.turns;
  // Alone, the turns are what to beat.
  return <><Part name={`pig-${of + 1}`} /><span>{scores[of]}</span>{seats.length === 1 && <span>· Turn {round}</span>}</>;
}

export default defineView<State, Move>({
  View, Extra, hint: true, ends: TUMBLE + 1500,
  status({ game, yourTurn, over, seats, seat }) {
    if (!yourTurn || over) return null;
    const { o, turns } = game;
    const what =
      o.mode === 'hog' ? 'How many dice do you dare?'
      : o.mode === 'together' ? (turns.pot ? 'Stay up, or sit down?' : 'Stand up to begin')
      : turns.pot && !o.chase && turns.scores[turns.seat]! + turns.pot >= o.target ? 'Bank it, and the game is won'
      : turns.pot ? 'Roll again, or bank it?' : 'Your turn: roll';
    // On one device it has to say who.
    return seats.filter((each) => each.you).length > 1 ? `${seats[seat!]!.name}. ${what}` : what;
  },
});
