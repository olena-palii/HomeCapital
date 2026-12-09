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

/** Letters of Central European languages that Windows-1252 has too, at the same bytes, and Western text hardly uses. */
const centralLetters = /[ýšžÝŠŽ]/;

/**
 * How many signs of a Central European language the text has. Windows-1250 and 1252 read the same bytes as letters,
 * so Czech reads as plausible words in both: "Příchozí" as "Pøíchozí". Two things tell it apart: the letters ý, š,
 * and ž, and two letters outside ASCII side by side of which 1250 reads one otherwise, as its consonants (č, ř, ň)
 * are vowels with an accent in 1252 and stand by another such vowel as no Western word has them: "øí", "Èá".
 * @param central - the text read as Windows-1250.
 * @param western - the same bytes read as Windows-1252.
 */
function centralSigns(central: string, western: string): number {
  const letter = /\p{L}/u;
  const outside = (char: string) => char > '\u007f' && letter.test(char);
  let signs = 0;
  for (let i = 0; i < western.length; i += 1) {
    if (centralLetters.test(western[i])) signs += 1;
    const pair = outside(western[i]) && i + 1 < western.length && outside(western[i + 1]);
    if (pair && (western[i] !== central[i] || western[i + 1] !== central[i + 1])) signs += 1;
  }
  return signs;
}

/**
 * The encoding of a file's bytes ([user-interface.md 4.5](../../docs/design/user-interface.md#file-settings)).
 * @param bytes - the whole file.
 * @returns UTF-8 when the bytes are UTF-8, otherwise the Windows encoding with the most plausible words in the
 * first 64 KB; a tie goes to 1251, then 1252, then 1250, but between 1252 and 1250 to 1250 when at least a tenth
 * of the words have a sign of a Central European language.
 */
export function detectEncoding(bytes: Uint8Array): Encoding {
  if (isUtf8(bytes)) return 'utf-8';
  // Every byte is one character in these encodings, so a cut sample decodes as the whole file would.
  const sample = bytes.subarray(0, sampleSize);
  const texts = windowsEncodings.map((encoding) => new TextDecoder(encoding).decode(sample));
  const scores = texts.map(score);
  const best = windowsEncodings[scores.indexOf(Math.max(...scores))];
  const [western, central] = [windowsEncodings.indexOf('windows-1252'), windowsEncodings.indexOf('windows-1250')];
  if (best !== 'windows-1252' || scores[central] !== scores[western]) return best;
  return centralSigns(texts[central], texts[western]) * 10 >= scores[western] ? 'windows-1250' : best;
}
