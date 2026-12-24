// Text helpers of the word filter. No imports: this module must stay dependency-free.

// eslint-disable-next-line no-control-regex -- removing control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

/** Removes control/bidi characters and collapses whitespace. */
export function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').replace(CONTROL, '').trim();
}

/** Cuts to `max` code points (Thai marks count), adding `…` when cut. */
export function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return `${chars.slice(0, Math.max(0, max - 1)).join('')}…`;
}

// Common endings only. The rest is dealt with before an event reaches an item.
export const TLD =
  '(?:com|net|org|io|co|th|me|xyz|vip|app|live|gg|ly|cc|club|online|site|shop|info|biz|top|link|win|asia|tv|to|in)';
/** URLs, `www.` hosts, bare domains and "abc dot com" / "ดอทคอม" spellings. */
const LINK_PATTERN = /* @__PURE__ */ new RegExp(
  [
    '(?:https?|ftp)\\s*:\\s*\\/\\/\\S+',
    'www\\s*\\.\\s*\\S+',
    `[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9-]+)*\\.${TLD}(?![\\p{L}\\p{N}])(?:[/?#]\\S*)?`,
    '[a-z0-9-]+\\s*(?:dot|ดอท|จุด)\\s*(?:com|net|vip|xyz|คอม)',
    'ดอท\\s*คอม',
  ].join('|'),
  'giu',
);

/** Replaces links with `replacement` (default: removed). */
export function stripLinks(text: string, replacement = ''): string {
  return text
    .replace(LINK_PATTERN, replacement)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const isLatin = (w: string) => /^[\p{Script=Latin}\p{N}\s'-]+$/u.test(w);

/** Marks where emoji split a word. Never in cleaned text: it is a control character. */
export const GAP = '\u0001';
/** Every compiled list's second form, built the first time a text with a {@link GAP} needs it. */
const gapForms = /* @__PURE__ */ new WeakMap<RegExp, () => RegExp>();
const plain = (word: string) => escape(word);
/** The word as a pattern that still matches with a {@link GAP} between any of its letters. */
const gapped = (word: string) =>
  Array.from(word, (c) => (c === ' ' ? '[ \\u0001]' : escape(c))).join('\\u0001?');
/** The gap-reading form is many times slower on a long list, so only marked text gets it. */
const formFor = (words: RegExp, text: string) =>
  (text.includes(GAP) ? gapForms.get(words)?.() : undefined) ?? words;

/**
 * One regex for a word list. Latin words match whole words only ("ass" leaves "class"
 * alone); Thai has no spaces between words, so other words match anywhere.
 */
export function compileWords(words: readonly string[]): RegExp | null {
  const sorted = [...words].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return null;
  const build = (pattern: (word: string) => string) => {
    const latin = sorted.filter(isLatin).map(pattern);
    const other = sorted.filter((w) => !isLatin(w)).map(pattern);
    const parts: string[] = [];
    if (latin.length > 0) parts.push(`(?<![\\p{L}\\p{N}])(?:${latin.join('|')})(?![\\p{L}\\p{N}])`);
    if (other.length > 0) parts.push(`(?:${other.join('|')})`);
    return new RegExp(parts.join('|'), 'giu');
  };
  const compiled = build(plain);
  let withGaps: RegExp | undefined;
  gapForms.set(compiled, () => (withGaps ??= build(gapped)));
  return compiled;
}

export function containsWord(text: string, words: RegExp | null): boolean {
  if (!words) return false;
  const form = formFor(words, text);
  form.lastIndex = 0;
  const found = form.test(text);
  form.lastIndex = 0;
  return found;
}

/**
 * The text without links, cut to `maxChars`; `null` = do not read. It does not look behind emoji:
 * the callers in filter.ts do that.
 */
export function filterSkip(text: string, words: RegExp | null, maxChars: number): string | null {
  const out = stripLinks(cleanText(text));
  if (containsWord(out, words)) return null;
  // Nothing worth saying: only punctuation, emoji or digits.
  if (!/\p{L}/u.test(out)) return null;
  return truncate(out, maxChars);
}
