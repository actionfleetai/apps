// What dice games look like: a tray with the dice, the big buttons under it,
// a sheet of boxes, and how far everyone is. Each stands by itself.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Button, Dice, Part, useKit, type PlayProps } from '../../web/index.ts';
import { along, isKept, type Mask } from './rules.ts';

/**
 * The dice the player holds until the next roll: their own choice, so it lives
 * on the page. It starts from `kept` again whenever `n` (`table.n`) goes up.
 */
export function useHold(n: number, kept: Mask): [held: Mask, hold: (die: number) => void, set: (held: Mask) => void] {
  const [mine, setMine] = useState({ n, held: kept });
  const held = mine.n === n ? mine.held : kept;
  return [held, (die) => setMine({ n, held: held ^ (1 << die) }), (all) => setMine({ n, held: all })];
}

type Seats = PlayProps['seats'];

interface TrayProps {
  /** 0 for a die that is not rolled yet. */
  dice: readonly number[];
  /** How many dice to leave room for while there are none. */
  count?: number;
  /** Goes up with every roll of the game. */
  roll: number;
  held?: Mask;
  /** Tapping a die. Leave it out when the player can do nothing with them now. */
  onTap?(die: number): void;
  /** Which dice can be tapped; all of them, if left out. */
  can?(die: number): boolean;
  /** Dice drawn faint: from the turn before, or already used. */
  dim?: Mask;
  /** What tapping does, for those who listen: "keep". */
  does?: string;
  /** Words in the empty tray. */
  empty?: ComponentChildren;
  /** Under the dice: what they are worth, what just happened. */
  children?: ComponentChildren;
}
/** Where dice are rolled. They are as large as fit in one row, or two from seven dice on. */
export function Tray({ dice, count = 1, roll, held = 0, onTap, can, dim = 0, does = 'keep', empty, children }: TrayProps) {
  // The dice first hear what is held, and then that they roll: so another player's kept dice lie still too.
  const [rolled, setRolled] = useState(roll);
  useLayoutEffect(() => setRolled(roll), [roll]);
  const { skin } = useKit();
  const masks = (mask: Mask) => dice.map((_, n) => isKept(mask, n));
  const many = dice.length || count;
  return (
    <div class="tray" style={{ '--row': Math.max(3, many > 6 ? Math.ceil(many / 2) : many), '--rows': many > 6 ? 2 : 1 }}>
      {skin.parts.tray && <Part name="tray" class="tray-art" />}
      {/* Always there, also with no dice, so that the first roll tumbles as well. */}
      <Dice values={dice} roll={rolled} held={masks(held)} dim={masks(dim)} does={does} {...(onTap && { onTap })} {...(can && { can })} />
      {!dice.length && <p class="tray-empty">{empty}</p>}
      {children && <div class="tray-says">{children}</div>}
    </div>
  );
}

/** The row under the tray: one or two wide buttons near the thumb. */
export function Bar({ children }: { children: ComponentChildren }) {
  return <div class="dice-bar">{children}</div>;
}
/** The big Roll button, or any other in the row. `sub` is a second, smaller line. */
export function Big({ children, sub, main, ready, hint, onPress }: { children: ComponentChildren; sub?: ComponentChildren; main?: boolean; ready: boolean; hint?: boolean; onPress(): void }) {
  return (
    <Button class={`big${main ? ' first' : ''}${hint ? ' hinted' : ''}`} disabled={!ready} data-can={ready || undefined} onClick={onPress}>
      <span>
        {children}
        {sub && <small>{sub}</small>}
      </span>
    </Button>
  );
}

export interface Row {
  id: string;
  label: string;
  about: string;
  /** A small picture before the label: a part of the skin, such as `die-3`. */
  art?: string;
  /** Points by seat, or null while it is free. A line that adds up may say it in a few signs: "+50". */
  points: (number | string | null)[];
  /** What the dice would bring here now, for whoever is to play. */
  worth?: number | null;
  /** A line that adds up others: nothing to tap. */
  total?: boolean;
}
interface ScoreSheetProps {
  rows: Row[];
  seats: Seats;
  scores: readonly number[];
  /** The seat whose column is large. */
  side: number;
  /** Whose turn it is: `worth` is shown in their column. */
  turn: number;
  /** The free boxes that can be filled now. */
  can?: readonly string[];
  onPick?(id: string): void;
  /** The box filled last. */
  last?: { seat: number; id: string } | null;
  hint?: string | null;
  /** How many columns of boxes: two, or three when there are more than 16, if left out. */
  columns?: 1 | 2 | 3;
  /** How many rows stand in each column but the last: the same in all, if left out. */
  each?: number;
}
/**
 * A sheet of boxes for everyone. On a phone it shows one player at a time, or
 * two when there are two, and a tap on a name shows theirs; with more room, all of them.
 * A box that would bring nothing asks for a second tap.
 */
