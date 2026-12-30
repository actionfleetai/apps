// Playing cards: one card, a hand, a pile. A card keeps its number all game,
// so it flies from wherever it was to wherever it is drawn next (fly.tsx).
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cardPart, cardWords, type Card as CardId } from '../rules/cards.ts';
import { Part } from './ui.tsx';

export interface CardProps {
  /** Which card, or null for one seen only from the back. */
  card: CardId | null;
  /** Its name for flights when it is a back: "stock-top". A face flies by its number. */
  name?: string;
  /** Its picture's name, for cards that are not of the usual pack. */
  part?: string;
  /** What it is called, for cards that are not of the usual pack. */
  label?: string;
  can?: boolean;
  picked?: boolean;
  dim?: boolean;
  onTap?(): void;
  /** The spot it comes from when it is first seen, and goes to when it is seen no more: "stock", "seat-2". */
  from?: string;
  gone?: string;
  turn?: number;
  class?: string;
  children?: ComponentChildren;
}
export function Card({ card, name, part, label, can, picked, dim, onTap, from, gone, turn, class: extra, children }: CardProps) {
  const face = card === null ? null : (part ?? cardPart(card));
  const said = label ?? (card === null ? 'a card, face down' : cardWords(card));
  const inner = (
    <>
      <Part name={face ?? 'back'} class="card-face" />
      {children}
    </>
  );
  const common = {
    class: `card${picked ? ' picked' : ''}${dim ? ' dim' : ''} ${extra ?? ''}`,
    'data-fly': card !== null ? `card-${card}` : name,
    'data-from': from,
    'data-gone': gone,
    'data-place': said,
    ...(turn && { style: { rotate: `${turn}deg` } }),
  };
  return onTap ? (
    <button type="button" {...common} data-can={can || undefined} aria-pressed={picked} aria-disabled={!can} aria-label={said} onClick={onTap}>
      {inner}
    </button>
  ) : (
    <div {...common} role="img" aria-label={said}>
      {inner}
    </div>
  );
}

export interface HandProps {
  cards: readonly (CardId | null)[];
  /** Which may be played now; the rest are dimmed while `can` allows any. */
  can?(card: CardId): boolean;
  picked?: readonly CardId[];
  onTap?(card: CardId): void;
  /** Where new cards come from. */
  from?: string;
  gone?: string;
  label?: string;
  part?(card: CardId): string;
  /** Most rows it may take when it does not fit in one. */
  rows?: number;
  /** A class for one card: `hinted` has a ring, others are the game's own. */
  mark?(card: CardId): string | undefined;
  /** Dim them all: it is your turn, and none can be played. */
  dim?: boolean;
  /** A card can also be thrown: pulled up and let go. */
  throws?: boolean;
  class?: string;
}
/** A hand, spread as wide as there is room. Too many cards for one row go into two. */
export function Hand({ cards, can, picked = [], onTap, from = 'stock', gone, label = 'Your cards', part, rows = 2, mark, dim = false, throws = false, class: extra }: HandProps) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ width: 0, card: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const card = el.querySelector<HTMLElement>('.card');
      const next = { width: el.clientWidth, card: card?.offsetWidth ?? 0 };
      setFit((now) => (now.width === next.width && now.card === next.card ? now : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [cards.length === 0]);
  // Less than this of each card shown, and its corner cannot be read.
  const least = fit.card * 0.36;
  const lines = fit.width && cards.length > 1 && (fit.width - fit.card) / (cards.length - 1) < least ? Math.min(rows, Math.ceil((least * (cards.length - 1) + fit.card) / fit.width)) : 1;
  const each = Math.ceil(cards.length / lines);
  // Whoever flies cards has noted places from before it knew how wide it is.
  useLayoutEffect(() => {
    if (fit.width) box.current!.dispatchEvent(new CustomEvent('placed', { bubbles: true }));
  }, [fit]);
  const held = useRef<{ card: CardId; y: number } | null>(null);
  const thrown = useRef(0);
  const throwing = throws && onTap && {
    onPointerDown: (event: PointerEvent) => {
      const name = (event.target as Element).closest<HTMLElement>('.card')?.dataset.fly;
      held.current = name ? { card: Number(name.slice('card-'.length)), y: event.clientY } : null;
    },
    onPointerUp: (event: PointerEvent) => {
      const one = held.current;
      held.current = null;
      if (!one || one.y - event.clientY < 30) return;
      thrown.current = event.timeStamp;
      onTap(one.card);
    },
    // Let go over the same card, a throw is a click too.
    onClickCapture: (event: MouseEvent) => void (event.timeStamp - thrown.current < 100 && event.stopPropagation()),
  };
  const some = !!can && cards.some((card) => card !== null && can(card));
  const step = each > 1 && fit.width ? Math.min(fit.card * 0.92, (fit.width - fit.card) / (each - 1)) : fit.card;
  return (
    <div class={`hand${throws ? ' throws' : ''} ${extra ?? ''}`} ref={box} role="group" aria-label={label} data-spot="hand" {...throwing}>
      {Array.from({ length: lines }, (_, line) => (
        <div class="hand-row" key={line} style={{ '--overlap': `${step - fit.card}px` }}>
          {cards.slice(line * each, (line + 1) * each).map((card, n) => (
            <Card
              key={card ?? `back-${line}-${n}`} card={card} from={from} gone={gone} dim={dim} {...(card !== null && mark && { class: mark(card) })}
              {...(card !== null && part && { part: part(card) })}
              {...(card !== null && onTap && { onTap: () => onTap(card), can: can?.(card) ?? true, dim: dim || (some && !can!(card)), picked: picked.includes(card) })}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export interface PileProps {
  /** How many are in it: it is drawn that thick. */
  count: number;
  /** The card on top, face up; left out for a pile face down. */
  top?: CardId | null;
  /** Its name, for cards that fly from it or to it. */
  spot: string;
  label: string;
  can?: boolean;
  onTap?(): void;
  part?: string;
  /** Shown when it is empty. */
  empty?: ComponentChildren;
  from?: string;
  /** Who draws from it now, as a spot, 'seat-2': the cards that leave its top fly there. For a pile face down. */
  gone?: string;
  /** Show how many there are. */
  counted?: boolean;
}
export function Pile({ count, top = null, spot, label, can, onTap, part, empty, from, gone, counted }: PileProps) {
  const deep = Math.min(4, Math.ceil(count / 8));
  const said = `${label}, ${count === 1 ? '1 card' : `${count} cards`}${top !== null ? `, ${cardWords(top)} on top` : ''}`;
  const inner = (
    <>
      {count === 0 && <span class="pile-empty">{empty}</span>}
      {count > 1 && Array.from({ length: deep }, (_, n) => <Part key={n} name="back" class="pile-under" style={{ translate: `${(deep - n) * 1.2}px ${(deep - n) * 1.6}px` }} />)}
      {gone !== undefined && top === null
        ? Array.from({ length: Math.min(5, count) }, (_, n) => count - n).reverse().map((n) => <Card key={n} card={null} name={`${spot}-${n}`} gone={gone} {...(part && { part })} />)
        : count > 0 && <Card key={top ?? 'back'} card={top} {...(part && { part })} {...(from && { from })} />}
      {counted && count > 0 && <b class="count">{count}</b>}
    </>
  );
  return onTap ? (
    <button type="button" class="pile" data-spot={spot} data-can={can || undefined} aria-disabled={!can} aria-label={said} data-place={label} onClick={onTap}>
      {inner}
    </button>
  ) : (
    <div class="pile" data-spot={spot} role="img" aria-label={said} data-place={label}>
      {inner}
    </div>
  );
}
