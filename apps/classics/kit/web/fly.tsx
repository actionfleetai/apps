// Things that fly: anything with `data-fly="<name>"` goes smoothly to where
// the next drawing puts it, and turns up from, or goes off to, a place marked
// `data-spot="<name>"`: a pile, a player.
//
//   <div data-fly="card-12" data-from="stock" data-gone="seat-2">
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { still } from './context.ts';

interface Was {
  box: DOMRect;
  el: HTMLElement;
}
/** The nearest screen around holds every spot: seats are outside the game's own part of the page. */
const spotIn = (root: HTMLElement, name: string | undefined): DOMRect | null =>
  name ? ((root.closest('.table') ?? root).querySelector(`[data-spot="${CSS.escape(name)}"]`)?.getBoundingClientRect() ?? null) : null;

export function Fly({ children, class: extra }: { children: ComponentChildren; class?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const was = useRef<Map<string, Was> | null>(null);
  const size = useRef('');
  // What it holds has found its places only now, in the same drawing: a hand
  // that has measured itself. They count from here, and nothing flies for it.
  useLayoutEffect(() => {
    const again = () => {
      for (const [name, one] of was.current ?? []) {
        const flights = one.el.getAnimations().filter((flight) => flight.id === 'fly').map((flight) => ({ flight, at: flight.currentTime }));
        for (const { flight } of flights) flight.currentTime = flight.effect!.getComputedTiming().endTime!;
        was.current!.set(name, { ...one, box: one.el.getBoundingClientRect() });
        for (const { flight, at } of flights) flight.currentTime = at;
      }
    };
    const box = root.current!;
    box.addEventListener('placed', again);
    return () => box.removeEventListener('placed', again);
  }, []);
  useLayoutEffect(() => {
    const box = root.current!;
    const now = new Map<string, Was>();
    const around = box.getBoundingClientRect();
    const shape = `${around.width}x${around.height}`;
    // A turned phone moves everything. That is not a move of the game's.
    const quiet = still() || was.current === null || shape !== size.current;
    size.current = shape;
    const before = was.current ?? new Map<string, Was>();
    let n = 0;
    for (const el of box.querySelectorAll<HTMLElement>('[data-fly]')) {
      // Where it is going, not where a flight has got it to.
      for (const flight of el.getAnimations()) if (flight.id === 'fly') flight.cancel();
      const to = el.getBoundingClientRect();
      const name = el.dataset.fly!;
      now.set(name, { box: to, el });
      if (quiet || !to.width) continue;
      const from = before.get(name)?.box ?? spotIn(box, el.dataset.from);
      if (!from || !from.width) continue;
      const isNew = !before.has(name);
      const dx = from.left + from.width / 2 - to.left - to.width / 2;
      const dy = from.top + from.height / 2 - to.top - to.height / 2;
      if (Math.abs(dx) + Math.abs(dy) < 2) continue;
      const grown = isNew ? 0.7 : Math.max(0.3, Math.min(3, from.width / to.width));
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) scale(${grown})`, zIndex: 50 }, { transform: 'none', zIndex: 50 }],
        { id: 'fly', duration: Math.min(460, 220 + Math.hypot(dx, dy) * 0.35), delay: isNew ? n++ * 45 : 0, easing: 'cubic-bezier(.25,.1,.2,1)', fill: 'backwards' },
      );
    }
    if (!quiet) {
      let away = 0;
      for (const [name, one] of before) {
        if (now.has(name) || one.el.isConnected) continue;
        const to = spotIn(box, one.el.dataset.gone);
        if (!to) continue;
        const ghost = one.el.cloneNode(true) as HTMLElement;
        for (const each of ['data-fly', 'data-can', 'data-gone']) ghost.removeAttribute(each);
        ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, { position: 'fixed', left: `${one.box.left}px`, top: `${one.box.top}px`, width: `${one.box.width}px`, height: `${one.box.height}px`, margin: '0', zIndex: '60', pointerEvents: 'none' });
        box.append(ghost);
        const dx = to.left + to.width / 2 - one.box.left - one.box.width / 2;
        const dy = to.top + to.height / 2 - one.box.top - one.box.height / 2;
        const off = () => ghost.remove();
        ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.35)`, opacity: 0.2 }], { duration: 380, delay: away++ * 70, easing: 'cubic-bezier(.5,0,.7,.6)', fill: 'both' }).finished.then(off, off);
      }
    }
    was.current = now;
  });
  return (
    <div class={`fly ${extra ?? ''}`} ref={root}>
      {children}
    </div>
  );
}
