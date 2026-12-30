// The platform on this page: who is playing, and the
// client for games online. Without it, as from a file or a local server, the
// game still plays on this device.
import type { Client } from './client.ts';

export interface Af {
  page: { app: string; track: string | null; version: number; platform: string };
  client: Client;
  member: { id: string; name: string } | null;
  dataPrefix: string;
  rules(runtime: unknown): void;
  onChange(listener: () => void): () => void;
  signIn(): void;
  overlay: {
    places(name: (x: number, y: number) => string | undefined): void;
    on(moment: 'pause' | 'resume', then: () => void): () => void;
  };
}

/** The platform, or null when this page runs without it. */
export async function platform(): Promise<Af | null> {
  const given = (window as unknown as { actionfleet?: { ready: Promise<Af> } }).actionfleet;
  if (!given) return null;
  try {
    return await given.ready;
  } catch {
    return null;
  }
}

/**
 * Keeps what this device saves for one Track, Ship or Version apart from the
 * others': they share an origin. So do all the games that tools/serve.mjs serves.
 */
export function savedUnder(af: Af | null): string {
  if (!af) return `classics-${location.pathname.split('/')[1]}:`;
  const track = af.page.track ?? /^\/(?:t|s|v)\/([^/]+)/.exec(location.pathname)?.[1];
  return !track || track === 'public' ? 'classics:' : `classics~${track}:`;
}

/** The names of this App's streams on this Track: `chess.table`, `chess~preview.table`. */
export const typeOn = (af: Af, type: string): string => `${af.page.app}${af.page.track && af.page.track !== 'public' ? `~${af.page.track}` : ''}.${type}`;

export function load<T>(key: string, otherwise: T): T {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : otherwise;
  } catch {
    return otherwise;
  }
}
/** Saves, or drops with null. A browser that keeps nothing still plays. */
export function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
