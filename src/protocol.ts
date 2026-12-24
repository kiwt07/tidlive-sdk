/**
 * The versioned postMessage protocol between the sandbox host (overlay, web
 * preview, `lp-creator dev`) and a marketplace item running in a sandboxed
 * iframe.
 *
 * Every message carries `lp: PROTOCOL_VERSION`. A side that sees a different
 * version ignores the message. Prior art: Twitch Extension Helper (host owns
 * the channel, extension only talks to its parent) and StreamElements custom
 * widgets (`onWidgetLoad` with field values, then `onEventReceived`).
 *
 * Handshake:
 *   item → host  ready {sdkVersion}
 *   host → item  volume {volume}   (before init, so `onLoad` has it; then on every change)
 *   host → item  init {item, settings, locale, sdkVersion, platformMode?, capabilities?,
 *                      speechEngine?}
 *   host → item  event {event} … settings {settings} … ping {seq}
 *   item → host  pong {seq} | log | error | storage_get | storage_set
 *   host → item  storage_result {requestId, ok, value?, error?}
 *   item → host  speak {requestId, text, lang, rate, volume} | speak_stop {requestId?}
 *   host → item  speak_state {requestId, state}   (only when init.capabilities has 'speech')
 *   item → host  phone_state {state}    (these two only when init.capabilities has 'phone')
 *   host → item  phone_action {action}
 *
 * A type an item does not know is ignored, but a field it does not know makes it refuse the
 * whole message. A host that adds optional `init` fields must therefore also post an `init`
 * without them; the item uses the first it accepts.
 * What can be a message of its own should be one, like `volume`.
 */
import type { LiveEvent } from './events.js';
import {
  array,
  boolean,
  custom,
  discriminated,
  enumOf,
  type Infer,
  json,
  literal,
  number,
  object,
  optional,
  record,
  string,
  type Validator,
} from './validate.js';
import { PhoneActionValidator, PhoneStateValidator } from './phone.js';
import type { HostVolume } from './volume.js';

/** Version of the messages between host and item. A side that sees another one ignores it. */
export const PROTOCOL_VERSION = 1;

/** The event types that `events` in lp-item.json can list. */
export const EVENT_TYPES = ['gift', 'like', 'comment', 'follow', 'share', 'join'] as const;
/** Host features an item can use only when `init.capabilities` offers them. */
export const CAPABILITIES = ['speech', 'phone'] as const;
/** One of {@link CAPABILITIES}. */
export type Capability = (typeof CAPABILITIES)[number];
export const SPEECH_STATES = ['started', 'ended', 'blocked', 'failed'] as const;
/** What became of a sentence that the host was asked to read. */
export type SpeechState = (typeof SPEECH_STATES)[number];
export const SPEECH_LANGS = ['th', 'en'] as const;
/**
 * The voice of the items that speak, chosen per channel by the streamer. `createSpeaker` follows it.
 * - `web`:  the computer's own voices first (also when nothing is sent).
 * - `host`: tidLIVE's voice (`widget.speech`) first, the computer's when that cannot read.
 */
export const SPEECH_ENGINES = ['web', 'host'] as const;
/** One of {@link SPEECH_ENGINES}. */
export type SpeechEngine = (typeof SPEECH_ENGINES)[number];

/** One sentence for the host to read. `createSpeaker` makes these for you. */
export interface SpeechRequest {
  /** 1-200 characters. */
  text: string;
  lang: 'th' | 'en';
  /** Speed, 0.5-2. */
  rate: number;
  /** The item's own volume, 0-1. */
  volume: number;
}

/**
 * What `permissions` in lp-item.json can ask for. Everything else is denied.
 * - `audio`:   play sounds from the item's own files
 * - `storage`: a small key/value store per installation (`widget.storage`)
 * - `network`: requests to the origins in `networkAccess`, after a human review; not for games
 * - `speech`:  have text read aloud (`createSpeaker`); needs `audio` and a privacy policy
 */
