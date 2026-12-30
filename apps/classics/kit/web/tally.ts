// A Member's own record, kept on the host and on their devices; a guest's is
// kept on this device alone. The rules are the same (rules/records.ts).
import { createRuntime, type Runtime } from '@actionfleet/rules';
import type { Stream } from './client.ts';
import { board, me, type Me } from '../rules/records.ts';
import { typeOn, load, save, type Af } from './af.ts';

export const ownRules = (): Runtime => createRuntime([me, board]);
const fresh = (): Me => ({ tallies: {}, days: {}, seen: [] });

export class Tallies {
  private af: Af | null;
  private key: string;
  private guest: Me;
  private stream: Stream<Me> | null = null;
  private listeners = new Set<() => void>();
  private stop: (() => void) | null = null;

  constructor(af: Af | null, prefix: string) {
    this.af = af;
    this.key = `${prefix}me`;
    this.guest = load(this.key, fresh());
    this.follow();
    af?.onChange(() => this.follow());
  }
  /** The Member may sign in, or change, while the page is open. */
  private follow(): void {
    const id = this.af?.member ? `${typeOn(this.af, 'me')}/${this.af.member.id}` : null;
    if ((this.stream?.id ?? null) === id) return;
    this.stop?.();
    this.stream?.close();
    this.stream = id ? this.af!.client.open<Me>(id) : null;
    this.stop = this.stream?.subscribe(() => this.changed()) ?? null;
    this.changed();
  }
  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
  get state(): Me {
    return this.stream ? (this.stream.state ?? fresh()) : this.guest;
  }
  count(args: { game: string; variant: string; result: 'won' | 'lost' | 'drawn'; ms?: number; score?: number; lower?: boolean; day?: string }): void {
    if (this.state.seen.includes(args.game)) return;
    if (this.stream && this.af) {
      void this.stream.send('count', args, { type: this.stream.type, parent: `app/${this.af.page.app}` });
      return;
    }
    me.commands.count!(this.guest as never, args as never, null as never);
    save(this.key, this.guest);
    this.changed();
  }
  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
