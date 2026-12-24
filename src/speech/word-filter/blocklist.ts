/**
 * THE WORDS THAT ARE NEVER READ ALOUD on a live stream: profanity, sexual terms and slurs, in Thai
 * and English. They are offensive, and they are here only so that no voice ever says them.
 *
 * Gambling words are not in this list: messages and links about betting are dealt with before an
 * event reaches an item.
 */
import { compileWords } from './text.js';

// Thai has no spaces between words, so Thai entries match anywhere in the text.

export const BLOCKLIST_TH: readonly string[] = [
  'ควย',
  'เหี้ย',
  'สัส',
  'ไอ้สัตว์',
  'อีสัตว์',
  'แม่ง',
  'เย็ด',
  'เสือก',
  'ชาติหมา',
  'ระยำ',
  'ส้นตีน',
  'ตีนแตก',
  'อีดอก',
  'ไอ้ดอก',
  'ตอแหล',
  'กระหรี่',
  'อีช่อ',
  'ไอ้ห่า',
  'อีห่า',
  'ห่าราก',
  'สถุล',
  'ขี้เหม็นหน้า',
  'เงี่ยน',
  'โม๊ก',
  'ดูดควย',
  'ควยแตก',
  'น้ำแตก',
  'หำ',
  'จิ๋มมี',
  'ซอยหี',
  'เสร็จกาม',
  'ร่านสวาท',
  'ไอ้หัวควย',
  'ไอ้เวร',
  'อีเวร',
  'ไอ้บ้ากาม',
  'ไอ้ควาย',
  'อีควาย',
  'ไอ้หน้าตัวเมีย',
  'พ่อมึงตาย',
  'แม่มึงตาย',
  'ไอ้ปัญญาอ่อน',
  'ไอ้โรคจิต',
  'ไอ้กระเทย',
  'ไอ้ตุ๊ด',
  'อีแต๋ว',
  'ไอ้ขี้ข้า',
];

export const BLOCKLIST_EN: readonly string[] = [
  'fuck',
  'fucking',
  'fucker',
  'motherfucker',
  'shit',
  'bullshit',
  'bitch',
  'bastard',
  'asshole',
  'ass',
  'dick',
  'dickhead',
  'cock',
  'pussy',
  'cunt',
  'whore',
  'slut',
  'porn',
  'porno',
  'blowjob',
  'handjob',
  'cum',
  'cumshot',
  'tits',
  'boobs',
  'nude',
  'nudes',
  'sex',
  'sexy',
  'horny',
  'dildo',
  'rape',
  'rapist',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'retarded',
  'tranny',
  'kys',
  'wtf',
  'stfu',
  'damn',
  'piss',
  'wanker',
  'twat',
  'jerk off',
  'masturbate',
];

/**
 * Thai has no spaces, so a short word ("แม่ง") sits inside ordinary words ("แม่งาน"). Entries
 * under 5 code points, and the ones listed here, are matched only as whole word tokens (see
 * filter.ts); the rest can not be part of an ordinary word and match anywhere.
 */
const TOKEN_ONLY_EXTRA: readonly string[] = ['น้ำแตก', 'เสือก'];
const isTokenOnly = (w: string) => Array.from(w).length < 5 || TOKEN_ONLY_EXTRA.includes(w);

/** Entries under 5 code points: the ones that may also be split across adjacent tokens. */
export const BLOCKLIST_TH_SHORT: readonly string[] = BLOCKLIST_TH.filter(
  (w) => Array.from(w).length < 5,
);

export const BLOCKLIST_TH_TOKENS: ReadonlySet<string> = new Set(BLOCKLIST_TH.filter(isTokenOnly));

/** Latin words match whole words only ("ass" leaves "class" alone); long Thai words match anywhere. */
export const BLOCKED: RegExp = (() => {
  const re = compileWords([...BLOCKLIST_TH.filter((w) => !isTokenOnly(w)), ...BLOCKLIST_EN]);
  if (!re) throw new Error('blocklist is empty');
  return re;
})();
