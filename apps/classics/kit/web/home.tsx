// The first screen: which game, which variant, with whom.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LEVELS, type TableView } from '../rules/table.ts';
import type { About } from '../rules/index.ts';
import { defaults, type Value } from '../rules/options.ts';
import { dayBoard } from '../rules/records.ts';
import { load, save, typeOn, type Af } from './af.ts';
import { useKit, useWatch } from './context.ts';
import type { GameInfo, Preset } from './info.ts';
import type { Rules } from './source.ts';
import type { Tallies } from './tally.ts';
import { Button, Choice, Part, Sheet, timeText } from './ui.tsx';
import type { GameView } from './view.ts';

export type Way = 'solo' | 'computer' | 'same' | 'online';
/** What `open` takes. */
export interface Opening {
  way: Way;
  args: Record<string, unknown>;
}
interface Setup {
  preset: string;
  /** Options changed by hand, when the preset is 'own'. */
  options: Record<string, Value>;
  clock: string;
  way: Way;
  level: number;
  seats: number;
  seat: 'random' | '0' | '1';
  listed: boolean;
}

const CLOCKS = [['', 'None'], ['60000+0', '1 min'], ['180000+2000', '3 min + 2 s'], ['300000+0', '5 min'], ['600000+5000', '10 min + 5 s'], ['1800000+0', '30 min']] as const;
export const today = (): string => new Date().toISOString().slice(0, 10);

export interface HomeProps {
  info: GameInfo;
  view: GameView;
  rules: Rules;
  first: About;
  af: Af | null;
  prefix: string;
  tallies: Tallies;
  /** A game on this device that is not over: what it is called. */
  going: string | null;
  /** The online table they last sat at. It may be over by now. */
  seat: { id: string; name: string } | null;
  onResume(): void;
  onOpen(opening: Opening): void;
  onJoin(id: string): void;
  onSettings(): void;
  onHelp(): void;
}

