// The page's own controls. They use the names of the Actionfleet design
// tokens (tokens.css) and nothing of the game's skin.
import type { ComponentChildren, JSX } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import { TableContext, useKit } from './context.ts';

type ButtonProps = Omit<JSX.IntrinsicElements['button'], 'ref'> & { kind?: 'main' | 'plain' | 'quiet'; icon?: string; wide?: boolean };
export function Button({ kind = 'plain', icon, wide, children, class: extra, ...rest }: ButtonProps) {
  return (
    <button type="button" class={`btn ${kind}${wide ? ' wide' : ''}${icon && !children ? ' only' : ''} ${extra ?? ''}`} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

const ICONS: Record<string, string> = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-3', more: 'M4 7h16M4 12h16M4 17h16', sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12', mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', help: 'M9 9a3 3 0 115 2c-1 .8-2 1.3-2 3M12 17.500h.01M12 22a10 10 0 100-20 10 10 0 000 20z', flag: 'M5 21V4h13l-3 4.500L18 13H5', hint: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.900c.6.5 1 1.3 1 2.100h5c0-.8.4-1.6 1-2.100A6 6 0 0012 3z',
  delete: 'M9 5h11a1.500 1.500 0 011.500 1.500v11A1.500 1.500 0 0120 19H9l-6.500-7zM12 9.500l5 5M17 9.500l-5 5', pause: 'M8 5v14M16 5v14', play: 'M7 4l13 8-13 8V4z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0', plus: 'M12 5v14M5 12h14', check: 'M5 12.500l5 5L19.5 7', half: 'M5 6l2.500-2v8M17.500 4L6.500 20M13.500 15.200c.3-1.400 1.300-2.200 2.600-2.200 1.400 0 2.400.9 2.400 2.100 0 1.900-4.700 3-5 5.400h5.200',
  again: 'M4 12a8 8 0 0114-5.300L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.300L4 15M4 20v-5h5', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.500a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', brush: 'M14.5 4.500l5 5L10 19c-1.5 1.5-4 2-6 1 1-1 .5-3 1.5-4.500l9-11z', trophy: 'M8 4h8v6a4 4 0 01-8 0V4zM8 6H4c0 3 1.5 5 4 5M16 6h4c0 3-1.5 5-4 5M12 14v4M8 20h8',
};
export function Icon({ name }: { name: string }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name] ?? ''} />
    </svg>
  );
}

/** One of a few: a row of choices with one on. */
export function Choice<T extends string | number | boolean>({ label, about, value, options, onChange }: { label: string; about?: string; value: T; options: readonly { value: T; label: string }[]; onChange(value: T): void }) {
  const many = options.length > 6 || options.reduce((sum, one) => sum + one.label.length + 3, 0) > 52;
  return (
    <div class="choice">
      <div class="choice-label">
        <span>{label}</span>
        {about && <small>{about}</small>}
      </div>
      {many ? (
        <select aria-label={label} value={String(value)} onChange={(event) => onChange(options[event.currentTarget.selectedIndex]!.value)}>
          {options.map((one) => (
            <option key={String(one.value)} value={String(one.value)}>
              {one.label}
            </option>
          ))}
        </select>
      ) : (
        <div class="segments" role="radiogroup" aria-label={label}>
          {options.map((one) => (
            <button key={String(one.value)} type="button" role="radio" aria-checked={one.value === value} onClick={() => onChange(one.value)}>
              {one.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What opens over the page: it slides up on a phone and stands in the middle on a wide screen. Escape and the back drop close it. `beside`: on a wide screen it leaves the board in sight. */
export function Sheet({ title, children, onClose, foot, beside }: { title: string; children: ComponentChildren; onClose(): void; foot?: ComponentChildren; beside?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close.current();
      }
      if (event.key !== 'Tab') return;
      const able = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled), select, input, a[href]')];
      const end = event.shiftKey ? able[0] : able.at(-1);
      if (document.activeElement === end) {
        event.preventDefault();
        (event.shiftKey ? able.at(-1) : able[0])?.focus();
      }
    };
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('keydown', key, true);
      before?.focus?.();
    };
  }, []);
  return (
    <div class="sheet-wrap" data-beside={beside || undefined} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header>
          <h2>{title}</h2>
          <Button kind="quiet" icon="close" aria-label="Close" onClick={onClose} />
        </header>
        <div class="sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}

/** A picture of the skin's, by its name in skin.json. Decoration, unless `label` says what it is. */
export function Part({ name, label, class: extra, style }: { name: string; label?: string; class?: string; style?: JSX.CSSProperties }) {
  const part = useKit().skin.parts[name];
  if (!part) return <span class={`part missing ${extra ?? ''}`} style={style} data-missing={name} role={label ? 'img' : undefined} aria-label={label} />;
  return <img class={`part ${extra ?? ''}`} style={style} src={part.url} alt={label ?? ''} draggable={false} data-part={name} />;
}

/** What a player took, for `Extra`: name the parts in the order they lie in, those that are the same together. */
export function Tray({ parts, label }: { parts: string[]; label: string }) {
  return (
    <span class="tray" role="img" aria-label={label}>
      {parts.map((part, n) => <i key={n} data-last={part !== parts[n + 1] || undefined}><Part name={part} /></i>)}
    </span>
  );
}

/** The last moves in a line, on a tall screen: a wide one lists them all. For games whose moves are written down. */
export function Lately() {
  const { log, n, seats } = useContext(TableContext)!;
  // Two take turns, and each pair of moves has one number, as in chess.
  const pairs = seats.length === 2;
  const first = Math.max(0, n - 5 - (pairs ? (n - 5) % 2 : 0));
  return (
    <ol class="lately" aria-label="The last moves" aria-hidden={!log.length}>
      {log.slice(Math.max(0, log.length - n + first)).map(({ text }, k) => (
        <li key={first + k}>
          {pairs && (first + k) % 2 === 0 && <i>{(first + k) / 2 + 1}.</i>}
          {text}
        </li>
      ))}
    </ol>
  );
}

/** "3:05", or "0:09.4" in the last ten seconds. `up`: time that has gone by, not what is left. */
export function clockText(ms: number, up = false): string {
  const left = Math.max(0, ms);
  if (left < 10_000 && !up) return `0:0${Math.floor(left / 1000)}.${Math.floor((left % 1000) / 100)}`;
  const s = up ? Math.floor(left / 1000) : Math.ceil(left / 1000);
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** "4 min 12 s". */
export function timeText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`;
}
