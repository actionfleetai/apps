// Dice. The skin has a picture of each face, `die-1` to `die-6`, and may have
// `die-blank` for one that is not rolled yet.
import { useEffect, useRef, useState } from 'preact/hooks';
import { still, useKit } from './context.ts';
import { Part } from './ui.tsx';

export interface DiceProps {
  values: readonly number[];
  /** Goes up with every roll: the dice tumble when it changes. */
  roll: number;
  /** Dice that stay on the table while the others roll. */
  held?: readonly boolean[];
  can?(n: number): boolean;
  onTap?(n: number): void;
  /** The picture of a face. `die-<value>`, if left out. */
  part?(value: number, n: number): string;
  /** What tapping one does: "keep". */
  does?: string;
  label?: string;
  /** Dice already used, drawn faint. */
  dim?: readonly boolean[];
}
export function Dice({ values, roll, held = [], can, onTap, part = (value) => `die-${value}`, does = 'keep', label = 'Dice', dim = [] }: DiceProps) {
  const { skin } = useKit();
  const unrolled = 'die-blank' in skin.parts ? <Part name="die-blank" /> : <Part name="die-1" class="blank" />;
  const [tumbling, setTumbling] = useState(false);
  const last = useRef(roll);
  const kept = useRef(held);
  if (roll === last.current) kept.current = held;
  useEffect(() => {
    if (roll === last.current) return;
    last.current = roll;
    if (still()) return;
    setTumbling(true);
    const timer = setTimeout(() => {
      setTumbling(false);
      kept.current = held;
    }, 620);
    return () => clearTimeout(timer);
  }, [roll]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!tumbling) return;
    const timer = setInterval(() => setFrame((n) => n + 1), 70);
    return () => clearInterval(timer);
  }, [tumbling]);
  const most = Math.max(6, ...values);
  return (
    <div class={`dice${tumbling ? ' tumbling' : ''}`} role="group" aria-label={label} aria-live="polite">
      {values.map((value, n) => {
        const loose = tumbling && !kept.current[n];
        // While it tumbles, any face will do.
        const shown = loose ? ((frame * 5 + n * 3 + value) % most) + 1 : value;
        const cls = `die${held[n] ? ' held' : ''}${loose ? ' loose' : ''}${dim[n] ? ' dim' : ''}`;
        const face = value ? <Part name={part(shown, n)} /> : unrolled;
        const able = (can?.(n) ?? true) && !tumbling && value > 0;
        return onTap ? (
          <button key={n} type="button" class={cls} style={{ '--n': n }} data-can={able || undefined} aria-pressed={!!held[n]} aria-disabled={!able} aria-label={`${value || 'not rolled'}${held[n] ? ', kept' : ''}: ${does}`} data-place={`Die ${n + 1}`} onClick={() => able && onTap(n)}>
            {face}
          </button>
        ) : (
          <div key={n} class={cls} style={{ '--n': n }} role="img" aria-label={String(value || 'not rolled')}>
            {face}
          </div>
        );
      })}
    </div>
  );
}