export function Home({ info, view, rules, first, af, prefix, tallies, going, seat, onResume, onOpen, onJoin, onSettings, onHelp }: HomeProps) {
  const [setup, setSetup] = useState<Setup>(() => ({
    preset: info.presets[0]!.id, options: {}, clock: '', way: first.alone ? 'solo' : 'computer', level: 1, seats: 0, seat: '0', listed: true, ...load<Partial<Setup>>(`${prefix}setup`, {}),
  }));
  const change = (some: Partial<Setup>) => setSetup((now) => ({ ...now, ...some }));
  useEffect(() => save(`${prefix}setup`, setup), [setup]);
  const [own, setOwn] = useState(false);
  useWatch(tallies);

  const preset: Preset = info.presets.find((one) => one.id === setup.preset) ?? (setup.preset === 'own' ? { id: 'own', name: 'Your own', about: 'Your own rules.', options: setup.options } : info.presets[0]!);
  const options = useMemo(() => ({ ...defaults(first.specs), ...preset.options }) as Record<string, Value>, [preset.id, setup.options]);
  const [about, setAbout] = useState(first);
  useEffect(() => {
    let on = true;
    void rules.about(options, setup.seats).then((said) => on && setAbout(said));
    return () => void (on = false);
  }, [options, setup.seats]);

  const [least, most] = about.seats;
  const puzzle = 'way' in first.specs;
  const ways: { value: Way; label: string }[] = [
    ...(about.alone ? [{ value: 'solo' as const, label: 'Solo' }] : []),
    ...(most > 1 ? [{ value: 'computer' as const, label: puzzle ? 'Race' : 'Computer' }] : []),
    ...(most > 1 && !puzzle ? [{ value: 'same' as const, label: 'One device' }] : []),
    ...(most > 1 ? [{ value: 'online' as const, label: 'Online' }] : []),
  ];
  const way = ways.some((one) => one.value === setup.way) ? setup.way : ways[0]!.value;
  const low = Math.max(least, way === 'solo' ? 1 : 2);
  const seats = way === 'solo' ? 1 : Math.max(low, Math.min(most, setup.seats || preset.seats || Math.min(most, Math.max(least, 2))));
  const clock = setup.preset === 'own' ? CLOCKS.find(([value]) => value === setup.clock && value) : null;
  const time = clock ? { base: Number(clock[0].split('+')[0]), plus: Number(clock[0].split('+')[1]) } : (preset.clock ?? null);

  const open = () => {
    const args: Record<string, unknown> = { name: preset.name, options, seats, clock: about.clock ? time : null };
    if (way === 'computer') args.bots = setup.level;
    if (way === 'same') args.same = true;
    else if (seats > 1) args.seat = setup.seat === 'random' ? 'random' : Math.min(seats - 1, Number(setup.seat));
    if (way === 'online') args.listed = setup.listed;
    onOpen({ way, args });
  };
  const tally = tallies.state.tallies[preset.id];
  const day = today();
  // The variant chosen last time may be far along the row.
  const chips = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const on = chips.current!.querySelector<HTMLElement>('[aria-checked="true"]');
    if (on) chips.current!.scrollLeft = on.offsetLeft - (chips.current!.clientWidth - on.offsetWidth) / 2;
  }, []);

  return (
    <div class="home">
      <Cover />
      <div class="home-body">
        <header>
          <h1>{info.title}</h1>
          <p>{info.about}</p>
        </header>

        {af && seat && <BackToTable af={af} id={seat.id} name={seat.name} onJoin={onJoin} />}
        {going && <Button class="resume" wide data-can icon="play" onClick={onResume}>Go on with {going}</Button>}

        <section aria-label="Variants">
          <div class="chips" role="radiogroup" aria-label="Variants" ref={chips}>
            {info.presets.map((one) => (
              <button key={one.id} type="button" role="radio" aria-checked={one.id === preset.id} onClick={() => change({ preset: one.id, seats: 0 })}>
                {one.name}
              </button>
            ))}
            {Object.keys(first.specs).some((name) => name !== 'way') && (
              <button
                type="button" role="radio" aria-checked={preset.id === 'own'}
                onClick={() => {
                  if (preset.id !== 'own') change({ preset: 'own', options, clock: CLOCKS.find(([value]) => preset.clock && value === `${preset.clock.base}+${preset.clock.plus}`)?.[0] ?? '' });
                  setOwn(true);
                }}
              >
                Your own…
              </button>
            )}
          </div>
          <p class="chip-about">{preset.about}</p>
        </section>

        <section class="setup" aria-label="How to play it">
          {ways.length > 1 && <Choice label="Play" value={way} options={ways} onChange={(value) => change({ way: value })} />}
          {way === 'online' && puzzle && <Choice label="Board" value={options.way as string} options={first.specs.way!.choices as { value: string; label: string }[]} onChange={(value) => change({ preset: 'own', options: { ...options, way: value } })} />}
          {way === 'computer' && <Choice label="Level" value={setup.level} options={LEVELS.map((label, n) => ({ value: n + 1, label }))} onChange={(level) => change({ level })} />}
          {way !== 'solo' && most > low && <Choice label="Players" value={seats} options={Array.from({ length: most - low + 1 }, (_, n) => ({ value: low + n, label: String(low + n) }))} onChange={(value) => change({ seats: value })} />}
          {(way === 'computer' || way === 'online') && seats === 2 && !puzzle && !about.hidden && (
            <Choice label="You are" value={setup.seat} options={[{ value: '0', label: view.sides?.[0] ?? 'First' }, { value: '1', label: view.sides?.[1] ?? 'Second' }, { value: 'random', label: 'Either' }]} onChange={(seat) => change({ seat })} />
          )}
          {way === 'online' && <Choice label="Who may join" value={setup.listed} options={[{ value: true, label: 'Anyone' }, { value: false, label: 'With the link' }]} onChange={(listed) => change({ listed })} />}
          {about.wrong && <p class="wrong">{about.wrong}</p>}
          <Button class="play-now" kind="main" wide data-can disabled={!!about.wrong} onClick={way === 'online' && af && !af.member ? () => af.signIn() : open}>
            {way === 'online' ? (af && !af.member ? 'Sign in to play online' : 'Open a table') : 'Play'}
          </Button>
          {way === 'online' && !af && <p class="chip-about">Playing online needs Actionfleet. This page runs without it.</p>}
        </section>

        {first.daily && (
          <section class="card-box today">
            <div>
              <h2>Puzzle of the day</h2>
              <p>{tallies.state.days[day] !== undefined ? `${first.daily!.best === 'highest' ? 'Finished' : 'Solved'} in ${timeText(tallies.state.days[day]!)}` : new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</p>
            </div>
            <Button onClick={() => onOpen({ way: 'solo', args: { name: 'Puzzle of the day', options: { ...defaults(first.specs), ...(first.daily!.options as object) }, seats: 1, day } })}>{tallies.state.days[day] !== undefined ? 'Look again' : 'Play today’s'}</Button>
          </section>
        )}
        {first.daily && af && <DayBoard af={af} id={dayBoard(day, first.daily)} best={first.daily.best} points={view.points} />}
        {af && most > 1 && <OpenTables af={af} own={seat?.id} onJoin={onJoin} />}

        <section class="card-box">
          <h2>How to play</h2>
          <ol class="how">
            {info.how.slice(0, 3).map((step) => (
              <li key={step.title}>
                <b>{step.title}</b> {step.text}
              </li>
            ))}
          </ol>
          {info.how.length > 3 && <Button kind="quiet" onClick={onHelp}>All the rules</Button>}
        </section>

        {tally && (
          <section class="card-box">
            <h2>Your {preset.name} so far</h2>
            <dl class="numbers">
              <div><dt>Played</dt><dd>{tally.played}</dd></div>
              <div><dt>Won</dt><dd>{tally.won}</dd></div>
              <div><dt>Best run</dt><dd>{tally.bestRow}</dd></div>
              {tally.best !== null && <div><dt>Best score</dt><dd>{view.points?.(tally.best) ?? tally.best}</dd></div>}
              {first.alone && tally.fastest > 0 && <div><dt>Fastest</dt><dd>{timeText(tally.fastest)}</dd></div>}
            </dl>
          </section>
        )}

        <footer class="home-foot">
          <Button kind="quiet" icon="brush" onClick={onSettings}>Look and sound</Button>
          <a class="btn quiet" href={`${location.pathname}?lab`}>Its parts, to remix</a>
        </footer>
      </div>

      {own && (
        <Sheet title="Your own rules" onClose={() => setOwn(false)} foot={<Button kind="main" wide disabled={!!about.wrong} onClick={() => setOwn(false)}>Done</Button>}>
          {Object.entries(first.specs).filter(([name]) => name !== 'way').map(([name, spec]) => (
            <Choice key={name} label={spec.label} about={spec.about} value={options[name]!} options={spec.choices} onChange={(value) => change({ preset: 'own', options: { ...options, [name]: value } })} />
          ))}
          {first.clock && <Choice label="Clock" about="Time for each player, and what each move adds." value={setup.clock} options={CLOCKS.map(([value, label]) => ({ value: value as string, label }))} onChange={(value) => change({ clock: value })} />}
          {about.wrong && <p class="wrong">{about.wrong}</p>}
        </Sheet>
      )}
    </div>
  );
}

