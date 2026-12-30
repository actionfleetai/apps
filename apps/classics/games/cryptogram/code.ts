// What both the rules and the page need to know of a code. The page must not
// load the sayings, so this is a file of its own.

/** How the code is written: other letters, or the numbers 1 to 26. */
export type Kind = 'letters' | 'numbers';

/** The letters of English, the most used first. */
export const ENGLISH = 'etaoinshrdlucmfwypvbgkjqxz';

/** A code is kept as 0 to 25 and written as K or 11. */
export const nameOf = (kind: Kind, code: number): string => (kind === 'letters' ? String.fromCharCode(65 + code) : String(code + 1));
