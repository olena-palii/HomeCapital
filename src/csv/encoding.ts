import type { Encoding } from './types';

export function hasByteOrderMark(bytes: Uint8Array): boolean {
  return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

function isUtf8(bytes: Uint8Array): boolean {
  if (hasByteOrderMark(bytes)) return true;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

const windowsEncodingsInTieOrder: Encoding[] = ['windows-1251', 'windows-1252', 'windows-1250'];

const ENCODING_SAMPLE_BYTES = 64 * 1024;

const WORDS_PER_CENTRAL_SIGN = 10;

function isPlausibleWord(word: string): boolean {
  if (/^\p{Script=Cyrillic}+$/u.test(word)) return true;
  if (!/^\p{Script=Latin}+$/u.test(word)) return false;
  const outsideAscii = word.replace(/[A-Za-z]/g, '').length;
  return outsideAscii <= word.length / 2;
}

function plausibleNonAsciiWords(text: string): number {
  const words = text.match(/\p{L}+/gu) ?? [];
  return words.filter((word) => /[^A-Za-z]/.test(word) && isPlausibleWord(word)).length;
}

const centralLettersAtSameBytesIn1252 = /[ýšžÝŠŽ]/;

function centralSigns(readAs1250: string, readAs1252: string): number {
  const letter = /\p{L}/u;
  const isNonAsciiLetter = (char: string) => char > '\u007f' && letter.test(char);
  let signs = 0;
  for (let i = 0; i < readAs1252.length; i += 1) {
    if (centralLettersAtSameBytesIn1252.test(readAs1252[i])) signs += 1;
    const pair = isNonAsciiLetter(readAs1252[i]) && i + 1 < readAs1252.length && isNonAsciiLetter(readAs1252[i + 1]);
    const pairReadOtherwiseBy1250 = readAs1252[i] !== readAs1250[i] || readAs1252[i + 1] !== readAs1250[i + 1];
    if (pair && pairReadOtherwiseBy1250) signs += 1;
  }
  return signs;
}

export function detectEncoding(bytes: Uint8Array): Encoding {
  if (isUtf8(bytes)) return 'utf-8';
  const singleByteSample = bytes.subarray(0, ENCODING_SAMPLE_BYTES);
  const texts = windowsEncodingsInTieOrder.map((encoding) => new TextDecoder(encoding).decode(singleByteSample));
  const scores = texts.map(plausibleNonAsciiWords);
  const best = windowsEncodingsInTieOrder[scores.indexOf(Math.max(...scores))];
  const [western, central] = [
    windowsEncodingsInTieOrder.indexOf('windows-1252'),
    windowsEncodingsInTieOrder.indexOf('windows-1250'),
  ];
  if (best !== 'windows-1252' || scores[central] !== scores[western]) return best;
  return centralSigns(texts[central], texts[western]) * WORDS_PER_CENTRAL_SIGN >= scores[western]
    ? 'windows-1250'
    : best;
}
