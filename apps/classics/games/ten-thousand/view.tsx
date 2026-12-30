import { useEffect, useRef, useState } from 'preact/hooks';
import { defineView, Part, still, useKit, type PlayProps } from '../../kit/web/index.ts';
import { Bar, Big, DicePlay, Track, Tray, useHold } from '../../kit/engines/dice/view.tsx';
import { everyDie, isKept, type Mask } from '../../kit/engines/dice/rules.ts';
import { DICE, keeps, leastOf, looseOf, offerOf, worthOf, type Move, type State } from './rules.ts';
import { inWords, scoringIn } from './score.ts';

/** How long thrown dice tumble, in ms, and a little more. */
const TUMBLE = 660;
/** How long the buttons rest once a turn has passed: a second tap must not play for the next one, and a miss has to be read. */
const REST = { miss: 900, bank: 500 };
const PLACES = Array.from({ length: DICE }, (_, n) => n);
const diceIn = (mask: Mask): number[] => PLACES.filter((n) => isKept(mask, n));
const howMany = (n: number) => `${n} ${n === 1 ? 'die' : 'dice'}`;

/** Whether `what` has been there for `ms`: false from the moment it changes. */
function useSettled(what: string | number, ms: number): boolean {
  const [seen, setSeen] = useState(what);
  useEffect(() => {
    const timer = setTimeout(() => setSeen(what), ms);
    return () => clearTimeout(timer);
  }, [what]);
  return seen === what;
}
const tumbles = () => (still() ? 0 : TUMBLE);

/** The turns and misses to show. The state knows of a miss at once: while the dice tumble, all stands as before the throw. */
function useShown(game: State): Pick<State, 'turns' | 'misses'> & { landed: boolean } {
  const { turns, misses, fell } = game;
  const landed = useSettled(game.thrown, tumbles());
  if (landed || !fell) return { turns, misses, landed };
  const { seat, lost, fine } = fell;
  return {
    landed,
    turns: { ...turns, seat, pot: lost, done: false, scores: turns.scores.map((score, n) => (n === seat ? score + fine : score)) },
    // The third miss begins the count again.
    misses: misses.map((count, n) => (n === seat ? (count || 3) - 1 : count)),
  };
}

/** What scores in the throw, each with the dice it is made of. Single ones go together, and so do single fives. */
function scoring(game: State): { mask: Mask; faces: number[]; points: number }[] {
  let free = diceIn(looseOf(game));
  const out: { mask: Mask; faces: number[]; points: number; single: boolean }[] = [];
  for (const { faces, points } of scoringIn(game.o, free.map((n) => game.dice[n]!))) {
    let mask = 0;
    for (const face of faces) {
      const n = free.find((one) => game.dice[one] === face)!;
      free = free.filter((one) => one !== n);
      mask |= 1 << n;
    }
    const single = faces.length === 1;
    const same = single && out.find((one) => one.single && one.faces[0] === faces[0]);
    if (same) Object.assign(same, { mask: same.mask | mask, faces: [...same.faces, ...faces], points: same.points + points });
    else out.push({ mask, faces, points, single });
  }
  return out;
}

/**
 * What is chosen once `dice` are tapped. It always scores, or is nothing: a die
 * that scores only in its `group` brings the others along, and takes them away again.
 */
function tapped(can: Mask[], chosen: Mask, dice: Mask, group: Mask): Mask {
  const scores = (mask: Mask) => !mask || can.includes(mask);
  if ((chosen & dice) === dice) return [chosen & ~dice, chosen & ~group].find(scores) ?? 0;
  return [chosen | dice, chosen | group, group || dice].find(scores) ?? can.find((mask) => (mask & dice) === dice) ?? chosen;
}