export const PERMISSIONS = ['audio', 'storage', 'network', 'speech'] as const;
/** One of {@link PERMISSIONS}. */
export type Permission = (typeof PERMISSIONS)[number];
/** What `category` in lp-item.json can be. */
export const CATEGORIES = ['game', 'effect', 'alert', 'widget', 'overlay-theme'] as const;
/** The languages of the streamer's pages. */
export const LOCALES = ['th', 'en'] as const;
/** One of {@link LOCALES}. */
export type Locale = (typeof LOCALES)[number];

/**
 * Where the item is on screen right now.
 * - `obs`:    OBS or another browser source. Creator branding is allowed.
 * - `tiktok`: TikTok LIVE Studio. The item **must not render any third-party branding**:
 *             no logo, URL, domain, QR code, "powered by", @handle, social link or
 *             watermark (TikTok LIVE Studio forbids them).
 */
export const PLATFORM_MODES = ['obs', 'tiktok'] as const;
/** One of {@link PLATFORM_MODES}. */
export type PlatformMode = (typeof PLATFORM_MODES)[number];

/** Limits shared by host and item so both reject the same oversized input. */
export const PROTOCOL_LIMITS = {
  logMessageChars: 2000,
  errorStackChars: 8000,
  storageKeyPattern: /^[A-Za-z0-9_.-]{1,64}$/,
  storageValueBytes: 16 * 1024,
  settingsBytes: 64 * 1024,
  /** Code points, not UTF-16 units. */
  speechTextChars: 200,
} as const;

const env = { lp: literal(PROTOCOL_VERSION) };
const seq = number({ int: true, min: 0, max: Number.MAX_SAFE_INTEGER });
const requestId = number({ int: true, min: 0, max: Number.MAX_SAFE_INTEGER });
const settings = record(json({ maxBytes: PROTOCOL_LIMITS.settingsBytes }), { maxKeys: 40 });
const storageKey = string({ pattern: PROTOCOL_LIMITS.storageKeyPattern });

const hostVolume: Validator<HostVolume> = object({
  level: number({ min: 0, max: 100 }),
  muted: boolean(),
});

const localized = object({
  th: optional(string({ max: 200 })),
  en: string({ max: 200 }),
});

export const ItemInfoValidator = object({
  id: string({ max: 100 }),
  version: string({ max: 50 }),
  name: localized,
  category: enumOf(CATEGORIES),
  events: array(enumOf(EVENT_TYPES), { max: EVENT_TYPES.length }),
  permissions: array(enumOf(PERMISSIONS), { max: PERMISSIONS.length }),
});
/** The part of its lp-item.json that an item sees at runtime. */
export type ItemInfo = Infer<typeof ItemInfoValidator>;

const knownEventTypes: ReadonlySet<unknown> = new Set(EVENT_TYPES);
/**
 * Events come from the host, which already validated them against the full
 * `LiveEventSchema`; the item only checks the envelope so the SDK stays small.
 */
const liveEvent = custom(
  (input): input is LiveEvent =>
    typeof input === 'object' &&
    input !== null &&
    knownEventTypes.has((input as { type?: unknown }).type) &&
    typeof (input as { id?: unknown }).id === 'string',
  'expected a live event',
);

export const HostMessageValidator = discriminated('type', {
  init: object({
    ...env,
    type: literal('init'),
    item: ItemInfoValidator,
    settings,
    locale: enumOf(LOCALES),
    sdkVersion: string({ max: 32 }),
    /** Base URL for `asset()`; defaults to the item document's own URL. */
    assetBase: optional(string({ max: 2000 })),
    /** Absent from hosts older than this field; the SDK then reports `obs`. */
    platformMode: optional(enumOf(PLATFORM_MODES)),
    /** Host features on offer. Absent from older hosts and when nothing is offered. */
    capabilities: optional(array(enumOf(CAPABILITIES), { max: CAPABILITIES.length })),
    /** The streamer's choice of voice. Absent from older hosts and when the streamer chose nothing. */
    speechEngine: optional(enumOf(SPEECH_ENGINES)),
  }),
  event: object({ ...env, type: literal('event'), event: liveEvent }),
  settings: object({ ...env, type: literal('settings'), settings }),
  /** Hosts older than this message send none; the item then plays at full volume. */
  volume: object({ ...env, type: literal('volume'), volume: hostVolume }),
  ping: object({ ...env, type: literal('ping'), seq }),
  storage_result: object({
    ...env,
    type: literal('storage_result'),
    requestId,
    ok: boolean(),
    value: optional(json({ maxBytes: PROTOCOL_LIMITS.storageValueBytes })),
    error: optional(string({ max: 200 })),
  }),
  speak_state: object({
    ...env,
    type: literal('speak_state'),
    requestId,
    state: enumOf(SPEECH_STATES),
  }),
  phone_action: object({ ...env, type: literal('phone_action'), action: PhoneActionValidator }),
});
/** A message from the host to the item. */
export type HostMessage = Infer<typeof HostMessageValidator>;

