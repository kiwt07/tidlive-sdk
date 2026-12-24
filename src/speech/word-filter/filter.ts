import { LIMITS, SPEECH_LIMITS } from './limits.js';
import { BLOCKED, BLOCKLIST_TH_SHORT, BLOCKLIST_TH_TOKENS } from './blocklist.js';
import { cleanText, containsWord, filterSkip, GAP, stripLinks, TLD } from './text.js';

export const FALLBACK_NAME = 'ผู้ชม';

// Emoji and their joiners/modifiers; a run of them is dropped (speech engines read them out).
const EMOJI_RUN =
  // eslint-disable-next-line no-misleading-character-class -- joiners and keycap marks are removed on purpose
  /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]+/gu;
// A run of emoji and joiners, or a whole keycap with its digit, which may sit inside a word.
const EMOJI_IN_WORD =
  // eslint-disable-next-line no-misleading-character-class -- as EMOJI_RUN
  /(?:[0-9#*]\ufe0f?\u20e3|[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3])+/gu;

/**
 * Every run of emoji inside a word (a letter before; a letter or its mark after) as a {@link GAP}.
 * One pass: a lookbehind over combining marks would be read again at every position.
 */
function markEmojiGaps(text: string): string {
  let scanned = 0;
  let afterLetter = false;
  const scan = (end: number) => {
    for (let i = end - 1; i >= scanned; i--) {
      const code = text.charCodeAt(i);
      if (code >= 0xdc00 && code <= 0xdfff) continue; // the second half of a pair
      const char = String.fromCodePoint(text.codePointAt(i) ?? 0);
      if (/\p{M}/u.test(char)) continue;
      afterLetter = /\p{L}/u.test(char);
      break;
    }
    scanned = end;
  };
  return text.replace(EMOJI_IN_WORD, (run: string, offset: number) => {
    scan(offset);
    const next = text.codePointAt(offset + run.length);
    const inWord =
      afterLetter && next !== undefined && /[\p{L}\p{M}]/u.test(String.fromCodePoint(next));
    scan(offset + run.length);
    return inWord ? GAP : run;
  });
}
/** The end of an address that emoji split: "x.c😀om". */
const GAPPED_LINK = new RegExp(
  '[a-z0-9]\\u0001?\\.\\u0001?' +
    TLD.replace(/(?<=[a-z])(?=[a-z])/g, '\\u0001?') +
    '(?![\\p{L}\\p{N}])',
  'iu',
);
const REPEATS = /(.)\1{3,}/gsu;
// Digits are left alone in a whole sentence: "100000" is a number, not a stutter.
const REPEATS_NON_DIGIT = /(\P{Nd})\1{3,}/gsu;
const REPEATS_ALL = /(.)\1+/gsu;
// eslint-disable-next-line no-control-regex -- the gap mark
const REPEATS_GAPPED = /([^\u0001])(?:\u0001?\1)+/gsu;

// Never spoken: phone numbers and ids, @handles, and links spelled to dodge the link filter.
const DIGIT_GAPS = /(?<=\p{Nd})[\s.-]+(?=\p{Nd})/gu;
const LONG_DIGITS = /\p{Nd}{6,}/u;
const HANDLE = /@[\p{L}\p{N}_]/u;
const DISGUISED_LINK = /[([{<]\s*dot\s*[)\]}>]|\sdot\s|ดอท|จุด\s*(?:com|คอม)/iu;

function hasContactInfo(text: string): boolean {
  return (
    LONG_DIGITS.test(text.replace(DIGIT_GAPS, '')) || HANDLE.test(text) || DISGUISED_LINK.test(text)
  );
}

const PRONOUN_PREFIX = /^(?:กู|มึง|ไอ้|อี)/u;

const segmenter: Intl.Segmenter | undefined =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('th', { granularity: 'word' })
    : undefined;

/**
 * Blocklist hit: Latin words and long Thai words anywhere; short Thai words only as whole
 * word tokens. Without a segmenter the short ones fall back to matching anywhere.
 */
export function isBlocked(text: string, seg: Intl.Segmenter | null = segmenter ?? null): boolean {
  if (containsWord(text, BLOCKED)) return true;
  if (!seg) {
    for (const w of BLOCKLIST_TH_TOKENS) if (text.includes(w)) return true;
    return false;
  }
  const tokens = Array.from(seg.segment(text), (part) => part.segment);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? '';
    // One token: as is, without trailing "ๆ", and without a leading pronoun ("กูหำ").
    const bare = token.replace(/ๆ+$/u, '');
    if (BLOCKLIST_TH_TOKENS.has(token) || BLOCKLIST_TH_TOKENS.has(bare)) return true;
    const noPronoun = bare.replace(PRONOUN_PREFIX, '');
    if (noPronoun !== bare && BLOCKLIST_TH_TOKENS.has(noPronoun)) return true;
    // 2 or 3 adjacent tokens: "แม่|ง" spells แม่ง. The entry equals the joined tokens, or it
    // starts at this token, covers it whole and ends inside the next ("แม่|งมาก"). A word that
    // only begins with the entry ("แม่งาน" as one token) is not enough.
    let joined = token;
    for (let j = i + 1; j < Math.min(i + 3, tokens.length); j++) {
      joined += tokens[j] ?? '';
      for (const w of BLOCKLIST_TH_SHORT) {
        if (w === joined || (w.length > token.length && joined.startsWith(w))) return true;
      }
    }
  }
  return false;
}

const IGNORABLE = /\p{Default_Ignorable_Code_Point}+/gu;
const NOT_THAI = /[^\u0e00-\u0e7f]+/gu;

/**
 * Runs a filter on three forms of a text, and refuses it when any of them is refused: the text as
 * given; the text without invisible characters, which can split a banned word; and that text in
 * plain letters, because fancy ones (𝐟𝐮𝐜𝐤, ｆｕｃｋ) are read out the same. The result is the second
 * form, filtered; the third where the second would still hold an address (ａｂｃ.ｃｏｍ). Thai is left
 * out of the folding: NFKC takes `ำ` apart, and blocklist entries hold it whole. The speech server
 * applies the same rule, so what passes here is not refused there.
 */
function filterForms(text: string, filter: (form: string) => string | null): string | null {
  const clean = cleanText(text.replace(IGNORABLE, ''));
  const plain = clean.replace(NOT_THAI, (run) => run.normalize('NFKC'));
  const folded = filter(plain);
  if (filter(text) === null || folded === null) return null;
  const typed = filter(clean);
  const address = typed?.replace(NOT_THAI, (run) => run.normalize('NFKC'));
  return address !== undefined && stripLinks(address, GAP).includes(GAP) ? folded : typed;
}

/** {@link filterForms}, and the result must pass too: a cut at the cap can end in a banned word. */
function filterStable(text: string, filter: (form: string) => string | null): string | null {
  const out = filterForms(text, filter);
  return out === null || filterForms(out, filter) === null ? null : out;
}

/**
 * A viewer's words, in each form of {@link filterForms}: a word that emoji split is judged whole,
 * URLs out, emoji runs out, a character repeated more than 3 times cut to 3, blocklist (checked on
 * the raw text and with repeats cut to 3 and to 1, so "fuuuuck" is caught), no long numbers, handles
 * or disguised links, length cap. `null` = do not say it.
 */
export function filterSpoken(text: string, maxChars: number): string | null {
  return filterStable(text, (form) => filterSpokenForm(form, maxChars));
}

function filterSpokenForm(text: string, maxChars: number): string | null {
  const plain = text.replace(EMOJI_RUN, ' ');
  if (hasContactInfo(plain)) return null;
  const capped = plain.replace(REPEATS, '$1$1$1');
  // "ค😀วย" is judged as one word too, and "fu😀ck😀you" over and at each mark. What is said
  // keeps the spaces.
  const marked = markEmojiGaps(text);
  const joined = marked.replaceAll(GAP, '');
  if (joined !== text && hasContactInfo(joined)) return null;
  // An address that was one only once put together is not said at all. Plain links are cut below.
  // U+20E3 goes wherever it is: it is not "ignorable", so the other forms turn it into a space.
  const rest = markEmojiGaps(stripLinks(text).replace(/\u20e3/gu, ''));
  if (GAPPED_LINK.test(rest) || stripLinks(rest.replaceAll(GAP, ''), GAP).includes(GAP))
    return null;
  for (const variant of [
    plain,
    capped,
    plain.replace(REPEATS_ALL, '$1'),
    marked,
    marked.replace(REPEATS_GAPPED, '$1'),
    joined,
    joined.replace(REPEATS, '$1$1$1'),
    joined.replace(REPEATS_ALL, '$1'),
  ]) {
    if (isBlocked(variant)) return null;
  }
  return filterSkip(capped, BLOCKED, maxChars);
}

export function spokenName(name: string): string {
  return filterSpoken(name, LIMITS.speakNameChars) ?? FALLBACK_NAME;
}

/**
 * A whole sentence (template already filled), in each form of {@link filterForms}: emoji runs out,
 * repeats cut to 3, blocklist on 3 variants, no @handle or disguised link, links stripped, needs a
 * letter, capped at SPEECH_LIMITS.speechTextChars. No long-digit rule: numbers from {total} are fine;
 * that rule stays on the viewer-supplied parts.
 */
export function speakableSentence(text: string): string | null {
  return filterStable(text, speakableForm);
}

function speakableForm(text: string): string | null {
  const plain = text.replace(EMOJI_RUN, ' ');
  if (HANDLE.test(plain) || DISGUISED_LINK.test(plain)) return null;
  const capped = plain.replace(REPEATS_NON_DIGIT, '$1$1$1');
  for (const variant of [
    plain,
    plain.replace(REPEATS, '$1$1$1'),
    plain.replace(REPEATS_ALL, '$1'),
  ]) {
    if (isBlocked(variant)) return null;
  }
  return filterSkip(capped, BLOCKED, SPEECH_LIMITS.speechTextChars);
}