function View({ game, seats, side, yourTurn, play, hint, table }: PlayProps<State, Move>) {
  const kit = useKit();
  const { o, dice, aside, live, fell, before } = game;
  const { turns, landed } = useShown(game);
  const rested = useSettled(`${game.thrown} ${live}`, (live || fell ? tumbles() : 0) + (live ? 0 : fell ? REST.miss : REST.bank));
  /** Your turn, and what came before it has been seen. */
  const ready = yourTurn && rested;
  const can = live ? keeps(game) : [];
  // With one thing to set aside, it is chosen already: once the dice lie still, or it would tell too soon.
  const [chosen, , choose] = useHold(table.n, ready && can.length === 1 ? can[0]! : 0);
  // A button that goes faint loses the keyboard's place: it goes on where the next choice is.
  const hand = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = document.activeElement;
    if (!ready || (at !== document.body && !at?.matches(':disabled'))) return;
    const next = game.live ? '.scoring button' : '.big.first:not(:disabled)';
    hand.current?.parentElement?.querySelector<HTMLElement>(next)?.focus();
  }, [ready, table.n]);
  useEffect(() => {
    if (hint && 'keep' in hint) choose(hint.keep);
  }, [hint]);
  const mine = seats.filter((one) => one.you).length === 1;
  const who = (n: number) => (seats[n]!.you && mine ? 'You' : seats[n]!.name);

  const loose = diceIn(looseOf(game));
  const groups = live ? scoring(game) : [];
  const tap = (die: Mask) => choose(tapped(can, chosen, die, groups.find(({ mask }) => mask & die)?.mask ?? 0));
  const held = yourTurn && live ? chosen : 0;
  const won = worthOf(game, held);
  const pot = turns.pot + won;
  const useful = can.reduce((all, one) => all | one, 0);
  /** From places among the six to places in the tray, which has only the loose dice. */
  const inTray = (mask: Mask): Mask => loose.reduce((all, n, k) => (isKept(mask, n) ? all | (1 << k) : all), 0);

  const least = leastOf(game, turns.seat);
  const mayBank = ready && won > 0 && pot >= least;
  const left = loose.length - diceIn(held).length;
  const offer = turns.done || (yourTurn && !ready) ? null : offerOf(game, turns.seat);
  const said = !game.thrown ? 'points to win'
    : !landed ? 'this turn'
    : live ? (pot < least ? `${inWords(least - pot)} more to bank` : 'this turn')
    : fell ? `${who(fell.seat)} missed${fell.lost ? ` and lost ${inWords(fell.lost)}` : ''}${fell.fine ? `. Three misses cost ${inWords(fell.fine)}` : ''}`
    : before ? `${who(before.seat)} banked ${inWords(before.points)}` : '';
  const large = !game.thrown ? inWords(o.target) : live || !landed ? inWords(pot) : before ? `+${inWords(before.points)}` : fell ? '0' : '';
  const last = turns.first >= 0 && !turns.done;
  const put = diceIn(aside).sort((a, b) => dice[a]! - dice[b]!);
  const allSix = yourTurn && won > 0 && left === 0;

  return (
    <DicePlay
      hand={
        <>
          {/* Why nothing happens: a die drawn faint looks as if it could be tapped. */}
          <div ref={hand} class="tapped" onClick={(event) => ready && live && (event.target as Element).closest('.die.dim') && kit.say('That die does not score in this roll')}>
            <Tray
              dice={game.thrown ? loose.map((n) => dice[n]!) : []} count={DICE} roll={game.thrown} held={inTray(held)} does="set aside"
              dim={inTray(live ? everyDie(DICE) & ~useful : everyDie(DICE))}
              empty={game.thrown ? 'Every die scored' : yourTurn ? 'Roll to begin' : ''}
              {...(yourTurn && live && { onTap: (k: number) => tap(1 << loose[k]!), can: (k: number) => ready && isKept(useful, loose[k]!) })}
            >
              <div key={game.thrown} class="scoring" role="group" aria-label="What scores">
                {groups.map(({ mask, faces, points }) => {
                  const inside = <><span class="faces">{faces.map((face, k) => <Part key={k} name={`die-${face}`} />)}</span><b>{inWords(points)}</b></>;
                  const on = (chosen & mask) === mask;
                  return yourTurn ? (
                    <button key={mask} type="button" data-can={ready || undefined} aria-pressed={on} aria-label={`${faces.join(' ')}, ${inWords(points)} points`} onClick={() => tap(mask)}>{inside}</button>
                  ) : <span key={mask} class="scores" role="img" aria-label={`${faces.join(' ')}, ${inWords(points)} points`}>{inside}</span>;
                })}
              </div>
            </Tray>
          </div>
          <Bar>
            {offer ? (
              <Big ready={ready} hint={!!hint && 'take' in hint} sub={`${inWords(offer.points)}, ${howMany(offer.dice)}`} onPress={() => void play({ take: true })}>Go on</Big>
            ) : (
              <Big ready={mayBank} hint={!!hint && 'keep' in hint && hint.bank} sub={mayBank ? `+${inWords(pot)}` : ready && live && least ? `from ${inWords(least)}` : ''} onPress={() => void play({ keep: held, bank: true })}>Bank</Big>
            )}
            {live || !ready ? (
              <Big main ready={ready && won > 0} hint={!!hint && 'keep' in hint && !hint.bank} sub={allSix ? 'all six again' : won ? howMany(left) : ready ? 'set dice aside first' : ''} onPress={() => void play({ keep: held, bank: false })}>Roll</Big>
            ) : (
              <Big main ready hint={!!hint && 'roll' in hint} sub={howMany(DICE)} onPress={() => void play({ roll: true })}>{offer ? 'Start anew' : 'Roll'}</Big>
            )}
          </Bar>
        </>
      }
    >
      <Track scores={turns.scores} target={o.target} seats={seats} side={side} turn={turns.done ? [] : [turns.seat]} pot={pot} words={inWords} />
      <div class="turn-so-far" data-fell={(landed && !live && !!fell) || undefined}>
        <p key={landed && fell ? `fell-${game.thrown}` : 'on'}>
          <b class="num">{large}</b>
          <span>{said}</span>
          {last && <small>{!seats[turns.seat]!.you ? 'The last turns' : `Your last turn: ${inWords(Math.max(...turns.scores))} to beat`}</small>}
        </p>
        <div class="aside" role="group" aria-label={put.length ? `Set aside: ${put.map((n) => dice[n]).join(' ')}` : 'Nothing set aside'}>
          {put.map((n) => <Part key={n} name={`die-${dice[n]}`} />)}
          {PLACES.slice(put.length).map((n) => <i key={`free-${n}`} />)}
        </div>
      </div>
    </DicePlay>
  );
}

/** The points stand on the track, but for many players on a phone: there is no room for it there, and they are told here. */
function Extra({ game, of }: PlayProps<State, Move> & { of: number }) {
  const shown = useShown(game);
  const misses = game.o.misses ? shown.misses[of]! : 0;
  const { scores } = shown.turns;
  return (
    <>
      {scores.length > 4 && <span class="points-here">{inWords(scores[of]!)}</span>}
      {misses > 0 && <span class="misses" role="img" aria-label={`${misses} ${misses === 1 ? 'miss' : 'misses'} in a row`}>{'✕'.repeat(misses)}</span>}
    </>
  );
}

export default defineView<State, Move>({
  View, Extra, hint: true, ends: 1700, points: (n) => `${inWords(n)} points`,
  status({ game, yourTurn, over, seat, moves }) {
    if (!yourTurn || over || seat === null) return null;
    if (!game.live) return offerOf(game, game.turns.seat) ? 'Go on with theirs, or roll all six' : 'Your turn: roll';
    return moves?.some((move) => 'keep' in move && move.bank) ? 'Set dice aside, then roll or bank' : 'Set dice aside, then roll the rest';
  },
});
