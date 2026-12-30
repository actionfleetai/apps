// A game's options: the parameters that make variants. Rules check them;
// the page draws them. A preset in game.json is only a set of these.
import { refuse, type Refusal } from '@actionfleet/rules';

export type Value = number | string | boolean;

export interface Option<T extends Value = Value> {
  label: string;
  /** One short line, shown under the label. */
  about: string;
  default: T;
  /** The values it may take, with what each is called. */
  choices: { value: T; label: string }[];
}
export type Specs = Record<string, Option<any>>;
export type Values<O extends Specs> = { [K in keyof O]: O[K] extends Option<infer T> ? T : never };

type Widen<T> = T extends number ? number : T extends boolean ? boolean : T;

/** One of a few values: `choice('Board', [[8, '8 × 8'], [10, '10 × 10']], 8)`. */
export function choice<const T extends Value>(label: string, choices: readonly (readonly [T, string])[], start: NoInfer<T>, about = ''): Option<Widen<T>> {
  return { label, about, default: start as Widen<T>, choices: choices.map(([value, name]) => ({ value: value as Widen<T>, label: name })) };
}
export function flag(label: string, start: boolean, about = ''): Option<boolean> {
  return { label, about, default: start, choices: [{ value: false, label: 'Off' }, { value: true, label: 'On' }] };
}
/** Every whole number from `min` to `max`, by `step`. */
export function range(label: string, min: number, max: number, start: number, about = '', step = 1): Option<number> {
  const choices = [];
  for (let value = min; value <= max; value += step) choices.push({ value, label: String(value) });
  return { label, about, default: start, choices };
}

export function defaults<O extends Specs>(specs: O): Values<O> {
  return Object.fromEntries(Object.entries(specs).map(([name, spec]) => [name, spec.default])) as Values<O>;
}

/** The options a table plays with: what was asked, and the default for the rest. */
export function settle<O extends Specs>(specs: O, asked: unknown): Values<O> | Refusal {
  const given = (asked ?? {}) as Record<string, Value>;
  if (typeof given !== 'object' || Array.isArray(given)) return refuse('options', 'Options are a list of names and values.');
  for (const name of Object.keys(given)) if (!Object.hasOwn(specs, name)) return refuse('options', `This game has no option "${name}".`);
  const out: Record<string, Value> = {};
  for (const [name, spec] of Object.entries(specs)) {
    const value = Object.hasOwn(given, name) ? given[name]! : spec.default;
    if (!spec.choices.some((one) => one.value === value)) return refuse('options', `${spec.label} cannot be ${String(value).slice(0, 40)}.`);
    out[name] = value;
  }
  return out as Values<O>;
}

export const isRefusal = (x: unknown): x is Refusal => typeof x === 'object' && x !== null && 'refuse' in x;