export const ItemMessageValidator = discriminated('type', {
  ready: object({ ...env, type: literal('ready'), sdkVersion: string({ max: 32 }) }),
  pong: object({ ...env, type: literal('pong'), seq }),
  log: object({
    ...env,
    type: literal('log'),
    level: enumOf(['debug', 'info', 'warn', 'error']),
    message: string({ max: PROTOCOL_LIMITS.logMessageChars }),
  }),
  error: object({
    ...env,
    type: literal('error'),
    message: string({ max: PROTOCOL_LIMITS.logMessageChars }),
    stack: optional(string({ max: PROTOCOL_LIMITS.errorStackChars })),
  }),
  storage_get: object({ ...env, type: literal('storage_get'), requestId, key: storageKey }),
  /** `value: null` deletes the key. */
  storage_set: object({
    ...env,
    type: literal('storage_set'),
    requestId,
    key: storageKey,
    value: json({ maxBytes: PROTOCOL_LIMITS.storageValueBytes }),
  }),
  speak: object({
    ...env,
    type: literal('speak'),
    requestId,
    text: string({ min: 1, maxCodePoints: PROTOCOL_LIMITS.speechTextChars }),
    lang: enumOf(SPEECH_LANGS),
    rate: number({ min: 0.5, max: 2 }),
    volume: number({ min: 0, max: 1 }),
  }),
  /** No `requestId` stops every request of this item. */
  speak_stop: object({ ...env, type: literal('speak_stop'), requestId: optional(requestId) }),
  phone_state: object({ ...env, type: literal('phone_state'), state: PhoneStateValidator }),
});
/** A message from the item to the host. */
export type ItemMessage = Infer<typeof ItemMessageValidator>;
/** `debug`, `info`, `warn` or `error`. */
export type LogLevel = Extract<ItemMessage, { type: 'log' }>['level'];

/** Distributive Omit, so `Outgoing<HostMessage>` stays a discriminated union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A message before the `lp` envelope field is added. */
export type Outgoing<M> = DistributiveOmit<M, 'lp'>;

/** Adds the envelope to a message of the host. For hosts and tests. */
export function hostMessage(message: Outgoing<HostMessage>): HostMessage {
  return { lp: PROTOCOL_VERSION, ...message };
}

/** Adds the envelope to a message of the item. `createWidget` does it for you. */
export function itemMessage(message: Outgoing<ItemMessage>): ItemMessage {
  return { lp: PROTOCOL_VERSION, ...message };
}

/** A checked message, or why it was refused. */
export type ParseResult<M> = { ok: true; message: M } | { ok: false; error: string };

/** Checks a message that came from the host. `createWidget` does it for you. */
export function parseHostMessage(data: unknown): ParseResult<HostMessage> {
  const r = HostMessageValidator(data);
  return r.ok ? { ok: true, message: r.value } : { ok: false, error: r.error };
}

/** Used by the host on every message from the (untrusted) item frame. */
export function parseItemMessage(data: unknown): ParseResult<ItemMessage> {
  const r = ItemMessageValidator(data);
  return r.ok ? { ok: true, message: r.value } : { ok: false, error: r.error };
}
