import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLOCKLIST_EN, BLOCKLIST_TH, BLOCKED } from './blocklist.js';
import { filterSpoken, isBlocked, speakableSentence, spokenName } from './filter.js';

describe('spokenName', () => {
  it.each([
    ['สมชาย', 'สมชาย'],
    ['aaaaaaaaaa', 'aaa'],
    ['เจน😀😀😀😀', 'เจน'],
    ['ดู www.bet.com นะ', 'ดู นะ'],
    ['กขคงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟ', 'กขคงจฉชซฌญฎฏฐฑฒณดตถทธนบ…'],
    ['ควย', 'ผู้ชม'],
    ['fuck', 'ผู้ชม'],
    ['class', 'class'],
    ['😀😀', 'ผู้ชม'],
    ['', 'ผู้ชม'],
    ['https://x.co', 'ผู้ชม'],
  ])('%j → %j', (input, expected) => {
    expect(spokenName(input)).toBe(expected);
  });

  it('cuts a 30-letter Thai name to 24 code points', () => {
    const out = spokenName('กขคงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟ');
    expect(Array.from(out)).toHaveLength(24);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('filterSpoken', () => {
  it('returns null for blocked words and for text with no letters', () => {
    expect(filterSpoken('you are a bitch', 80)).toBeNull();
    expect(filterSpoken('123 !!!', 80)).toBeNull();
  });
  it('does not block "class" by "ass"', () => {
    expect(BLOCKED.test('class')).toBe(false);
  });
});

describe('blocklist', () => {
  it('has enough entries', () => {
    expect(BLOCKLIST_TH.length).toBeGreaterThanOrEqual(40);
    expect(BLOCKLIST_EN.length).toBeGreaterThanOrEqual(40);
  });
  it('has no gambling words: those are dealt with before an event gets here', () => {
    const all = [...BLOCKLIST_TH, ...BLOCKLIST_EN].join('\n');
    for (const w of ['พนัน', 'สล็อต', 'บาคาร่า', 'คาสิโน', 'casino', 'baccarat', 'gambl']) {
      expect(all).not.toContain(w);
    }
  });
});

describe('Thai word matching', () => {
  it.each([
    'สัสดี',
    'แม่งาน',
    'เสือกระดาษ',
    'อีตัวเล็ก',
    'หน้าหีบ',
    'น้ำแตกกระจาย',
    'สวัสดีครับ',
    'หีบเพลง',
    'แม่งานบอกว่า',
    'แม่ฉันบอกว่า',
    'งานแม่งาน',
    'สัสดีอำเภอ',
  ])('does not block %j', (word) => {
    expect(filterSpoken(word, 80)).not.toBeNull();
    expect(spokenName(word)).toBe(word);
  });
  it.each([
    'มึงแม่งเลย',
    'แม่งมาก',
    'เห็นแม่งนั่น',
    'กูหำ',
    'สัสๆ',
    'ควย',
    'ไอ้ควยเอ้ย',
    'แม่ง',
    'เหี้ยมาก',
    'ไอ้สัตว์',
    'ดูดควยไหม',
    'สัส',
  ])('blocks %j', (word) => {
    expect(filterSpoken(word, 80)).toBeNull();
  });
  it('falls back to substring matching without a segmenter', () => {
    expect(isBlocked('แม่งาน', null)).toBe(true);
    expect(isBlocked('สวัสดีครับ', null)).toBe(false);
  });
});

describe('repeats', () => {
  it.each(['fuck', 'fuuuuck', 'shiiiit'])('blocks %j', (w) => {
    expect(filterSpoken(w, 80)).toBeNull();
  });
});

describe('numbers, handles and disguised links', () => {
  it.each([
    'โทร 0812345678',
    'โทร 081-234-5678',
    '081.234.5678',
    '0 8 1 2 3 4 5 6 7 8',
    'ไลน์ @bet888',
    'bet(dot)com',
    'bet[dot]com',
    'bet dot com',
    'เบท ดอท คอม',
    'เบท จุดคอม',
  ])('says nothing for %j', (text) => {
    expect(filterSpoken(text, 80)).toBeNull();
    expect(spokenName(text)).toBe('ผู้ชม');
  });
  it('keeps short numbers', () => {
    expect(filterSpoken('ผม 12 ขวบ', 80)).toBe('ผม 12 ขวบ');
  });
});

describe('a word split by an emoji', () => {
  it.each(['fu😀ck', 'ค😀วย', 'ค😀😀วย', 'ฉัน ค❤️วย'])('refuses %s', (text) => {
    expect(filterSpoken(text, 80)).toBeNull();
  });

  it.each(['ufabet.c😀om', 'ufabet\u20E3.com', 'ดู ufabet.c😀om นะ'])(
    'refuses the address %s',
    (text) => {
      expect(filterSpoken(text, 80)).toBeNull();
    },
  );

  it.each([
    'fu😀ck😀you',
    'you😀fu😀ck',
    'f😀u😀c😀k',
    'fu😀uuck😀you',
    'ค1️⃣วย',
    'เย😀็ด',
    'ufabet.c😀om😀ok',
  ])('refuses %s among other glued words', (text) => {
    expect(filterSpoken(text, 80)).toBeNull();
    expect(speakableSentence(`ขอบคุณ ${text}`) ?? '').not.toMatch(/fuck/);
  });

  it('takes time in proportion to the length, whatever the marks', () => {
    const started = Date.now();
    for (const text of [
      `ก${'\uFE0F'.repeat(50_000)}!`,
      'ก' + '\u0301\uFE0F'.repeat(25_000),
      `ก${'\u0301'.repeat(50_000)}😀ก`,
    ]) {
      filterSpoken(text, 80);
    }
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it('still strips a plain link beside an emoji in a word', () => {
    expect(filterSpoken('ดู https://x.co กิน😀ข้าว', 80)).toBe('ดู กิน ข้าว');
  });

  it.each([
    ['วันนี้ 😀 สนุก 🎉 มาก', 'วันนี้ สนุก มาก'],
    ['กิน😀ข้าว', 'กิน ข้าว'],
    ['คน 😀 วย', 'คน วย'],
  ])('still says %s', (text, said) => {
    expect(filterSpoken(text, 80)).toBe(said);
  });
});

describe('an address in fancy letters', () => {
  it.each(['ａｂｃ.ｃｏｍ', '𝐮𝐟𝐚.𝐜𝐨𝐦', 'ｕｆａ．ｃｏｍ', 'ｗｗｗ．ｕｆａ．ｃｏｍ'])(
    'never says %s',
    (link) => {
      expect(filterSpoken(`ดู ${link} นะ`, 80)).toBe('ดู นะ');
      expect(speakableSentence(`ดู ${link} นะ`)).toBe('ดู นะ');
      expect(filterSpoken(link, 80)).toBeNull();
      expect(speakableSentence(link)).toBeNull();
    },
  );

  it('leaves fancy letters that make no address as typed', () => {
    expect(filterSpoken('ขอบคุณ 𝐍𝐨𝐤 น้ำ', 80)).toBe('ขอบคุณ 𝐍𝐨𝐤 น้ำ');
  });
});

describe('speakableSentence', () => {
  it.each([
    ['ขอบคุณ เจน ที่ส่งกุหลาบ', 'ขอบคุณ เจน ที่ส่งกุหลาบ'],
    ['ครบ 100000 ไลก์', 'ครบ 100000 ไลก์'],
  ])('%j → %j', (input, expected) => {
    expect(speakableSentence(input)).toBe(expected);
  });
  it.each(['ขอบคุณ fuuuuck', 'ขอบคุณ แม่ง', 'ตามไปที่ @someone', 'ไปที่ abc ดอท com', '🎉🎉'])(
    'says nothing for %j',
    (input) => {
      expect(speakableSentence(input)).toBeNull();
    },
  );
  it('strips links', () => {
    const out = speakableSentence('ดู https://x.co นะ');
    expect(out).not.toBeNull();
    expect(out?.startsWith('ดู')).toBe(true);
    expect(out?.endsWith('นะ')).toBe(true);
    expect(out).not.toContain('http');
  });
  it('caps at 200 code points', () => {
    const out = speakableSentence('กขคงจฉชซฌญ'.repeat(25));
    expect(Array.from(out ?? '')).toHaveLength(200);
  });
});

// The speech server refuses these, so they must not get that far.
describe('fancy letters and invisible characters', () => {
  const REFUSED = [
    ['mathematical bold', '𝐟𝐮𝐜𝐤'],
    ['fullwidth', 'ｆｕｃｋ'],
    ['circled', 'ⓕⓤⓒⓚ'],
    ['repeated fancy letters', '𝐟𝐮𝐮𝐮𝐮𝐮𝐜𝐤'],
    ['a soft hyphen inside', 'fu\u00ADck'],
    ['a combining grapheme joiner inside', 'fu\u034Fck'],
    ['a variation selector inside', 'fu\uFE0Fck'],
    ['a Hangul filler inside', 'fu\u3164ck'],
    ['a zero-width joiner inside', 'fu\u200Dck'],
    ['a tag character inside', 'fu\u{E0061}ck'],
    ['a soft hyphen inside a Thai word', 'คว\u00ADย'],
    ['a zero-width space inside a Thai word', 'แม่\u200Bง'],
    ['fancy letters split by a soft hyphen', 'ｆｕ\u00ADｃｋ'],
    ['a fullwidth @handle', '＠someone'],
  ] as const;
  it.each(REFUSED)('refuses %s', (_what, word) => {
    expect(speakableSentence(`ขอบคุณ ${word} นะ`)).toBeNull();
    expect(filterSpoken(`ขอบคุณ ${word} นะ`, 80)).toBeNull();
    expect(spokenName(word)).toBe('ผู้ชม');
  });

  it('keeps Thai ำ whole: NFKC would take it apart', () => {
    expect('ำ'.normalize('NFKC')).not.toBe('ำ');
    expect(speakableSentence('ขอบคุณ น้ำ ที่ทำให้ยิ้ม')).toBe('ขอบคุณ น้ำ ที่ทำให้ยิ้ม');
    expect(spokenName('น้ำหวาน')).toBe('น้ำหวาน');
    // Entries with ำ still match, alone and next to fancy letters.
    expect(speakableSentence('ขอบคุณ กูหำ')).toBeNull();
    expect(speakableSentence('ｈｉ กูหำ')).toBeNull();
  });

  it('says harmless fancy text as it was written, without the invisible characters', () => {
    expect(speakableSentence('ขอบคุณ 𝐍𝐨𝐤')).toBe('ขอบคุณ 𝐍𝐨𝐤');
    expect(speakableSentence('ขอบ\u00ADคุณ Ｎｏｋ')).toBe('ขอบคุณ Ｎｏｋ');
    expect(spokenName('N\u00ADok')).toBe('Nok');
  });

  it('drops an emoji joined by zero-width joiners, not the name around it', () => {
    expect(spokenName('เจน👨‍👩‍👧')).toBe('เจน');
    expect(speakableSentence('ขอบคุณ เจน ❤️‍🔥 มาก')).toBe('ขอบคุณ เจน มาก');
  });
});

// The speech server filters the sentence again: what comes out must pass as it is.
describe('the filtered text passes the filter itself', () => {
  it.each([
    ['a word cut in two by the length cap', `${'ดี '.repeat(65)}ดีดแม่งานใหญ่มาก`],
    ['a word that appears when a link is removed', 'ขอบคุณ fuck.com'],
  ])('%s', (_what, text) => {
    const out = speakableSentence(text);
    if (out !== null) expect(speakableSentence(out)).toBe(out);
  });

  it('refuses a sentence that the cap would end in a blocked word', () => {
    // 195 characters, then แม่งาน: the cap keeps "แม่ง" and cuts the rest.
    const text = `${'ดี '.repeat(65)}แม่งานใหญ่มาก`;
    expect(isBlocked('แม่งานใหญ่มาก')).toBe(false);
    const cut = Array.from('ดี '.repeat(65)).length;
    expect(cut).toBe(195);
    expect(speakableSentence(text)).toBeNull();
  });

  it('says ผู้ชม for a name that the cap would end in a blocked word', () => {
    expect(spokenName('สวัสดีครับผมชื่อเจ แม่งานใหญ่')).toBe('ผู้ชม');
  });
});

describe('independence', () => {
  it('imports no package', () => {
    for (const file of readdirSync(import.meta.dirname).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    )) {
      const source = readFileSync(`${import.meta.dirname}/${file}`, 'utf8');
      expect(source, file).not.toMatch(/from '@/);
    }
  });
});
