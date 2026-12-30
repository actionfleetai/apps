// How large the words to find can be written on the paper, and in how many lines.

/** All in letters: a letter takes a place of 1 × 1. */
interface Room {
  /** The least between two columns. */
  gap: number;
  /** The least height of a line. */
  line: number;
}
const ROOMY: Room = { gap: 1.1, line: 1.32 };
/** On a small phone in a race the letters need the space more than what is between them. */
const TIGHT: Room = { gap: 0.6, line: 1.12 };
/** Letters of this size are easy to read: from here on the space goes between the words. */
const EASY = 18;
const LARGEST = 38;
/** The height of the type in its place. style.css has it too. */
export const TYPE = 0.9;

export interface Fit {
  /** The side of a letter's place, in px. */
  size: number;
  /** The words in one column. */
  lines: number;
  /** From one line to the next, and between two columns, in letters. */
  line: number;
  gap: number;
}

function fitIn(lengths: number[], wide: number, high: number, room: Room): Fit {
  let best: Fit = { size: 0, lines: lengths.length, ...room };
  for (let lines = 1; lines <= lengths.length; lines++) {
    let letters = 0;
    for (let n = 0; n < lengths.length; n += lines) letters += Math.max(...lengths.slice(n, n + lines));
    const gaps = Math.ceil(lengths.length / lines) - 1;
    const size = Math.min(wide / (letters + gaps * room.gap), high / (lines * room.line), LARGEST);
    // Lines and columns move apart where there is room, but stay together as a list.
    if (size > best.size) best = { size, lines, line: Math.min(2, high / (lines * size)), gap: gaps ? Math.min(1.6, (wide / size - letters) / gaps) : 0 };
  }
  return best;
}
/** The columns that let the letters be largest in a space. `framed`: some words have a frame, which needs its room. */
export function fitWords(lengths: number[], wide: number, high: number, framed: boolean): Fit {
  const roomy = fitIn(lengths, wide, high, ROOMY);
  return framed || roomy.size >= EASY ? roomy : fitIn(lengths, wide, high, TIGHT);
}
