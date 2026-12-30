// Sounds. The rules say what happened (`ctx.note('capture')`); the skin says
// what that sounds like (`sounds.capture`). A kind without a sound is silent,
// or sounds like the nearest one below.
import type { Skin } from './skin.ts';

const LIKE: Record<string, string> = {
  begin: 'shuffle', undo: 'slide', capture: 'place', jump: 'place', drop: 'place', move: 'place', slide: 'place', stack: 'place', discard: 'card', draw: 'card', play: 'card', take: 'card',
  deal: 'shuffle', pass: 'tap', bid: 'tap', promote: 'good', king: 'good', score: 'good', check: 'alert', bump: 'capture', sink: 'capture', bust: 'bad', penalty: 'bad', wrong: 'bad', refuse: 'bad',
  right: 'good', solved: 'win', reveal: 'flip', turn: 'flip', fade: 'slide', letter: 'tap', mark: 'tap', leave: 'tap', decline: 'tap',
};

let context: AudioContext | null = null;
const heard = new Map<string, Promise<AudioBuffer | null>>();
let volume = 1;
export const setVolume = (to: number): void => void (volume = to);

function sound(url: string): Promise<AudioBuffer | null> {
  let one = heard.get(url);
  if (!one) {
    one = fetch(url)
      .then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(String(answer.status)))))
      .then((bytes) => context!.decodeAudioData(bytes))
      .catch(() => null);
    heard.set(url, one);
  }
  return one;
}

/** Plays what this kind of event sounds like. `soft` is quieter, for the other players' moves. */
export function play(skin: Skin, kind: string, { soft = false, after = 0 } = {}): void {
  if (!volume) return;
  let name: string | undefined = kind;
  while (name && !skin.sounds[name]) name = LIKE[name];
  if (!name) return;
  // Browsers allow sound only after a press. Until then there is none to be late.
  if (!context && !navigator.userActivation?.hasBeenActive) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  const { url } = skin.sounds[name]!;
  void sound(url).then((buffer) => {
    if (!buffer || !context) return;
    const from = context.createBufferSource();
    from.buffer = buffer;
    // The same knock twice is never quite the same.
    from.playbackRate.value = 0.96 + Math.random() * 0.08;
    const gain = context.createGain();
    gain.gain.value = volume * (soft ? 0.55 : 1);
    from.connect(gain).connect(context.destination);
    from.start(context.currentTime + after / 1000);
  });
}
