// What the games use of the client that the platform puts on the page, for the type checker alone.

/** One open stream. `state` is the rules applied to every line of it. */
export interface Stream<S = unknown> {
  readonly id: string;
  readonly type: string;
  readonly state: S | null;
  /** False until the host has answered; `missing` then says whether it exists. */
  readonly opened: boolean;
  readonly missing: boolean;
  /** Who is here. */
  readonly presence: { member: { id: string; name: string } }[];
  subscribe(listener: () => void): () => void;
  send(name: string, args?: unknown, create?: Create): Promise<Outcome>;
  close(): void;
}

export interface Outcome {
  ok: boolean;
  refusal: string;
  message: string;
}

export interface Create {
  type: string;
  parent: string;
}

/** A live list of streams, each with its summary. */
export interface List<T = unknown> {
  readonly items: { stream: string; summary: T }[];
  subscribe(listener: () => void): () => void;
  close(): void;
}

export interface Client {
  readonly connected: boolean;
  /** How far the host's clock is ahead of this device's, in milliseconds. */
  readonly clockOffset: number;
  open<S = unknown>(id: string): Stream<S>;
  watch<T = unknown>(type: string, parent?: string): List<T>;
  command(stream: string, name: string, args?: unknown, create?: Create): Promise<Outcome>;
}
