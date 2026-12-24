# tidLIVE SDK

[![Check](https://github.com/kiwt07/tidlive-sdk/actions/workflows/check.yml/badge.svg)](https://github.com/kiwt07/tidlive-sdk/actions/workflows/check.yml)
[![npm version](https://img.shields.io/npm/v/@tidlive/sdk)](https://www.npmjs.com/package/@tidlive/sdk)
[![MIT licence](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [ภาษาไทย](README.th.md)

The TypeScript SDK for making games, effects and overlays that react to a live stream on tidLIVE.

```ts
import { createWidget, giftValue } from '@tidlive/sdk';

const widget = createWidget();

widget.on('gift', (gift) => {
  console.log(`${gift.viewer.displayName} sent ${gift.giftName}, worth ${giftValue(gift)}`);
});
```

- **Live events** from the stream, typed: gifts, likes, comments, follows, shares and joins.
- **Settings** that the streamer changes without touching your code.
- **Sound** at the streamer's volume, and **text read aloud** with no key and no voice bill.
- **A mock host** to test everything without a browser or a live stream.
- No dependencies. What you do not import is not in your bundle.

[What you can make](#what-you-can-make) ·
[Install](#install) ·
[Quick start](#quick-start) ·
[Core concepts](#core-concepts) ·
[Usage](#usage) ·
[Testing](#testing) ·
[Try it on your computer](#try-it-on-your-computer) ·
[Pack and submit](#pack-and-submit) ·
[API overview](#api-overview) ·
[Troubleshooting](#troubleshooting) ·
[Versions and support](#versions-and-support)

## What you can make

An **item** is a small web page that a streamer puts on top of their live video, in OBS or in TikTok
LIVE Studio. For example:

- an effect: hearts that float up for every gift
- a game that viewers play by typing in the chat
- an alert that thanks new followers, on screen or aloud
- a widget: a like counter, a goal, a word cloud

You make it, and streamers install it from the tidLIVE shop, free or for a price you set.

## Requirements

- **To build:** Node 22 or later. Without a build step you need Node only for the `lp-creator` tool.
- **To run:** the item runs in the browser inside OBS 30, which is **Chromium 103**. `lp-creator`
  builds your code for it. Newer CSS, such as `:has()` or nesting, does not work there.

## Install

The package is **not on the npm registry yet**. Until it is, build the file here and install it in
your project:

```sh
# in this repository
corepack enable
pnpm install
pnpm pack                    # writes tidlive-sdk-0.1.0.tgz

# in your project
npm install ../tidlive-sdk/tidlive-sdk-0.1.0.tgz   # or: pnpm add, with the same path
```

Once it is published this becomes `npm install @tidlive/sdk` or `pnpm add @tidlive/sdk`.

You also need **`lp-creator`**, the command that runs, checks and packs an item. Download
`lp-creator.tgz` from the starter kit page of <https://developers.tidlive.com>, then:

```sh
npm install -D ./lp-creator.tgz
```

### Without a build step

The package has the whole SDK in one file, in two forms. Copy the one you need next to your
`index.html`, and do not edit it:

| File                    | How to load it                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| `dist/lp-sdk.global.js` | `<script src="lp-sdk.global.js"></script>`, then use the global `LiveSDK`                       |
| `dist/lp-sdk.js`        | `<script type="module" src="game.js"></script>`, and `import … from './lp-sdk.js'` in `game.js` |

```js
const widget = LiveSDK.createWidget();

widget.on('gift', function (gift) {
  document.getElementById('stage').textContent = gift.viewer.displayName;
});
```

The [no-build example](examples/no-build) is a complete item made this way.

## Quick start

An item that thanks the sender of every gift. Make a folder with these five files.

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

Then, in that folder, run `npm init -y`, [install](#install) the SDK and `lp-creator`, and start the
simulator:

```sh
npx lp-creator dev
```

Open <http://127.0.0.1:5178> and press the gift button. A bigger example, with tests, is
[gift-hearts](examples/gift-hearts).

## Core concepts

**The item** is a folder with `lp-item.json`, a web page, and its files. It runs in an `<iframe>`
inside tidLIVE's overlay (the **host**) and talks to it only through this SDK.

**`lp-item.json`** says what the item is and what it needs: its id, name, category, price, the events
it wants, its permissions and its settings. `lp-creator validate` checks it.

**Events** arrive only for the types that `events` lists. Each has an `id`, a `type`, the `viewer`,
the `platform` and the time (`occurredAt`).

| Type                      | Extra fields                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `gift`                    | `giftId`, `giftName`, `quantity`, `unitValue`, `valueUnit`, and sometimes `giftValue`, `amount`, `membership`, `message` |
| `like`                    | `count`: likes in this burst                                                                                             |
| `comment`                 | `text`                                                                                                                   |
| `follow`, `share`, `join` | none                                                                                                                     |

**Permissions** are asked for in `permissions`. Without one, that part is off.

| Permission | What it allows                                                                          |
| ---------- | --------------------------------------------------------------------------------------- |
| `audio`    | Play sounds from the item's own files                                                   |
| `storage`  | Keep a little data between streams, with `widget.storage`                               |
| `speech`   | Have text read aloud, with `createSpeaker`. Needs `audio` too                           |
| `network`  | Reach the addresses in `networkAccess`. A person reviews this, and games cannot have it |

An item that uses `speech` or `network`, or receives `comment` or `join`, also needs a
`privacyPolicyUrl`: the address of your own privacy page.

**Settings** are fields that the streamer fills in: `text`, `textarea`, `number`, `boolean`, `color`,
`select`, `image`, `sound` and `gift-trigger`. You declare them, tidLIVE draws the form, and your code
gets the values.

**The sandbox** keeps streamers and viewers safe. Inside an item there is:

- no network: no `fetch`, no CDN, no remote fonts or images. Put every file in the item
- no inline code or styles: no `<script>…</script>`, `<style>`, `style="…"` or `onclick="…"` in HTML.
  Setting `element.style` from a script is fine
- no `eval`, no workers, no cookies, no `localStorage`

## Usage

### Gifts

`giftValue` is quantity × the value of one, in the platform's own unit. Use it for the size of an
effect. It is not money.

```ts
import { createWidget, giftValue } from '@tidlive/sdk';

const widget = createWidget();

widget.on('gift', (gift) => {
  // On a stream from several platforms, gift.giftValue compares them fairly when it is there.
  const value = gift.giftValue ?? giftValue(gift);
  document.body.style.setProperty('--size', String(1 + Math.log10(value + 1)));
});
```

### Comments

```ts
import { createWidget } from '@tidlive/sdk';

const widget = createWidget();

widget.on('comment', (comment, w) => {
  if (comment.text.trim().toLowerCase() === 'hello') {
    w.log('info', `${comment.viewer.displayName} said hello`);
  }
});
```

Add `"comment"` to `events`, and a `privacyPolicyUrl`. Show the display name only, never the
`handle` or `platformUserId`, and do not store what viewers write.

### Follows and likes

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

### Settings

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

### Storage

For things such as a best score. It is per installation, and it is not for data about viewers.

```ts
import { createWidget } from '@tidlive/sdk';

createWidget({
  async onLoad(w) {
    const streams = (await w.storage?.get<number>('streams')) ?? 0;
    await w.storage?.set('streams', streams + 1);
  },
});
```

`widget.storage` is `null` without the `storage` permission. One value holds up to 16 KB, all of them
64 KB. Events wait until `onLoad` has finished, so nothing is lost while you read.

### Sound and the streamer's volume

The streamer has one volume slider and one mute button for everything. The host cannot turn an item
down from outside, so ask `volume.gain()` every time a sound starts.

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

### Reading aloud

`createSpeaker` reads text with tidLIVE's voice or with the voice of the streamer's computer. The
streamer chooses which. You need no key and pay nothing.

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

- `done` (here `next`) is called when the next sentence may start. A new `speak` cuts off the sentence
  before it, so keep a queue.
- At most 200 characters are read, and a sentence needs at least one letter.
- Every sentence goes through a word filter. One that is refused is not read, and `done` is called as
  usual: do not leave it on the screen.
- Each channel has a daily limit that all its items share. Read only what viewers want to hear, and
  show the text on screen too.

### OBS and TikTok LIVE Studio

TikTok LIVE Studio forbids any other branding on screen: no logo, address, QR code, @name or "powered
by". Items that break this are refused in review.

```ts
import { createWidget } from '@tidlive/sdk';

createWidget({
  onLoad(w) {
    // 'obs' for OBS and other browser sources, 'tiktok' for TikTok LIVE Studio.
    document.body.dataset['mode'] = w.platformMode;
  },
});
```

An item that shows credits must be for OBS only: `"surfaces": ["obs"]` in `lp-item.json`.

### The streamer's phone

A game can be controlled from the phone. Declare `"phoneControl": { "kind": "targets" }`, say what the
phone shows, and listen.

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

`widget.phone` is `null` when the host has no phone page, so the game must work without it too.

## Testing

`@tidlive/sdk/testing` has a mock host. It speaks the real protocol and needs no browser. The sample
uses [Vitest](https://vitest.dev); any test runner works.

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

The host can also change settings (`updateSettings`), move the volume (`setVolume`), press the phone
(`phoneAction`) and answer for the voice (`speakState`):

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

## Try it on your computer

```sh
npx lp-creator dev
```

This starts a live simulator at <http://127.0.0.1:5178>. It has buttons for all six events, your
settings, a stand-in for tidLIVE's voice, and a log with the errors of the item and what it wrote with
`widget.log()`. It runs until you press `Ctrl+C`.

## Pack and submit

```sh
npx lp-creator validate      # the same automatic checks as the review
npx lp-creator pack          # writes com.example.gift-thanks-0.1.0.lpkg
```

1. Change `id`, `name` and `publisher` in `lp-item.json` to your own. The `id` stays the same in every
   later version.
2. Fix everything `validate` reports.
3. Upload the `.lpkg` file on the tidLIVE site, in the **Creator** menu, or send it with
   `npx lp-creator submit`.
4. The automatic checks run again, then a person looks at it. After approval, you press **Publish**.

The guides are on <https://developers.tidlive.com>: the rules for games, tokens for `submit`, and
prices.

## API overview

Every export has a comment that your editor shows. `W` is what `createWidget` returns.

### `@tidlive/sdk`

| Export                                      | What it is                                                      |
| ------------------------------------------- | --------------------------------------------------------------- |
| `createWidget(handlers?, options?)`         | Starts the item. Call it once                                   |
| `Widget`, `WidgetHandlers`, `WidgetOptions` | Types of what it returns and takes                              |
| `giftValue(gift)`                           | Quantity × value of one                                         |
| `isEvent(event, type)`                      | Checks the type of an event, for TypeScript too                 |
| `createSpeaker(widget)`                     | Reads text aloud                                                |
| `ItemSpeaker`, `SpeakOptions`               | Types of the speaker and of how to read                         |
| `createVolume(initial?)`                    | A volume of your own, for a class or a test                     |
| `gainFor(volume, own?)`                     | The sum behind `volume.gain()`                                  |
| `HostVolume`, `Volume`, `VolumeSource`      | Types of volumes                                                |
| `resolveAsset(path, base)`                  | What `W.asset()` uses: a safe address of a file in the item     |
| `LiveEvent`, `LiveEventType`, `EventOf`     | Types: any event, the names, and the event of one name          |
| `GiftEvent`, `LikeEvent`, `CommentEvent`    | Types of single events. For the rest, `EventOf<'follow'>`       |
| `Viewer`                                    | Type of the viewer in an event                                  |
| `SettingField`                              | Type of one field of `settings` in `lp-item.json`               |
| `Localized`                                 | Type of a text in Thai and English                              |
| `ItemInfo`, `ItemStorage`                   | Types of `W.item` and `W.storage`                               |
| `WidgetSpeech`, `WidgetPhone`               | Types of `W.speech` (use `createSpeaker` instead) and `W.phone` |
| `PhoneState`, `PhoneTarget`, `PhoneAction`  | Types of what the phone shows and sends                         |
| `PHONE_LIMITS`                              | How much the phone can show                                     |
| `EVENT_TYPES`                               | The six event names                                             |
| `PERMISSIONS`, `Permission`                 | The permissions, and their type                                 |
| `CATEGORIES`                                | The categories of items                                         |
| `LOCALES`, `Locale`                         | The languages, `th` and `en`                                    |
| `PLATFORM_MODES`, `PlatformMode`            | `obs` and `tiktok`                                              |
| `SPEECH_ENGINES`, `SpeechEngine`            | Whose voice the streamer chose                                  |
| `CAPABILITIES`, `Capability`                | What a host can offer: `speech`, `phone`                        |
| `LogLevel`                                  | Type of the first argument of `W.log()`                         |
| `JsonValue`                                 | Type of what storage and settings can hold                      |
| `SDK_VERSION`                               | The version of this SDK                                         |

For hosts and tools. An item does not need these:

| Export                                                            | What it is                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| `PROTOCOL_VERSION`, `PROTOCOL_LIMITS`                             | Version and limits of the messages between host and item   |
| `HostMessage`, `ItemMessage`, `Outgoing`                          | Types of the messages                                      |
| `hostMessage(m)`, `itemMessage(m)`                                | Add the envelope to a message                              |
| `parseHostMessage(data)`, `parseItemMessage(data)`, `ParseResult` | Check a message that came in                               |
| `SpeechRequest`, `SpeechState`                                    | Types of a sentence for the host, and of what became of it |
| `parentTransport(window?)`, `ItemTransport`                       | How messages travel. Tests pass the one of the mock host   |

### `W`, the widget

| Member                           | What it is                                                 |
| -------------------------------- | ---------------------------------------------------------- |
| `on(type, handler)`              | Listen to one event type. Returns a function that stops it |
| `settings()`                     | The current settings                                       |
| `t({ en, th })`                  | The text in the streamer's language                        |
| `asset(path)`                    | Address of a file in the item                              |
| `volume`                         | `gain(own?)`, `onChange(fn)`, `value`                      |
| `storage`                        | `get`, `set`, `remove`, or `null`                          |
| `phone`                          | `publish(state)`, `onAction(fn)`, or `null`                |
| `speech`, `speechEngine`         | Used by `createSpeaker`                                    |
| `item`, `locale`, `platformMode` | About this item and where it runs                          |
| `hostSdkVersion`                 | SDK version of the host                                    |
| `hasPermission(name)`            | Whether `lp-item.json` asked for it                        |
| `log(level, message)`            | A line for the simulator and the review                    |
| `loaded`, `whenLoaded()`         | Whether `onLoad` has finished                              |
| `destroy()`                      | Stop everything                                            |

### `@tidlive/sdk/testing`

| Export                                       | What it is                                                         |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `createMockHost(options?)`                   | A host for tests                                                   |
| `MockHost`, `MockHostOptions`                | Types of the host and its options                                  |
| `mockEvent`                                  | Makes events: `gift`, `like`, `comment`, `follow`, `share`, `join` |
| `simulateEvents(handlers, events, options?)` | All in one call; returns `{ widget, host }`                        |

## Troubleshooting

**No events arrive.** The type is missing from `events` in `lp-item.json`. Types that are not listed
are not sent.

**"The widget is not loaded yet".** `settings()`, `item` and `asset()` work from `onLoad` on. Do not
call them next to `createWidget()`; move that code into `onLoad` or an event handler.

**`widget.storage` is `null`, or nothing is read aloud.** The permission is missing. Storage needs
`"storage"`; reading aloud needs both `"audio"` and `"speech"`.

**It works in `dev`, and the sound is missing on the stream.** Add `"audio"` to `permissions`. If it is
there, check that you use `volume.gain()`, and that the streamer has not muted.

**The page has no style, or a script does not run.** The sandbox blocks code and styles inside HTML.
Move them to `.js` and `.css` files in the item.

**A library or font from a CDN does not load.** There is no network. Install it or put the file in the
item, with its licence.

**The layout is broken in OBS only.** OBS 30 is Chromium 103. `npx lp-creator validate` names the CSS
that does not work there.

## Versions and support

The package follows [Semantic Versioning](https://semver.org/), and every change is in the
[changelog](CHANGELOG.md). **Breaking** means that code which used the documented API stops compiling
or works differently: an export or a field is removed or renamed, a type accepts less, a default
changes, or an older Chromium than before is no longer supported. New exports, new optional fields and
new event types are not breaking, so ignore events you do not know. While the version is `0.x`, a
breaking change raises the middle number.

Your item carries its own copy of the SDK, so a new version changes nothing until you build and submit
again. `minSdkVersion` in `lp-item.json` is the oldest SDK version your item works with.

Questions and bugs: open an issue. Security problems: see [SECURITY.md](SECURITY.md). Want to change
something? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE), © tidLIVE. The licence is for the SDK, not for the items you make with it.
