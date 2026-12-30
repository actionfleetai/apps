// What every part of the page can reach: the skin, the sounds, the settings.
import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { TableView } from '../rules/table.ts';
import type { Skin } from './skin.ts';

export interface Settings {
  skin: string;
  sound: boolean;
  /** Move things without motion. */
  still: boolean;
  look: 'auto' | 'light' | 'dark';
}
export interface Kit {
  skin: Skin;
  settings: Settings;
  set(change: Partial<Settings>): void;
  /** Play the sound of a kind of event, as for something only this player does. */
  sound(kind: string): void;
  /** Say something for a moment, where the table says whose turn it is. '' takes back what was said. */
  say(text: string): void;
}
export const KitContext = createContext<Kit>(null as unknown as Kit);
export const useKit = (): Kit => useContext(KitContext);

/** Draw again whenever `source` changes. */
export function useWatch(source: { watch(listener: () => void): () => void } | null): void {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => source?.watch(() => again(null as never)), [source]);
}
/** Draw again every `ms` while `on`. */
export function useTicker(ms: number, on: boolean): void {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => again(null as never), ms);
    return () => clearInterval(timer);
  }, [ms, on]);
}
/** Whether `on` has been so for `ms`: what lasts only a moment is not worth telling. */
export function useLate(on: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!on) return;
    const timer = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on && late;
}
/** Whether to move things: not when the player, or their device, asks for stillness. */
export const still = (): boolean => document.documentElement.dataset.motion === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What a view wants the status line to say; null for what the kit says. */
export const StatusContext = createContext<(text: string | null) => void>(() => {});
/** For a view: the line under the game, where it depends on what only the view knows, such as the cards picked so far. */
export function useStatus(text: string | null): void {
  const set = useContext(StatusContext);
  useLayoutEffect(() => {
    set(text);
    return () => set(null);
  }, [text]);
}
/**
 * For a view where fingers are faster than the way to the host, as when typing:
 * the page takes one move at a time, and here the others wait in line. The same
 * move twice in a row, before it has gone, is a slip of the finger.
 */
export function useQueue<M>(play: (move: M) => Promise<boolean>): (move: M) => void {
  const now = useRef(play);
  now.current = play;
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const last = useRef('');
  return (move) => {
    const same = JSON.stringify(move);
    if (last.current === same) return;
    last.current = same;
    line.current = line.current.then(() => now.current(move)).then(() => {
      if (last.current === same) last.current = '';
      // The next one goes once the page shows this one.
      return new Promise((done) => setTimeout(done));
    });
  };
}

/** The table on screen, for the parts that need it. */
export const TableContext = createContext<TableView | null>(null);
