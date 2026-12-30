// Puts a game on the page: `mount(view)` is all its app.js does.
import { Component, render, type ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { About } from '../rules/index.ts';
import { load, platform, save, savedUnder, typeOn, type Af } from './af.ts';
import { KitContext, type Kit, type Settings } from './context.ts';
import { Home, type Opening } from './home.tsx';
import type { GameInfo } from './info.ts';
import { Lab } from './lab.tsx';
import { TableScreen } from './play.tsx';
import { loadSkin, paint, preload, type Skin } from './skin.ts';
import { play as playSound, setVolume } from './sound.ts';
import { HereTable, OnlineTable, Rules, type Source } from './source.ts';
import { ownRules, Tallies } from './tally.ts';
import { Button, Choice, Sheet } from './ui.tsx';
import type { GameView } from './view.ts';

interface Start {
  info: GameInfo;
  view: GameView;
  rules: Rules;
  first: About;
  skin: Skin;
  af: Af | null;
}
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join('');
/** The table in this page's address, or null. */
const tableIn = (search: string): string | null => /^[a-z0-9-]{4,60}$/.exec(new URLSearchParams(search).get('t') ?? '')?.[0] ?? null;

function App({ info, view, rules, first, skin: startSkin, af }: Start) {
  const prefix = savedUnder(af);
  const here = `${prefix}table`;
  /** The online table this player last sat at: its id, and what it is called. */
  const away = `${prefix}online`;
  const tallies = useMemo(() => new Tallies(af, prefix), []);
  const [, seen] = useState(0);
  const [settings, setSettings] = useState<Settings>(() => ({ skin: startSkin.id, sound: true, still: false, look: 'auto', ...load<Partial<Settings>>(`${prefix}settings`, {}) }));
  const [skin, setSkin] = useState(startSkin);
  const [toast, setToast] = useState<{ text: string; n: number; place: Record<string, string> } | null>(null);
  const lastPlace = useRef<Record<string, string>>({});
  const [sheet, setSheet] = useState<'settings' | 'help' | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [lab, setLab] = useState(() => new URLSearchParams(location.search).has('lab'));
  const [about, setAbout] = useState(first);

  // At a table it lies on the line that says whose turn it is, and not on the
  // title or the board. Elsewhere, and over a sheet, it is at the top.
  const say = useCallback((text: string) => {
    const line = document.querySelector('.sheet') ? null : document.querySelector('.status')?.getBoundingClientRect();
    const place = line && { left: `${line.left + line.width / 2}px`, bottom: `${innerHeight - line.bottom - 6}px`, top: 'auto', maxWidth: `${line.width}px` };
    setToast((now) => (text ? { text, n: (now?.n ?? 0) + 1, place: place ?? {} } : null));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => af?.onChange(() => seen((n) => n + 1)), []);
  useEffect(() => {
    save(`${prefix}settings`, settings);
    setVolume(settings.sound ? 1 : 0);
    const root = document.documentElement;
    root.dataset.motion = settings.still ? 'still' : '';
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const look = () => void (root.dataset.theme = settings.look === 'light' || (settings.look === 'auto' && !dark.matches) ? 'light' : 'graphite');
    look();
    dark.addEventListener('change', look);
    return () => dark.removeEventListener('change', look);
  }, [settings]);
  useEffect(() => {
    paint(skin, document.documentElement);
    document.documentElement.dataset.skin = skin.id;
    void preload(skin);
  }, [skin]);
  const wear = (id: string) => {
    setSettings((now) => ({ ...now, skin: id }));
    void loadSkin(id, info.skins[0]!).then(setSkin);
  };

  // The page's address says which table it shows, so a link opens it and "back" leaves it.
  const show = (next: Source | null, address: string) => {
    source?.close();
    setSource(next);
    setLab(false);
    history.pushState(null, '', `${location.pathname}${address}`);
  };
  const online = (id: string): OnlineTable => new OnlineTable(af!.client, typeOn(af!, 'table'), af!.page.app, id);
  const route = () => {
    const id = tableIn(location.search);
    const wanted = new URLSearchParams(location.search);
    source?.close();
    setLab(wanted.has('lab'));
    if (id && af) setSource(online(id));
    else if (wanted.has('play')) setSource(HereTable.saved(rules, here));
    else setSource(null);
  };
  const routing = useRef(route);
  routing.current = route;
  useEffect(() => {
    routing.current();
    const again = () => routing.current();
    addEventListener('popstate', again);
    return () => removeEventListener('popstate', again);
  }, []);
  const options = source?.view?.options;
  useEffect(() => {
    if (options && Object.keys(options).length) void rules.about(options, source!.view!.seats.length).then(setAbout);
  }, [JSON.stringify(options)]);

  const open = async ({ way, args }: Opening) => {
    // The day's puzzle is played on the host if it can be, so that its result counts.
    const day = args.day as string | undefined;
    if (way === 'online' || (day && af?.member)) {
      const id = day ? `day-${day}-${af!.member!.id.toLowerCase().replace(/[^a-z0-9]/g, '')}` : newId();
      const next = online(id);
      const said = await next.send('open', args);
      if (!said.ok && said.refusal !== 'open') {
        next.close();
        return say(said.message);
      }
      return show(next, `?t=${id}`);
    }
    const next = new HereTable(rules, here, `here.table/${newId()}`);
    const said = await next.send('open', args);
    if (!said.ok) return say(said.message);
    show(next, '?play');
  };

  // For tools/look.mjs, which plays the game to its end; and for whoever is curious.
  Object.assign(window, { classics: { rules, source, skin } });
  const kit: Kit = { skin, settings, set: (some) => setSettings((now) => ({ ...now, ...some })), sound: (kind) => playSound(skin, kind), say };
  const saved = load<{ state?: string } | null>(here, null);
  const going = (() => {
    try {
      const table = saved?.state ? (JSON.parse(saved.state) as { phase: string; name: string }) : null;
      return table?.phase === 'play' ? table.name || info.title : null;
    } catch {
      return null;
    }
  })();

  return (
    <KitContext.Provider value={kit}>
      {lab ? (
        <Lab info={info} onTry={setSkin} onSkin={wear} onBack={() => show(null, '')} />
      ) : source ? (
        <TableScreen
          key={source.id} info={info} view={view} source={source} rules={rules} about={about} tallies={tallies} member={af?.member?.id ?? null} signIn={() => af?.signIn()} overlay={af?.overlay ?? null}
          onSeat={(name) => (name !== null ? save(away, { id: source.id, name }) : load<{ id: string } | null>(away, null)?.id === source.id && save(away, null))}
          onLeave={() => show(null, '')} onSettings={() => setSheet('settings')} onHelp={() => setSheet('help')}
        />
      ) : (
        <Home
          info={info} view={view} rules={rules} first={first} af={af} prefix={prefix} tallies={tallies} going={going} seat={load<{ id: string; name: string } | null>(away, null)} onResume={() => { const table = HereTable.saved(rules, here); if (table) show(table, '?play'); }}
          onOpen={open} onJoin={(id) => show(online(id), `?t=${id}`)} onSettings={() => setSheet('settings')} onHelp={() => setSheet('help')}
        />
      )}
      {sheet === 'settings' && (
        <Sheet title="Look and sound" onClose={() => setSheet(null)}>
          <div class="skins" role="radiogroup" aria-label="Skin">
            {info.skins.map((id) => (
              <SkinCard key={id} id={id} first={info.skins[0]!} on={settings.skin === id} onPick={() => wear(id)} />
            ))}
          </div>
          <Choice label="Sound" value={settings.sound} options={[{ value: true, label: 'On' }, { value: false, label: 'Off' }]} onChange={(sound) => kit.set({ sound })} />
          <Choice label="Motion" value={settings.still} options={[{ value: false, label: 'Full' }, { value: true, label: 'Still' }]} onChange={(still) => kit.set({ still })} />
          <Choice label="Page" value={settings.look} options={[{ value: 'auto', label: 'As the device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={(look) => kit.set({ look })} />
          <Notices />
        </Sheet>
      )}
      {sheet === 'help' && (
        <Sheet title={`How to play ${info.title}`} onClose={() => setSheet(null)}>
          <dl class="help">
            {info.how.map((step) => (
              <div key={step.title}>
                <dt>{step.title}</dt>
                <dd>{step.text}</dd>
              </div>
            ))}
          </dl>
        </Sheet>
      )}
      <div class="toast" role="status" aria-live="polite" data-on={toast ? true : undefined} style={(lastPlace.current = toast?.place ?? lastPlace.current)}>{toast?.text}</div>
    </KitContext.Provider>
  );
}

/** A skin to choose, shown by a few of its own parts. */
function SkinCard({ id, first, on, onPick }: { id: string; first: string; on: boolean; onPick(): void }) {
  const [skin, setSkin] = useState<Skin | null>(null);
  useEffect(() => void loadSkin(id, first).then(setSkin, () => {}), [id]);
  return (
    <button type="button" role="radio" aria-checked={on} class="skin-card" onClick={onPick}>
      <span class="skin-show" style={{ background: skin?.colors.table ?? 'transparent' }}>
        {skin?.show.map((name) => skin.parts[name] && <img key={name} src={skin.parts[name].url} alt="" />)}
      </span>
      <b>{skin?.name ?? id}</b>
    </button>
  );
}

/** NOTICES.txt, which the build writes: some licences ask to be shown. */
function Notices() {
  const [text, setText] = useState('');
  const read = () => void fetch('NOTICES.txt').then((answer) => answer.text()).then(setText, () => setText('NOTICES.txt did not load.'));
  return (
    <details class="notices" onToggle={() => text || read()}>
      <summary>Who made what, and on what terms</summary>
      <pre>{text}</pre>
    </details>
  );
}

/** A mistake in a view shows what went wrong, not an empty page. */
class Guard extends Component<{ children: ComponentChildren }, { wrong: Error | null }> {
  override state = { wrong: null as Error | null };
  static override getDerivedStateFromError(wrong: Error) {
    return { wrong };
  }
  override componentDidCatch(error: Error): void {
    console.error(error);
  }
  override render() {
    if (!this.state.wrong) return this.props.children;
    return (
      <div class="nothing">
        <h1>This game tripped</h1>
        <p>{this.state.wrong.message}</p>
        <Button onClick={() => location.assign(location.pathname)}>Start over</Button>
      </div>
    );
  }
}

export async function mount(view: GameView<any, any>): Promise<void> {
  const root = document.getElementById('app')!;
  const read = async (): Promise<GameInfo> => (await fetch('game.json')).json() as Promise<GameInfo>;
  try {
    const rules = new Rules();
    const [info, first, af] = await Promise.all([read(), rules.about(), platform()]);
    af?.rules(ownRules());
    af?.overlay.places((x, y) => (document.elementFromPoint(x, y)?.closest('[data-place]') as HTMLElement | null)?.dataset.place || undefined);
    const wanted = load<Partial<Settings>>(`${savedUnder(af)}settings`, {}).skin;
    const skin = await loadSkin(wanted && info.skins.includes(wanted) ? wanted : info.skins[0]!, info.skins[0]!);
    paint(skin, document.documentElement);
    render(
      <Guard>
        <App info={info} view={view} rules={rules} first={first} skin={skin} af={af} />
      </Guard>,
      root,
    );
    root.dataset.ready = '1';
  } catch (error) {
    root.textContent = `This game did not load. ${error instanceof Error ? error.message : error}`;
    throw error;
  }
}