interface Summary {
  phase: string;
  name: string;
  seats: number;
  taken: number;
  listed: boolean;
  by: string;
}
/** The game's picture; until it has one, a few of the skin's parts. */
function Cover() {
  const { skin } = useKit();
  const [drawn, setDrawn] = useState(true);
  return (
    <div class="cover">
      {drawn ? <img src="art/cover.webp" alt="" onError={() => setDrawn(false)} /> : <div class="cover-parts" style={{ background: skin.colors.table }}>{skin.show.map((name) => <Part key={name} name={name} />)}</div>}
    </div>
  );
}

/** Back to an online game that was left open: a closed page loses nothing. */
function BackToTable({ af, id, name, onJoin }: { af: Af; id: string; name: string; onJoin(id: string): void }) {
  const [table, setTable] = useState<TableView | null>(null);
  useEffect(() => {
    const stream = af.client.open<TableView>(`${typeOn(af, 'table')}/${id}`);
    const read = () => setTable(stream.state);
    const stop = stream.subscribe(read);
    read();
    return () => {
      stop();
      stream.close();
    };
  }, [id]);
  if (!table || (table.phase !== 'seating' && table.phase !== 'play') || !table.seats.some((one) => one.you)) return null;
  return (
    <Button class="resume" wide data-can icon="play" onClick={() => onJoin(id)}>
      {table.phase === 'seating' ? `Waiting for players: ${name}` : `${table.yourTurn ? 'Your turn' : 'Go on'}: ${name}, online`}
    </Button>
  );
}

/** Tables that anyone may join. Your own is above. */
function OpenTables({ af, own, onJoin }: { af: Af; own: string | undefined; onJoin(id: string): void }) {
  const [tables, setTables] = useState<{ id: string; is: Summary }[]>([]);
  useEffect(() => {
    const type = typeOn(af, 'table');
    const list = af.client.watch<Summary>(type, `app/${af.page.app}`);
    const read = () => setTables(list.items.filter((one) => one.summary?.listed && one.stream !== `${type}/${own}`).slice(0, 8).map((one) => ({ id: one.stream.slice(type.length + 1), is: one.summary })));
    const stop = list.subscribe(read);
    read();
    return () => {
      stop();
      list.close();
    };
  }, []);
  if (!tables.length) return null;
  return (
    <section class="card-box">
      <h2>Open tables</h2>
      <ul class="rows">
        {tables.map(({ id, is }) => (
          <li key={id}>
            <span>
              <b>{is.by || 'Someone'}</b> <small>{is.name}{is.seats > 2 && `, ${is.taken} of ${is.seats} here`}</small>
            </span>
            <Button onClick={() => onJoin(id)}>Join</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DayBoard({ af, id, best, points = String }: { af: Af; id: string; best: 'fastest' | 'highest' | 'lowest'; points?: GameView['points'] }) {
  const [rows, setRows] = useState<{ who: string; name: string; ms: number; score: number }[]>([]);
  useEffect(() => {
    const stream = af.client.open<{ rows: typeof rows }>(`${typeOn(af, 'board')}/${id}`);
    const read = () => setRows(stream.state?.rows ?? []);
    const stop = stream.subscribe(read);
    read();
    return () => {
      stop();
      stream.close();
    };
  }, [id]);
  if (!rows.length) return null;
  return (
    <section class="card-box">
      <h2>Today’s best</h2>
      <ol class="rows">
        {rows.slice(0, 5).map((row, n) => (
          <li key={row.who}>
            <span>{n + 1}. <b>{row.who === af.member?.id ? 'You' : row.name}</b></span>
            <span class="num">{best === 'fastest' ? timeText(row.ms) : points(row.score)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
