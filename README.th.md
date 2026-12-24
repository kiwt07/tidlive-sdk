# tidLIVE SDK

[![ผลตรวจ](https://github.com/kiwt07/tidlive-sdk/actions/workflows/check.yml/badge.svg)](https://github.com/kiwt07/tidlive-sdk/actions/workflows/check.yml)
[![รุ่นบน npm](https://img.shields.io/npm/v/@tidlive/sdk)](https://www.npmjs.com/package/@tidlive/sdk)
[![สัญญาอนุญาต MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) · **ภาษาไทย**

SDK ภาษา TypeScript สำหรับทำเกม เอฟเฟกต์ และโอเวอร์เลย์ที่ตอบสนองกับไลฟ์บน tidLIVE

```ts
import { createWidget, giftValue } from '@tidlive/sdk';

const widget = createWidget();

widget.on('gift', (gift) => {
  console.log(`${gift.viewer.displayName} sent ${gift.giftName}, worth ${giftValue(gift)}`);
});
```

- **event จากไลฟ์** มี type ครบ: ของขวัญ ไลก์ คอมเมนต์ ติดตาม แชร์ และเข้าห้อง
- **การตั้งค่า** ที่สตรีมเมอร์ปรับเองได้โดยไม่แตะโค้ด
- **เสียง** ที่ดังตามแถบเสียงของสตรีมเมอร์ และ**อ่านข้อความออกเสียง**ได้โดยไม่ต้องมีคีย์และไม่ต้องจ่ายค่าเสียง
- **host จำลอง** ไว้ทดสอบทุกอย่างโดยไม่ต้องเปิดเบราว์เซอร์หรือไลฟ์จริง
- ไม่พึ่งแพ็กเกจอื่น ส่วนที่ไม่ได้ import จะไม่ติดไปในไฟล์ของคุณ

[ทำอะไรได้บ้าง](#ทำอะไรได้บ้าง) ·
[ติดตั้ง](#ติดตั้ง) ·
[เริ่มใช้งาน](#เริ่มใช้งาน) ·
[เรื่องที่ควรรู้ก่อน](#เรื่องที่ควรรู้ก่อน) ·
[วิธีใช้](#วิธีใช้) ·
[เขียนเทสต์](#เขียนเทสต์) ·
[ลองในเครื่อง](#ลองในเครื่อง) ·
[แพ็กและส่งตรวจ](#แพ็กและส่งตรวจ) ·
[สรุป API](#สรุป-api) ·
[แก้ปัญหา](#แก้ปัญหา) ·
[เวอร์ชันและการช่วยเหลือ](#เวอร์ชันและการช่วยเหลือ)

## ทำอะไรได้บ้าง

**ไอเทม** คือหน้าเว็บเล็กๆ ที่สตรีมเมอร์วางทับบนภาพไลฟ์ ใน OBS หรือ TikTok LIVE Studio เช่น

- เอฟเฟกต์ หัวใจลอยขึ้นทุกครั้งที่มีของขวัญ
- เกมที่คนดูเล่นด้วยการพิมพ์ในแชต
- แจ้งเตือนที่ขอบคุณคนติดตามใหม่ เป็นข้อความหรือเป็นเสียง
- วิดเจ็ต เช่น ตัวนับไลก์ เป้าหมาย หรือกลุ่มคำจากแชต

คุณเป็นคนทำ สตรีมเมอร์ติดตั้งจากร้านของ tidLIVE จะแจกฟรีหรือตั้งราคาก็ได้

## สิ่งที่ต้องมี

- **ตอนทำ:** Node 22 ขึ้นไป ถ้าไม่ใช้ขั้นตอน build ก็ใช้ Node แค่กับเครื่องมือ `lp-creator`
- **ตอนใช้จริง:** ไอเทมทำงานในเบราว์เซอร์ของ OBS 30 คือ **Chromium 103** `lp-creator` build โค้ดให้เข้ากับรุ่นนี้
  แต่ CSS ใหม่ๆ เช่น `:has()` หรือการเขียนซ้อนกัน ใช้ไม่ได้

## ติดตั้ง

แพ็กเกจ**ยังไม่อยู่บน npm** ระหว่างนี้ให้สร้างไฟล์จาก repo นี้ แล้วติดตั้งในโปรเจกต์ของคุณ

```sh
# in this repository
corepack enable
pnpm install
pnpm pack                    # writes tidlive-sdk-0.1.0.tgz

# in your project
npm install ../tidlive-sdk/tidlive-sdk-0.1.0.tgz   # or: pnpm add, with the same path
```

เมื่อขึ้น npm แล้วจะเหลือแค่ `npm install @tidlive/sdk` หรือ `pnpm add @tidlive/sdk`

ต้องมี **`lp-creator`** ด้วย เป็นคำสั่งสำหรับลอง ตรวจ และแพ็กไอเทม ดาวน์โหลด `lp-creator.tgz` จากหน้า starter kit
ของ <https://developers.tidlive.com> แล้วสั่ง

```sh
npm install -D ./lp-creator.tgz
```

### ใช้แบบไม่ต้อง build

ในแพ็กเกจมี SDK ทั้งตัวเป็นไฟล์เดียว 2 แบบ เลือกแบบที่ใช้ แล้วคัดลอกไปไว้ข้าง `index.html` อย่าแก้ไฟล์นี้

| ไฟล์                     | วิธีโหลด                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `dist/lp-sdk.global.js` | `<script src="lp-sdk.global.js"></script>` แล้วใช้ตัวแปร `LiveSDK`                                    |
| `dist/lp-sdk.js`        | `<script type="module" src="game.js"></script>` แล้วเขียน `import … from './lp-sdk.js'` ใน `game.js` |

```js
const widget = LiveSDK.createWidget();

widget.on('gift', function (gift) {
  document.getElementById('stage').textContent = gift.viewer.displayName;
});
```

ดูไอเทมเต็มๆ ที่ทำแบบนี้ได้ใน[ตัวอย่าง no-build](examples/no-build)

## เริ่มใช้งาน

ไอเทมที่ขอบคุณคนส่งของขวัญทุกชิ้น สร้างโฟลเดอร์ที่มี 5 ไฟล์นี้

`lp-item.json`

```json
{
  "manifestVersion": 1,
  "id": "com.example.gift-thanks",
  "version": "0.1.0",
  "name": { "en": "Gift thanks", "th": "ขอบคุณของขวัญ" },
  "description": {
    "en": "Shows a thank-you line for every gift.",
    "th": "ขึ้นข้อความขอบคุณทุกครั้งที่มีของขวัญ"
  },
  "publisher": { "name": "Your name", "supportEmail": "you@example.com" },
  "icon": "preview/thumb.svg",
  "category": "alert",
  "minSdkVersion": "0.1.0",
  "entry": "index.html",
  "events": ["gift"],
  "permissions": [],
  "settings": [
    {
      "key": "color",
      "type": "color",
      "label": { "en": "Text colour", "th": "สีตัวอักษร" },
      "default": "#ff4d8d"
    }
  ],
  "initialSize": { "width": 600, "height": 200 },
  "preview": { "thumbnail": "preview/thumb.svg" },
  "pricing": { "model": "free" },
  "licence": "standard",
  "randomness": "none"
}
```

`index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Gift thanks</title>
    <link rel="stylesheet" href="./src/style.css" />
  </head>
  <body>
    <p id="line"></p>
    <script type="module" src="./src/main.ts"></script>
  </body>
</html>
```

`src/main.ts`

```ts
import { createWidget } from '@tidlive/sdk';

interface Settings {
  color: string;
}

const line = document.getElementById('line')!;

const widget = createWidget<Settings>({
  onLoad(w) {
    line.style.color = w.settings().color;
  },
  onSettingsChange(settings) {
    line.style.color = settings.color;
  },
});

widget.on('gift', (gift, w) => {
  const name = gift.viewer.displayName;
  // Names come from viewers: always textContent, never innerHTML.
  line.textContent = w.t({
    en: `Thank you ${name} for ${gift.giftName} ×${gift.quantity}`,
    th: `ขอบคุณ ${name} สำหรับ ${gift.giftName} ×${gift.quantity}`,
  });
});
```

`src/style.css`

```css
body {
  margin: 0;
  background: transparent;
}

#line {
  margin: 24px;
  font:
    700 40px system-ui,
    sans-serif;
  text-shadow: 0 2px 6px rgb(0 0 0 / 80%);
}
```

`preview/thumb.svg`

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <rect width="640" height="360" fill="#120e1f" />
  <circle cx="320" cy="180" r="90" fill="#ff4d8d" />
</svg>
```

จากนั้นในโฟลเดอร์เดียวกัน สั่ง `npm init -y` [ติดตั้ง](#ติดตั้ง) SDK กับ `lp-creator` แล้วเปิดตัวจำลอง

```sh
npx lp-creator dev
```

เปิด <http://127.0.0.1:5178> แล้วกดปุ่มส่งของขวัญ ตัวอย่างที่ใหญ่กว่านี้และมีเทสต์อยู่ที่ [gift-hearts](examples/gift-hearts)

## เรื่องที่ควรรู้ก่อน

**ไอเทม** คือโฟลเดอร์ที่มี `lp-item.json` หน้าเว็บ และไฟล์ที่ใช้ ทำงานใน `<iframe>` ในโอเวอร์เลย์ของ tidLIVE (เรียกว่า
**host**) และคุยกับ host ผ่าน SDK นี้ทางเดียว

**`lp-item.json`** บอกว่าไอเทมคืออะไรและต้องใช้อะไร เช่น id ชื่อ หมวด ราคา event ที่รับ สิทธิ์ และการตั้งค่า
`lp-creator validate` ตรวจไฟล์นี้ให้

**event** มาเฉพาะชนิดที่ใส่ไว้ใน `events` ทุกอันมี `id`, `type`, `viewer` (คนดู), `platform` และเวลา (`occurredAt`)

| ชนิด                       | ข้อมูลเพิ่ม                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `gift`                    | `giftId`, `giftName`, `quantity`, `unitValue`, `valueUnit` และบางครั้งมี `giftValue`, `amount`, `membership`, `message` |
| `like`                    | `count` จำนวนไลก์ในชุดนี้                                                                                                |
| `comment`                 | `text`                                                                                                               |
| `follow`, `share`, `join` | ไม่มี                                                                                                                  |

**สิทธิ์** ขอไว้ใน `permissions` ถ้าไม่ขอ ส่วนนั้นจะใช้ไม่ได้

| สิทธิ์       | ทำอะไรได้                                              |
| --------- | ----------------------------------------------------- |
| `audio`   | เล่นเสียงจากไฟล์ในไอเทม                                  |
| `storage` | เก็บข้อมูลเล็กน้อยไว้ใช้ในไลฟ์ครั้งต่อไป ด้วย `widget.storage`    |
| `speech`  | อ่านข้อความออกเสียงด้วย `createSpeaker` ต้องขอ `audio` ด้วย |
| `network` | ติดต่อที่อยู่ใน `networkAccess` ต้องมีคนตรวจ และเกมขอไม่ได้     |

ไอเทมที่ใช้ `speech` หรือ `network` หรือรับ `comment` หรือ `join` ต้องใส่ `privacyPolicyUrl` คือลิงก์นโยบายความเป็นส่วนตัวของคุณเอง

**การตั้งค่า** คือช่องที่สตรีมเมอร์กรอก มี `text`, `textarea`, `number`, `boolean`, `color`, `select`, `image`, `sound` และ
`gift-trigger` คุณแค่ประกาศไว้ tidLIVE สร้างฟอร์มให้ แล้วโค้ดของคุณได้ค่ามาใช้

**sandbox** ช่วยให้สตรีมเมอร์และคนดูปลอดภัย ในไอเทมจึง

- ต่อเน็ตไม่ได้ ไม่มี `fetch` ไม่มี CDN ใช้ฟอนต์หรือรูปจากเว็บอื่นไม่ได้ ใส่ทุกไฟล์ไว้ในไอเทม
- เขียนโค้ดหรือสไตล์ใน HTML ไม่ได้ คือ `<script>…</script>`, `<style>`, `style="…"` และ `onclick="…"`
  แต่ตั้ง `element.style` จากสคริปต์ได้
- ใช้ `eval`, worker, cookie และ `localStorage` ไม่ได้

## วิธีใช้

### ของขวัญ

`giftValue` คือจำนวน × มูลค่าต่อชิ้น ในหน่วยของแพลตฟอร์มนั้น ใช้กำหนดขนาดเอฟเฟกต์ ไม่ใช่จำนวนเงิน

```ts
import { createWidget, giftValue } from '@tidlive/sdk';

const widget = createWidget();

widget.on('gift', (gift) => {
  // On a stream from several platforms, gift.giftValue compares them fairly when it is there.
  const value = gift.giftValue ?? giftValue(gift);
  document.body.style.setProperty('--size', String(1 + Math.log10(value + 1)));
});
```

### คอมเมนต์

```ts
import { createWidget } from '@tidlive/sdk';

const widget = createWidget();

widget.on('comment', (comment, w) => {
  if (comment.text.trim().toLowerCase() === 'hello') {
    w.log('info', `${comment.viewer.displayName} said hello`);
  }
});
```

ใส่ `"comment"` ใน `events` และใส่ `privacyPolicyUrl` แสดงเฉพาะชื่อที่ใช้แสดง (`displayName`) อย่าแสดง `handle` หรือ
`platformUserId` และอย่าเก็บข้อความของคนดู

### ติดตามและไลก์

```ts
import { createWidget, isEvent } from '@tidlive/sdk';

let likes = 0;

createWidget({
  // onEvent gets every event; widget.on gets one type.
  onEvent(event) {
    if (isEvent(event, 'like')) likes += event.count;
    if (event.type === 'follow') document.title = `Welcome ${event.viewer.displayName}`;
  },
});
```

### การตั้งค่า

```ts
import { createWidget } from '@tidlive/sdk';

interface Settings {
  goal: number;
  title: string;
}

function draw(settings: Settings) {
  document.body.textContent = `${settings.title}: 0 / ${settings.goal}`;
}

createWidget<Settings>({
  onLoad: (w) => {
    draw(w.settings());
  },
  // The streamer changed something while the item is on screen.
  onSettingsChange: draw,
});
```

### เก็บข้อมูล

ใช้เก็บเรื่องอย่างคะแนนสูงสุด แยกกันทุกการติดตั้ง ห้ามใช้เก็บข้อมูลคนดู

```ts
import { createWidget } from '@tidlive/sdk';

createWidget({
  async onLoad(w) {
    const streams = (await w.storage?.get<number>('streams')) ?? 0;
    await w.storage?.set('streams', streams + 1);
  },
});
```

ถ้าไม่ได้ขอสิทธิ์ `storage` ค่า `widget.storage` จะเป็น `null` เก็บได้ค่าละไม่เกิน 16 KB รวมกันไม่เกิน 64 KB event จะรอจน
`onLoad` ทำงานเสร็จ จึงไม่มีอะไรหายระหว่างที่อ่านข้อมูล

### เสียง และแถบเสียงของสตรีมเมอร์

สตรีมเมอร์มีแถบเสียงเดียวและปุ่มปิดเสียงเดียวสำหรับทุกอย่าง host ลดเสียงของไอเทมจากข้างนอกไม่ได้ จึงต้องถาม
`volume.gain()` ทุกครั้งที่เริ่มเล่นเสียง

```ts
import { createWidget } from '@tidlive/sdk';

const music = new Audio();

const widget = createWidget({
  onLoad(w) {
    music.src = w.asset('assets/music.mp3');
    music.volume = w.volume.gain(0.4);
    // For a sound that is already playing.
    w.volume.onChange(() => {
      music.volume = w.volume.gain(0.4);
    });
  },
});

widget.on('gift', (_gift, w) => {
  const pop = new Audio(w.asset('assets/pop.wav'));
  pop.volume = w.volume.gain();
  void pop.play();
});
```

### อ่านออกเสียง

`createSpeaker` อ่านข้อความด้วยเสียงของ tidLIVE หรือเสียงในคอมของสตรีมเมอร์ สตรีมเมอร์เป็นคนเลือก คุณไม่ต้องมีคีย์และไม่ต้องจ่ายค่าเสียง

```json
{
  "permissions": ["audio", "speech"],
  "privacyPolicyUrl": "https://example.com/privacy"
}
```

```ts
import { createSpeaker, createWidget, type ItemSpeaker } from '@tidlive/sdk';

const waiting: string[] = [];
let speaker: ItemSpeaker | null = null;
let reading = false;

function next() {
  const text = waiting.shift();
  reading = text !== undefined && speaker !== null;
  document.body.textContent = text ?? '';
  if (text !== undefined) speaker?.speak(text, { lang: 'en-US' }, next);
}

const widget = createWidget({
  onLoad(w) {
    speaker = createSpeaker(w);
  },
});

widget.on('gift', (gift) => {
  if (waiting.length >= 10) waiting.shift();
  waiting.push(`Thank you ${gift.viewer.displayName} for ${gift.giftName}`);
  if (!reading) next();
});
```

- `done` (ในตัวอย่างคือ `next`) ถูกเรียกเมื่อเริ่มประโยคถัดไปได้ ถ้าเรียก `speak` ใหม่ก่อน ประโยคเดิมจะถูกตัด จึงควรเข้าคิว
- ไม่ใส่ `lang` จะอ่านเป็นภาษาไทย (`th-TH`)
- อ่านไม่เกินประโยคละ 200 ตัวอักษร และต้องมีตัวหนังสืออย่างน้อยหนึ่งตัว
- ทุกประโยคผ่านตัวกรองคำ ประโยคที่ไม่ผ่านจะไม่ถูกอ่าน และ `done` ถูกเรียกตามปกติ อย่าค้างประโยคนั้นไว้บนจอ
- แต่ละช่องมีโควตาต่อวันที่ทุกไอเทมใช้ร่วมกัน อ่านเฉพาะสิ่งที่คนดูอยากได้ยิน และขึ้นข้อความบนจอด้วย

### OBS และ TikTok LIVE Studio

TikTok LIVE Studio ห้ามมีแบรนด์อื่นบนจอ ทั้งโลโก้ ที่อยู่เว็บ QR code @ชื่อ และคำว่า "powered by" ไอเทมที่ทำผิดข้อนี้จะไม่ผ่านการตรวจ

```ts
import { createWidget } from '@tidlive/sdk';

createWidget({
  onLoad(w) {
    // 'obs' for OBS and other browser sources, 'tiktok' for TikTok LIVE Studio.
    document.body.dataset['mode'] = w.platformMode;
  },
});
```

ไอเทมที่แสดงเครดิตต้องใช้กับ OBS เท่านั้น ใส่ `"surfaces": ["obs"]` ใน `lp-item.json`

### มือถือของสตรีมเมอร์

เกมควบคุมจากมือถือได้ ใส่ `"phoneControl": { "kind": "targets" }` แล้วบอกว่ามือถือแสดงอะไร และรอฟังการกด

```ts
import { createWidget, type Widget } from '@tidlive/sdk';

let pressed = 0;

function show(w: Widget<object>) {
  w.phone?.publish({
    kind: 'targets',
    title: 'Balloon',
    status: `${pressed} hits`,
    // x and y are percent of the board.
    targets: [{ id: 'balloon', x: 50, y: 50, size: 'l', label: 'Balloon' }],
  });
}

createWidget({
  onLoad(w) {
    w.phone?.onAction(() => {
      pressed += 1;
      show(w);
    });
    show(w);
  },
});
```

ถ้า host ไม่มีหน้ามือถือ `widget.phone` จะเป็น `null` เกมจึงต้องเล่นได้แม้ไม่มีมือถือ

## เขียนเทสต์

`@tidlive/sdk/testing` มี host จำลองที่คุยแบบเดียวกับของจริงและไม่ต้องใช้เบราว์เซอร์ ตัวอย่างนี้ใช้ [Vitest](https://vitest.dev)
จะใช้ตัวรันเทสต์อื่นก็ได้

```ts
import { createWidget, giftValue } from '@tidlive/sdk';
import { createMockHost, mockEvent } from '@tidlive/sdk/testing';
import { expect, it } from 'vitest';

it('adds up gifts', async () => {
  let total = 0;
  const host = createMockHost({ settings: { color: '#ff4d8d' }, locale: 'en' });
  const widget = createWidget({}, { transport: host.transport });
  widget.on('gift', (gift) => {
    total += giftValue(gift);
  });

  // Messages take a moment, like in a browser.
  await host.settle();
  await host.simulateEvents([
    mockEvent.gift({ quantity: 3, unitValue: 5 }),
    mockEvent.gift({ viewer: { displayName: 'Mint' } }),
  ]);

  expect(total).toBe(16);
  expect(host.errors).toEqual([]);
});
```

host จำลองเปลี่ยนการตั้งค่า (`updateSettings`) ปรับเสียง (`setVolume`) กดปุ่มบนมือถือ (`phoneAction`) และตอบแทนระบบเสียง
(`speakState`) ได้ด้วย

```ts
import { createSpeaker, createWidget } from '@tidlive/sdk';
import { createMockHost } from '@tidlive/sdk/testing';
import { expect, it } from 'vitest';

it('reads a greeting', async () => {
  const host = createMockHost({
    item: { permissions: ['audio', 'speech'] },
    capabilities: ['speech'],
    speechEngine: 'host',
  });
  let read = false;
  createWidget(
    {
      onLoad(w) {
        createSpeaker(w).speak('Hello', { lang: 'en-US' }, () => {
          read = true;
        });
      },
    },
    { transport: host.transport },
  );

  await host.settle();
  const asked = host.received.find((m) => m.type === 'speak');
  if (asked?.type !== 'speak') throw new Error('nothing was asked');
  expect(asked.text).toBe('Hello');
  host.speakState(asked.requestId, 'started');
  host.speakState(asked.requestId, 'ended');
  await host.settle();
  expect(read).toBe(true);
});
```

## ลองในเครื่อง

```sh
npx lp-creator dev
```

คำสั่งนี้เปิดตัวจำลองไลฟ์ที่ <http://127.0.0.1:5178> มีปุ่มครบทั้ง 6 event การตั้งค่า เสียงแทนเสียงของ tidLIVE และ log ที่แสดงข้อผิดพลาดของไอเทมกับข้อความจาก
`widget.log()` ตัวจำลองทำงานไปจนกว่าจะกด `Ctrl+C`

## แพ็กและส่งตรวจ

```sh
npx lp-creator validate      # the same automatic checks as the review
npx lp-creator pack          # writes com.example.gift-thanks-0.1.0.lpkg
```

1. เปลี่ยน `id`, `name` และ `publisher` ใน `lp-item.json` เป็นของคุณ `id` ต้องเหมือนเดิมในทุกเวอร์ชันต่อไป
2. แก้ทุกข้อที่ `validate` แจ้ง
3. อัปโหลดไฟล์ `.lpkg` ในเมนู **ครีเอเตอร์** บนเว็บ tidLIVE หรือส่งด้วย `npx lp-creator submit`
4. ระบบตรวจอัตโนมัติอีกครั้ง แล้วมีคนตรวจ เมื่อผ่านแล้วคุณเป็นคนกดเผยแพร่เอง

คู่มืออยู่ที่ <https://developers.tidlive.com> ทั้งกติกาของเกม โทเค็นสำหรับ `submit` และเรื่องราคา

## สรุป API

ทุกอย่างที่ export มีคำอธิบายที่ editor แสดงให้ (ภาษาอังกฤษ) `W` คือสิ่งที่ `createWidget` คืนมา

### `@tidlive/sdk`

| ชื่อ                                          | คืออะไร                                                       |
| ------------------------------------------- | ------------------------------------------------------------ |
| `createWidget(handlers?, options?)`         | เริ่มไอเทม เรียกครั้งเดียว                                         |
| `Widget`, `WidgetHandlers`, `WidgetOptions` | type ของสิ่งที่คืนมาและสิ่งที่รับ                                      |
| `giftValue(gift)`                           | จำนวน × มูลค่าต่อชิ้น                                             |
| `isEvent(event, type)`                      | เช็กชนิดของ event และบอก TypeScript ด้วย                        |
| `createSpeaker(widget)`                     | อ่านข้อความออกเสียง                                             |
| `ItemSpeaker`, `SpeakOptions`               | type ของตัวอ่าน และของวิธีอ่าน                                    |
| `createVolume(initial?)`                    | ระดับเสียงของคุณเอง ไว้ใช้ใน class หรือเทสต์                        |
| `gainFor(volume, own?)`                     | สูตรที่ `volume.gain()` ใช้                                      |
| `HostVolume`, `Volume`, `VolumeSource`      | type ของระดับเสียง                                             |
| `resolveAsset(path, base)`                  | สิ่งที่ `W.asset()` ใช้ ได้ที่อยู่ไฟล์ในไอเทมที่ปลอดภัย                    |
| `LiveEvent`, `LiveEventType`, `EventOf`     | type ของ event ใดก็ได้ ของชื่อ event และของ event ตามชื่อ          |
| `GiftEvent`, `LikeEvent`, `CommentEvent`    | type ของ event แต่ละชนิด ที่เหลือใช้ `EventOf<'follow'>`           |
| `Viewer`                                    | type ของคนดูใน event                                          |
| `SettingField`                              | type ของช่องหนึ่งช่องใน `settings` ของ `lp-item.json`            |
| `Localized`                                 | type ของข้อความไทยและอังกฤษ                                    |
| `ItemInfo`, `ItemStorage`                   | type ของ `W.item` และ `W.storage`                            |
| `WidgetSpeech`, `WidgetPhone`               | type ของ `W.speech` (ให้ใช้ `createSpeaker` แทน) และ `W.phone` |
| `PhoneState`, `PhoneTarget`, `PhoneAction`  | type ของสิ่งที่มือถือแสดงและส่งกลับ                                  |
| `PHONE_LIMITS`                              | มือถือแสดงได้มากแค่ไหน                                           |
| `EVENT_TYPES`                               | ชื่อ event ทั้งหก                                                |
| `PERMISSIONS`, `Permission`                 | สิทธิ์ทั้งหมด และ type                                            |
| `CATEGORIES`                                | หมวดของไอเทม                                                 |
| `LOCALES`, `Locale`                         | ภาษา `th` และ `en`                                           |
| `PLATFORM_MODES`, `PlatformMode`            | `obs` และ `tiktok`                                           |
| `SPEECH_ENGINES`, `SpeechEngine`            | เสียงที่สตรีมเมอร์เลือก                                            |
| `CAPABILITIES`, `Capability`                | สิ่งที่ host อาจมีให้: `speech`, `phone`                           |
| `LogLevel`                                  | type ของค่าแรกของ `W.log()`                                   |
| `JsonValue`                                 | type ของสิ่งที่เก็บหรือตั้งค่าได้                                      |
| `SDK_VERSION`                               | เวอร์ชันของ SDK นี้                                              |

ส่วนนี้สำหรับ host และเครื่องมือ ไอเทมไม่ต้องใช้

| ชื่อ                                                                | คืออะไร                                      |
| ----------------------------------------------------------------- | ------------------------------------------- |
| `PROTOCOL_VERSION`, `PROTOCOL_LIMITS`                             | เวอร์ชันและขีดจำกัดของข้อความระหว่าง host กับไอเทม |
| `HostMessage`, `ItemMessage`, `Outgoing`                          | type ของข้อความ                              |
| `hostMessage(m)`, `itemMessage(m)`                                | ใส่หัวข้อความให้ครบ                             |
| `parseHostMessage(data)`, `parseItemMessage(data)`, `ParseResult` | ตรวจข้อความที่เข้ามา                            |
| `SpeechRequest`, `SpeechState`                                    | type ของประโยคที่ส่งให้ host อ่าน และผลที่ได้       |
| `parentTransport(window?)`, `ItemTransport`                       | ทางส่งข้อความ ในเทสต์ใช้ของ host จำลอง          |

### `W` ตัว widget

| ชื่อ                               | คืออะไร                                         |
| -------------------------------- | ---------------------------------------------- |
| `on(type, handler)`              | ฟัง event หนึ่งชนิด คืนฟังก์ชันสำหรับเลิกฟัง              |
| `settings()`                     | การตั้งค่าตอนนี้                                    |
| `t({ en, th })`                  | ข้อความตามภาษาของสตรีมเมอร์                       |
| `asset(path)`                    | ที่อยู่ของไฟล์ในไอเทม                               |
| `volume`                         | `gain(own?)`, `onChange(fn)`, `value`          |
| `storage`                        | `get`, `set`, `remove` หรือเป็น `null`           |
| `phone`                          | `publish(state)`, `onAction(fn)` หรือเป็น `null` |
| `speech`, `speechEngine`         | `createSpeaker` ใช้ให้                           |
| `item`, `locale`, `platformMode` | ข้อมูลของไอเทมนี้ และที่ที่มันทำงานอยู่                   |
| `hostSdkVersion`                 | เวอร์ชัน SDK ของ host                            |
| `hasPermission(name)`            | ขอสิทธิ์นี้ไว้ใน `lp-item.json` หรือไม่                |
| `log(level, message)`            | ส่งข้อความไปที่ตัวจำลองและผลตรวจ                    |
| `loaded`, `whenLoaded()`         | `onLoad` ทำงานเสร็จหรือยัง                        |
| `destroy()`                      | หยุดทุกอย่าง                                      |

### `@tidlive/sdk/testing`

| ชื่อ                                           | คืออะไร                                                           |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `createMockHost(options?)`                   | host สำหรับเทสต์                                                   |
| `MockHost`, `MockHostOptions`                | type ของ host จำลองและตัวเลือก                                     |
| `mockEvent`                                  | สร้าง event: `gift`, `like`, `comment`, `follow`, `share`, `join` |
| `simulateEvents(handlers, events, options?)` | ทำทั้งหมดในคำสั่งเดียว ได้ `{ widget, host }`                          |

## แก้ปัญหา

**ไม่มี event เข้ามา** ยังไม่ได้ใส่ชนิดนั้นใน `events` ของ `lp-item.json` ชนิดที่ไม่ได้ใส่จะไม่ถูกส่งมา

**ขึ้นว่า "The widget is not loaded yet"** `settings()`, `item` และ `asset()` ใช้ได้ตั้งแต่ `onLoad` เป็นต้นไป อย่าเรียกต่อจาก
`createWidget()` ทันที ให้ย้ายไปไว้ใน `onLoad` หรือในตัวรับ event

**`widget.storage` เป็น `null` หรือไม่มีเสียงอ่าน** ยังไม่ได้ขอสิทธิ์ การเก็บข้อมูลใช้ `"storage"` การอ่านออกเสียงใช้ทั้ง `"audio"` และ
`"speech"`

**ใน `dev` ใช้ได้ แต่ในไลฟ์ไม่มีเสียง** ใส่ `"audio"` ใน `permissions` ถ้าใส่แล้ว ให้ดูว่าใช้ `volume.gain()` และสตรีมเมอร์ไม่ได้ปิดเสียงอยู่

**หน้าไม่มีสไตล์ หรือสคริปต์ไม่ทำงาน** sandbox ไม่ให้เขียนโค้ดและสไตล์ใน HTML ย้ายไปไว้ในไฟล์ `.js` และ `.css` ของไอเทม

**ไลบรารีหรือฟอนต์จาก CDN ไม่โหลด** ในไอเทมต่อเน็ตไม่ได้ ให้ติดตั้งเป็นแพ็กเกจ หรือใส่ไฟล์ไว้ในไอเทมพร้อมสัญญาอนุญาตของมัน

**หน้าจอเพี้ยนเฉพาะใน OBS** OBS 30 คือ Chromium 103 คำสั่ง `npx lp-creator validate` บอกได้ว่า CSS ตัวไหนใช้ไม่ได้

## เวอร์ชันและการช่วยเหลือ

แพ็กเกจนี้ใช้ [Semantic Versioning](https://semver.org/) ดูสิ่งที่เปลี่ยนได้ใน [changelog](CHANGELOG.md) (ภาษาอังกฤษ)
**เปลี่ยนแบบกระทบของเดิม** หมายถึงโค้ดที่ใช้ API ตามเอกสาร คอมไพล์ไม่ผ่านหรือทำงานต่างจากเดิม เช่น ลบหรือเปลี่ยนชื่อสิ่งที่ export
type รับค่าน้อยลง ค่าเริ่มต้นเปลี่ยน หรือเลิกรองรับ Chromium รุ่นเก่า ส่วนการเพิ่ม export ช่องที่ไม่บังคับ หรือ event ชนิดใหม่ ไม่นับ
โค้ดของคุณจึงควรข้าม event ที่ไม่รู้จัก ระหว่างที่เวอร์ชันยังเป็น `0.x` การเปลี่ยนแบบกระทบของเดิมจะขึ้นเลขกลาง

ไอเทมมี SDK ติดอยู่ในตัว เวอร์ชันใหม่จึงไม่มีผลจนกว่าคุณจะ build และส่งใหม่ `minSdkVersion` ใน `lp-item.json`
คือเวอร์ชัน SDK ต่ำสุดที่ไอเทมของคุณใช้ได้

มีคำถามหรือเจอบั๊ก เปิด issue ได้เลย เรื่องความปลอดภัยดูที่ [SECURITY.md](SECURITY.md) อยากแก้โค้ดดูที่
[CONTRIBUTING.md](CONTRIBUTING.md)

## สัญญาอนุญาต

[MIT](LICENSE), © tidLIVE ใช้กับ SDK เท่านั้น ไม่ได้ใช้กับไอเทมที่คุณทำด้วย SDK
