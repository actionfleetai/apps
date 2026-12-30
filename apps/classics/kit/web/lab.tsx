// `?lab`: every part of the game that can be seen or heard, by the name it has
// in skin.json. Drop a picture on one to try it in the game before any file is
// changed. This is where a reskin starts.
import { useRef, useState } from 'preact/hooks';
import { useKit } from './context.ts';
import type { GameInfo } from './info.ts';
import type { Skin } from './skin.ts';
import { play } from './sound.ts';
import { Button } from './ui.tsx';

export function Lab({ info, onTry, onSkin, onBack }: { info: GameInfo; onTry(skin: Skin): void; onSkin(id: string): void; onBack(): void }) {
  const { skin, say } = useKit();
  const [own, setOwn] = useState<string[]>([]);
  const files = useRef(new Map<string, string>());
  const take = (name: string, file: File | null | undefined) => {
    if (!file?.type.startsWith('image/')) return say('Drop a picture');
    files.current.set(name, file.name);
    setOwn((now) => [...new Set([...now, name])]);
    onTry({ ...skin, parts: { ...skin.parts, [name]: { ...skin.parts[name]!, url: URL.createObjectURL(file) } } });
  };
  const written = () => {
    const parts = Object.fromEntries(Object.entries(skin.parts).filter(([name, part]) => part.pack === skin.id || own.includes(name)).map(([name, part]) => [name, { file: files.current.get(name) ?? part.file, ...(part.about && { about: part.about }), ...(part.size && { size: part.size }) }]));
    const text = JSON.stringify({ name: `My ${skin.name}`, by: '', license: '', parts, colors: skin.colors }, null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = 'skin.json';
    link.click();
  };
  const packs = [...new Set(Object.values(skin.parts).map((part) => part.pack))];
  return (
    <div class="lab">
      <header>
        <h1>{info.title}: its parts</h1>
        <p>
          Each picture is one file. Drop your own on it to try it in the game. To keep it, put the file in a folder of its own in <code>art/</code> with a <code>skin.json</code>, and add the folder’s name to <code>skins</code> in <code>game.json</code>.
        </p>
        <div class="chips" role="radiogroup" aria-label="Skins">
          {info.skins.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={id === skin.id} onClick={() => onSkin(id)}>
              {id}
            </button>
          ))}
        </div>
        <div class="lab-do">
          <Button kind="main" onClick={onBack}>Play with these</Button>
          <Button onClick={written}>Get skin.json</Button>
        </div>
      </header>
      {packs.map((pack) => (
        <section key={pack}>
          <h2>art/{pack}/</h2>
          <div class="lab-parts">
            {Object.entries(skin.parts).filter(([, part]) => part.pack === pack).map(([name, part]) => (
              <label key={name} class={own.includes(name) ? 'own' : ''} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); take(name, event.dataTransfer?.files[0]); }}>
                <span class="lab-pic"><img src={part.url} alt="" loading="lazy" /></span>
                <b>{name}</b>
                <small>{part.about}{part.size && ` ${part.size.join(' × ')}`}</small>
                <input type="file" accept="image/*" aria-label={`Your own picture for ${name}`} onChange={(event) => take(name, event.currentTarget.files?.[0])} />
              </label>
            ))}
          </div>
        </section>
      ))}
      <section>
        <h2>Colours</h2>
        <div class="lab-colors">
          {Object.entries(skin.colors).map(([name, color]) => (
            <label key={name}>
              <i style={{ background: color }} />
              <b>{name}</b>
              <small>{color}</small>
              {/^#[0-9a-f]{6}$/i.test(color) && <input type="color" value={color} aria-label={`Your own colour for ${name}`} onInput={(event) => onTry({ ...skin, colors: { ...skin.colors, [name]: event.currentTarget.value } })} />}
            </label>
          ))}
        </div>
      </section>
      <section>
        <h2>Sounds</h2>
        <div class="chips">
          {Object.entries(skin.sounds).map(([name, sound]) => (
            <button key={name} type="button" title={sound.about} onClick={() => play(skin, name)}>
              {name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
