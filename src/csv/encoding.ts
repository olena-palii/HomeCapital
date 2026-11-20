import type { Encoding } from './types';

/** True when the bytes start with the UTF-8 byte order mark. */
export function hasByteOrderMark(bytes: Uint8Array): boolean {
  return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

/** True when the bytes are UTF-8: they start with its byte order mark or decode without an error. */
function isUtf8(bytes: Uint8Array): boolean {
  if (hasByteOrderMark(bytes)) return true;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** Windows encodings in the order that wins a tie. */
const windowsEncodings: Encoding[] = ['windows-1251', 'windows-1252', 'windows-1250'];

/** How much of the file the Windows encodings are compared on. */
const sampleSize = 64 * 1024;

/**
 * True for a word with letters outside ASCII that reads as a real word: its letters are of one script, and it is
 * Cyrillic or at most half of its letters are outside ASCII. Text decoded with the wrong encoding mixes scripts
 * ("cafй") or turns every letter into an accented Latin one ("Ïðîäóêòè").
 */
function isPlausibleWord(word: string): boolean {
  if (/^\p{Script=Cyrillic}+$/u.test(word)) return true;
  if (!/^\p{Script=Latin}+$/u.test(word)) return false;
  const outsideAscii = word.replace(/[A-Za-z]/g, '').length;
  return outsideAscii <= word.length / 2;
}

/** The number of plausible words with letters outside ASCII in the text. */
function score(text: string): number {
  const words = text.match(/\p{L}+/gu) ?? [];
  return words.filter((word) => /[^A-Za-z]/.test(word) && isPlausibleWord(word)).length;
}

/**
 * The encoding of a file's bytes ([user-interface.md 4.5](../../docs/design/user-interface.md#step-2-map)).
 * @param bytes - the whole file.
 * @returns UTF-8 when the bytes are UTF-8, otherwise the Windows encoding with the most plausible words in the
 * first 64 KB; a tie goes to 1251, then 1252, then 1250.
 */
export function detectEncoding(bytes: Uint8Array): Encoding {
  if (isUtf8(bytes)) return 'utf-8';
  // Every byte is one character in these encodings, so a cut sample decodes as the whole file would.
  const sample = bytes.subarray(0, sampleSize);
  const scores = windowsEncodings.map((encoding) => score(new TextDecoder(encoding).decode(sample)));
  return windowsEncodings[scores.indexOf(Math.max(...scores))];
}
