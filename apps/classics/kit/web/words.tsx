// Letters: a tile, and a keyboard that both the screen and the real one work.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './ui.tsx';

export interface TileProps {
  letter: string;
  /** A class of the game's own, such as `right`, `near`, `none`: `.tile.right`. */
  state?: string;
  value?: number;
  picked?: boolean;
  can?: boolean;
  onTap?(): void;
  /** Its name for flights. */
  name?: string;
  from?: string;
  label?: string;
  children?: ComponentChildren;
}
/** One letter on a tile, in the skin's colours `tile` and `tile-ink`. */
export function Tile({ letter, state = '', value, picked, can, onTap, name, from, label, children }: TileProps) {
  const common = { class: `tile ${state}${picked ? ' picked' : ''}`, 'data-fly': name, 'data-from': from };
  const inner = (
    <>
      <span>{letter}</span>
      {value !== undefined && <small>{value}</small>}
      {children}
    </>
  );
  const said = label ?? (letter ? `${letter}${state ? `, ${state}` : ''}` : 'empty');
  return onTap ? (
    <button type="button" {...common} data-can={can || undefined} aria-disabled={!can} aria-pressed={picked} aria-label={said} onClick={onTap}>
      {inner}
    </button>
  ) : (
    <div {...common} role="img" aria-label={said}>
      {inner}
    </div>
  );
}

export interface KeyboardProps {
  /** 'a' to 'z', 'Enter' or 'Backspace'. */
  onKey(key: string): void;
  /** What is known of a letter: a class for its key, which those who listen hear too, unless `say` has better words. */
  mark?(letter: string): string | { class: string; say: string } | undefined;
  /** Letters that cannot be used now. */
  off?(letter: string): boolean;
  enter?: string | false;
  back?: boolean;
  disabled?: boolean;
}
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export function Keyboard({ onKey, mark, off, enter = 'Enter', back = true, disabled = false }: KeyboardProps) {
  const call = useRef(onKey);
  call.current = onKey;
  useEffect(() => {
    if (disabled) return;
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('.sheet')) return;
      const at = event.target as HTMLElement;
      if (at.matches?.('input, textarea, select')) return;
      // Enter works the button that was reached with Tab.
      if (event.key === 'Enter' && at.matches?.('button:focus-visible:not(.key)')) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (/^[a-z]$/.test(key) || (key === 'Enter' && enter) || (key === 'Backspace' && back)) {
        event.preventDefault();
        call.current(key);
      }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [disabled, enter, back]);
  return (
    <div class="keyboard" role="group" aria-label="Keyboard">
      {ROWS.map((row, n) => (
        <div key={row}>
          {n === 2 && enter && (
            <button type="button" class="key long" data-can={!disabled || undefined} disabled={disabled} onClick={() => onKey('Enter')}>
              {enter}
            </button>
          )}
          {[...row].map((letter) => {
            const about = mark?.(letter);
            const known = typeof about === 'object' ? about.class : about;
            const said = typeof about === 'object' ? about.say : about;
            const none = disabled || off?.(letter);
            return (
              <button key={letter} type="button" class={`key ${known ?? ''}`} data-can={!none || undefined} disabled={none} aria-label={`${letter}${said ? `, ${said}` : ''}`} onClick={() => onKey(letter)}>
                {letter}
              </button>
            );
          })}
          {n === 2 && back && (
            <button type="button" class="key long" data-can={!disabled || undefined} disabled={disabled} aria-label="Backspace" onClick={() => onKey('Backspace')}>
              <Icon name="delete" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