export function ScoreSheet({ rows, seats, scores, side, turn, can = [], onPick, last, hint, columns = rows.length > 16 ? 3 : 2, each = Math.ceil(rows.length / columns) }: ScoreSheetProps) {
  const [look, setLook] = useState(side);
  const [sure, setSure] = useState<string | null>(null);
  const yours = can.length > 0;
  const near = yours ? turn : side;
  const shown = seats[look] ? look : near;
  useEffect(() => setSure(null), [can.join()]);
  useEffect(() => setLook(near), [yours, near]);
  const name = (n: number) => (seats[n]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[n]!.name);
  // Where names stand close, "Player 1" and "Player 2" would both be cut to "Pla…".
  const short = (n: number) => name(n).replace(/^(\S)\S* (\d+)$/, '$1$2');
  const heads = (
    <div class="sheet-row sheet-heads" aria-hidden="true">
      <span class="sheet-label" />
      {seats.map((_, n) => <b key={n} class="sheet-cell" data-own={n === shown || undefined}>{short(n)}</b>)}
    </div>
  );
  const upTo = (k: number) => (k === columns ? rows.length : k * each);
  return (
    <div class="score-sheet" data-columns={columns} data-seats={seats.length} style={{ '--lines': Math.max(each, rows.length - upTo(columns - 1)) }}>
      {(seats.length > 2 || (seats.length > 1 && columns > 2)) && (
        <div class="sheet-names" role="group" aria-label="Whose sheet">
          {seats.map((_, n) => (
            <button key={n} type="button" aria-label={`${name(n)}, ${scores[n]} points`} aria-pressed={n === shown} onClick={() => setLook(n)}>
              <span>{seats.length > 4 ? short(n) : name(n)}</span> <b>{scores[n]}</b>
            </button>
          ))}
        </div>
      )}
      <div class="sheet-columns">
        {Array.from({ length: columns }, (_, k) => (
          <div key={k} class="sheet-column">
            {seats.length > 1 && heads}
            {rows.slice(upTo(k), upTo(k + 1)).map((row) => {
              // While looking at another sheet, a tap must not fill a box of one's own.
              const able = can.includes(row.id) && shown === turn;
              const cells = seats.map((_, n) => {
                const points = row.points[n] ?? null;
                const might = points === null && n === turn && row.worth !== null && row.worth !== undefined;
                return (
                  <span key={n} class={`sheet-cell${might ? ' might' : ''}${might && !row.worth ? ' none' : ''}`} data-own={n === shown || undefined} data-last={(last?.seat === n && last.id === row.id) || undefined}>
                    {points ?? (might ? (sure === row.id ? 'Sure?' : row.worth) : '')}
                  </span>
                );
              });
              const inside = <>{row.art && <Part name={row.art} class="sheet-art" />}<span class="sheet-label">{row.label}</span>{cells}</>;
              const cls = `sheet-row${row.total ? ' total' : ''}${hint === row.id ? ' hinted' : ''}`;
              return able ? (
                <button
                  key={row.id} type="button" class={cls} data-can data-sure={sure === row.id || undefined} title={row.about}
                  aria-label={`${row.label}: ${sure === row.id ? 'tap again to give it up for 0' : `${row.worth} ${row.worth === 1 ? 'point' : 'points'}`}. ${row.about}`}
                  onClick={() => (row.worth || sure === row.id ? onPick?.(row.id) : setSure(row.id))}
                >
                  {inside}
                </button>
              ) : (
                <div key={row.id} class={cls} title={row.about}>{inside}</div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** How far everyone is on the way to a target: a lane each. `piece` is a part of the skin for each seat, such as a painted pig; `ahead` puts it where banking now would, so that a lost turn sends it back. */
export function Track({ scores, target, seats, side, turn, pot = 0, piece, ahead, note, words = String }: { scores: readonly number[]; target: number; seats: Seats; side: number; turn: readonly number[]; pot?: number; piece?(seat: number): string; ahead?: boolean; note?(seat: number): ComponentChildren; words?(score: number): string }) {
  const far = (points: number) => `${along(points, target) / 10}%`;
  return (
    <ol class="track" data-many={scores.length > 4 || undefined}>
      {scores.map((score, n) => (
        <li key={n} data-on={turn.includes(n) || undefined} data-own={n === side || undefined}>
          <span class="track-name">{seats[n]!.you && seats.filter((one) => one.you).length === 1 ? 'You' : seats[n]!.name}</span>
          <span class="track-lane">
            {turn.includes(n) && pot > 0 && <i class="track-pot" style={{ width: far(score + pot) }} />}
            <i class="track-run" style={{ width: far(score) }} />
            {piece && <span class="track-piece" style={{ left: far(score + (ahead && turn.includes(n) ? pot : 0)) }}><Part name={piece(n)} /></span>}
          </span>
          <b class="num">{words(score)}</b>
          {note && <small class="track-note">{note(n)}</small>}
        </li>
      ))}
    </ol>
  );
}

/** The whole of a dice game: what is scored, and under it, near the thumb, the dice and the buttons. */
export function DicePlay({ children, hand }: { children: ComponentChildren; hand: ComponentChildren }) {
  return (
    <div class="dice-play">
      {children}
      <div class="dice-hand">{hand}</div>
    </div>
  );
}
