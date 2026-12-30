import { useEffect, useRef } from 'preact/hooks';
import { defineView, type PlayProps } from '../../kit/web/index.ts';
import { Bar, Big, DicePlay, ScoreSheet, Tray, useHold, type Row } from '../../kit/engines/dice/view.tsx';
import { alike, everyDie } from '../../kit/engines/dice/rules.ts';
import { rulesOf } from './boxes.ts';
import { isStar, openBoxes, upperSum, worthIn, type Move, type State } from './rules.ts';

function View({ game, seats, side, yourTurn, play, hint, table }: PlayProps<State, Move>) {
  const { o, turns, dice, used } = game;
  const rules = rulesOf(o);
  const every = everyDie(o.dice);
  const [held, tap, hold] = useHold(table.n, game.keep);
  useEffect(() => {
    if (hint && 'keep' in hint) hold(hint.keep);
  }, [hint]);
  // A filled box can no longer be tapped, and the keyboard would be nowhere: it goes to the Roll button.
  const whole = useRef<HTMLDivElement>(null);
  const begins = yourTurn && !used;
  useEffect(() => {
    if (begins && document.activeElement === document.body) whole.current?.querySelector<HTMLElement>('.big')?.focus({ preventScroll: true });
  }, [begins, table.n]);
  // A double tap would roll twice, before anyone could keep a die.
  const thrown = useRef(0);
  const roll = () => {
    if (performance.now() - thrown.current < 600) return;
    thrown.current = performance.now();
    void play({ keep: used ? held : 0 });
  };
  const sheet = game.sheets[turns.seat]!;
  const open = used && !turns.done ? openBoxes(o, sheet, dice) : [];
  const rows: Row[] = rules.boxes.map((box, n) => ({
    id: box.id, label: box.label, about: box.about, ...(box.face && { art: `die-${box.face}` }),
    points: game.sheets.map((one) => (one[n]! < 0 ? null : one[n]!)),
    worth: yourTurn && open.includes(n) ? worthIn(rules, sheet, box, dice) : null,
  }));
  if (rules.bonus) {
    const { from, points } = rules.bonus;
    const sums = game.sheets.map((one) => upperSum(rules, one));
    rows.splice(6, 0, { id: 'bonus', label: `Bonus at ${from}`, about: `${points} points for ${from} or more in ones to sixes`, points: sums.map((one) => (one >= from ? `+${points}` : one)), total: true });
  }
  // From top to bottom, five alike is the last box, and there is no further one.
  if (rules.stars && o.sheet === 'whole' && o.order === 'free') rows.push({ id: 'stars', label: 'Stars', about: `${rules.stars} points for each five of a kind after the first`, points: game.stars.map((n) => (n ? `+${n * rules.stars}` : 0)), total: true });
  // The upper half has a column of its own.
  const upper = rules.bonus ? 7 : 6;
  const left = o.rolls - used;
  const all = used > 0 && held === every;
  const sub = !yourTurn || !used ? '' : !left ? 'No rolls left' : all ? 'Let go of a die first' : `${left} ${left === 1 ? 'roll' : 'rolls'} left`;
  return (
    <div ref={whole} class="yacht" data-alike={(used > 0 && alike(dice, o.dice) > 0) || undefined}>
      <DicePlay
        hand={
          <>
            <Tray
              dice={game.thrown ? dice : []} count={o.dice} roll={game.thrown} held={yourTurn && used ? held : game.keep} dim={used ? 0 : every} empty={yourTurn ? 'Roll to begin' : ''}
              {...(yourTurn && used && left > 0 ? { onTap: tap } : {})}
            />
            <Bar>
              <Big main ready={yourTurn && left > 0 && !all} hint={!!hint && 'keep' in hint} sub={sub} onPress={roll}>
                {used ? 'Roll again' : 'Roll'}
              </Big>
            </Bar>
          </>
        }
      >
        <ScoreSheet
          rows={rows} seats={seats} scores={turns.scores} side={yourTurn ? turns.seat : side} turn={turns.seat} {...(o.sheet === 'upper' ? { columns: 1 } : { each: upper })}
          can={yourTurn ? open.map((n) => rules.boxes[n]!.id) : []} onPick={(id) => void play({ score: id })}
          last={game.last && { seat: game.last.seat, id: rules.boxes[game.last.box]!.id }} hint={hint && 'score' in hint ? hint.score : null}
        />
      </DicePlay>
    </div>
  );
}

function Extra({ game, seats, of }: PlayProps<State, Move> & { of: number }) {
  const stars = game.stars[of]!;
  return (
    <>
      <span>{game.turns.scores[of]}{seats.length === 1 && ' points'}</span>
      {stars > 0 && <span role="img" aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}`}>{stars > 3 ? `★ ${stars}` : '★'.repeat(stars)}</span>}
    </>
  );
}

/** What to do now. Before the first roll there is time to say what the one before wrote down. */
function status({ game, yourTurn, over, seats }: PlayProps<State, Move>): string | null {
  if (over || !yourTurn) return null;
  const { o, turns, used, last, dice } = game;
  const rules = rulesOf(o);
  if (used) {
    if (isStar(rules, game.sheets[turns.seat]!, dice)) return `A star: ${rules.stars} more with your box`;
    const best = rules.boxes.findIndex((box) => box.id === 'all');
    if (alike(dice, o.dice) && openBoxes(o, game.sheets[turns.seat]!, dice).includes(best)) return `All alike: ${rules.boxes[best]!.score(dice)} in ${rules.boxes[best]!.label}`;
    return used < o.rolls ? 'Tap the dice to keep, or fill a box' : o.order === 'down' ? 'Fill the next box' : 'Choose a box to fill';
  }
  const together = seats.filter((seat) => seat.you).length > 1;
  // From top to bottom it is good to know what one rolls for.
  const next = o.order === 'down' ? ` for ${rules.boxes[openBoxes(o, game.sheets[turns.seat]!, dice)[0]!]!.label}` : '';
  const you = `${together ? `${seats[turns.seat]!.name}, roll` : 'Your turn: roll'}${next}`;
  if (!last || last.seat === turns.seat) return you;
  const box = rules.boxes[last.box]!;
  return `${seats[last.seat]!.name}: ${box.label}, ${game.sheets[last.seat]![last.box]}. ${together ? you : `Your roll${next}`}`;
}

export default defineView<State, Move>({ View, Extra, status, hint: true, ends: 1600 });
