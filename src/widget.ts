import type { LiveEvent, LiveEventType } from './events.js';
import { resolveAsset, type EventOf } from './helpers.js';
import {
  cutPhoneTexts,
  latestOnly,
  parsePhoneState,
  PHONE_LIMITS,
  type PhoneAction,
  type PhoneState,
} from './phone.js';
import {
  itemMessage,
  parseHostMessage,
  PROTOCOL_LIMITS,
  type HostMessage,
  type ItemInfo,
  type ItemMessage,
  type Locale,
  type LogLevel,
  type Outgoing,
  type Permission,
  type PlatformMode,
  type SpeechEngine,
  type SpeechRequest,
  type SpeechState,
} from './protocol.js';
import type { JsonValue } from './validate.js';
import { SDK_VERSION } from './version.js';
import { createVolume, type VolumeSource } from './volume.js';

/** How the item talks to its host. The default posts to `window.parent`. */
export interface ItemTransport {
  send(message: ItemMessage): void;
  /** Subscribe to raw inbound data; returns an unsubscribe function. */
  listen(handler: (data: unknown) => void): () => void;
}

/**
 * Transport for a real item document inside the sandboxed iframe. Only
 * messages whose `source` is the parent window are accepted, and the host
 * origin is pinned on the first one.
 */
export function parentTransport(self: Window = window): ItemTransport {
  let hostOrigin: string | null = null;
  return {
    send(message) {
      if (self.parent === self) return;
      self.parent.postMessage(message, hostOrigin ?? '*');
    },
    listen(handler) {
      const onMessage = (e: MessageEvent<unknown>) => {
        if (e.source !== self.parent || self.parent === self) return;
        if (hostOrigin === null) hostOrigin = e.origin;
        else if (e.origin !== hostOrigin) return;
        handler(e.data);
      };
      self.addEventListener('message', onMessage);
      return () => {
        self.removeEventListener('message', onMessage);
      };
    },
  };
}

/** Small per-installation key/value store. Needs the `storage` permission. */
export interface ItemStorage {
  /** The stored value, or `undefined` when there is none. */
  get<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  /** Keys: 1-64 of `A-Z a-z 0-9 _ . -`. A value may be 16 KB as JSON. */
  set(key: string, value: JsonValue): Promise<void>;
  remove(key: string): Promise<void>;
}

/** tidLIVE's voice as the host offers it. Use `createSpeaker`, which also falls back. */
export interface WidgetSpeech {
  /** Returns the request id; onState is called for that id only, never after stop(id). */
  speak(request: SpeechRequest, onState: (state: SpeechState) => void): number;
  /** No id: stop everything this item asked for. */
  stop(requestId?: number): void;
}

/** The streamer's phone. Needs `"phoneControl"` in the manifest. */
export interface WidgetPhone {
  /**
   * What the phone shows from now on. Call it after every change: a state equal to the last one is
   * not sent, and fast changes are joined (the newest always goes out). Texts that are too long are
   * cut; anything else out of bounds throws.
   */
  publish(state: PhoneState): void;
  /** The streamer pressed a target. Called once per press; returns an unsubscribe function. */
  onAction(handler: (action: PhoneAction) => void): () => void;
}

/** A text in Thai and English, for {@link Widget.t}. */
export interface Localized {
  th?: string;
  en: string;
}

/** What `createWidget` calls. An error thrown in a handler is reported to the host, not lost. */
export interface WidgetHandlers<S> {
  /** Called once with settings and locale, before any event (StreamElements `onWidgetLoad`). */
  onLoad?: (widget: Widget<S>) => void | Promise<void>;
  /** Every live event the manifest subscribed to (StreamElements `onEventReceived`). */
  onEvent?: (event: LiveEvent, widget: Widget<S>) => void;
  /** The streamer changed a setting while the item is on screen. */
  onSettingsChange?: (settings: Readonly<S>, widget: Widget<S>) => void;
}

/** The second argument of `createWidget`. An item on a stream needs none of it. */
export interface WidgetOptions {
  /** Defaults to {@link parentTransport}. Tests pass a mock host's transport. */
  transport?: ItemTransport;
  /** Report uncaught errors of the item document to the host. Default: true with the default transport. */
  captureErrors?: boolean;
  /** A `storage` request with no answer by then is rejected. Default: 5000. */
  storageTimeoutMs?: number;
  /** Events before `onLoad` finishes wait in a queue of this many, then the oldest go. Default: 100. */
  maxQueuedEvents?: number;
}

/** What `createWidget` returns: everything an item can know and do. `S` is your settings type. */
export interface Widget<S> {
  /** True once `onLoad` has finished. */
  readonly loaded: boolean;
  /** Resolves when `onLoad` has finished. */
  whenLoaded(): Promise<void>;
  /** Manifest subset of this item. Throws before load. */
  readonly item: ItemInfo;
  /** The streamer's language; `th` before load. */
  readonly locale: Locale;
  /**
   * `tiktok` when the item is shown in TikTok LIVE Studio, otherwise `obs` (also before load
   * and with hosts that do not send it).
   *
   * **In `tiktok` mode the item must render no third-party branding at all**: no logo, URL,
   * domain, QR code, "powered by", @handle, social link or watermark. TikTok LIVE Studio
   * forbids them and the streamer's account takes the penalty. Review rejects TikTok items
   * whose bundle shows any of these, so keep credits for `obs` mode only:
   *
   * ```ts
   * if (widget.platformMode === 'obs') showCredits();
   * ```
   */
  readonly platformMode: PlatformMode;
  /** SDK version of the host runtime. */
  readonly hostSdkVersion: string;
  /** Current settings (defaults applied by the host). */
  settings<T = S>(): Readonly<T>;
  /** URL of a file inside the item bundle. */
  asset(path: string): string;
  /** `null` unless the manifest requested the `storage` permission. */
  readonly storage: ItemStorage | null;
  /** Whether lp-item.json asked for this permission. */
  hasPermission(permission: Permission): boolean;
  /**
   * tidLIVE's voice. `null` before init, without the `speech` permission, and while the host cannot
   * offer it. `createSpeaker(widget)` uses it and falls back to the computer's voice.
   */
  readonly speech: WidgetSpeech | null;
  /**
   * The streamer's phone as a remote control. `null` before init, unless the manifest declares
   * `phoneControl`, and on a host that has no phone page.
   */
  readonly phone: WidgetPhone | null;
  /**
   * The streamer's volume slider and mute. Play every sound at `volume.gain(own)`, asked for at
   * the moment it starts, and use `volume.onChange` for sounds that are already playing. Full
   * volume before load and with hosts that do not send one.
   */
  readonly volume: VolumeSource;
  /**
   * The voice that the streamer chose for this channel; `null` when the host does not say.
   * `createSpeaker(widget)` follows it.
   */
  readonly speechEngine: SpeechEngine | null;
  /** Typed per-event subscription; returns an unsubscribe function. */
  on<K extends LiveEventType>(
    type: K,
    handler: (event: EventOf<K>, widget: Widget<S>) => void,
  ): () => void;
  /** Pick the Thai or English string for the streamer's locale. */
  t(text: Localized): string;
  /** Send a log line to the host (shown in `lp-creator dev` and the review report). */
  log(level: LogLevel, message: string): void;
  /** Stop listening. Pending `storage` requests are rejected. */
  destroy(): void;
}

type InitMessage = Extract<HostMessage, { type: 'init' }>;
type AnyHandler<S> = (event: LiveEvent, widget: Widget<S>) => void;

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function describeError(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return error.stack
      ? { message: error.message, stack: error.stack }
      : { message: error.message };
  }
  return { message: typeof error === 'string' ? error : 'Unknown error' };
}

/**
 * Entry point for every marketplace item.
 *
 * ```ts
 * const widget = createWidget<MySettings>({
 *   onLoad(w) { … w.settings().color … },
 * });
 * widget.on('gift', (gift) => burst(giftValue(gift)));
 * ```
 */
export function createWidget<S extends object = Record<string, JsonValue>>(
  handlers: WidgetHandlers<S> = {},
  options: WidgetOptions = {},
): Widget<S> {
  const usesParent = options.transport === undefined;
  const transport = options.transport ?? parentTransport();
  const storageTimeoutMs = options.storageTimeoutMs ?? 5000;
  const maxQueued = options.maxQueuedEvents ?? 100;

  let init: InitMessage | null = null;
  let currentSettings: Record<string, JsonValue> = {};
  let loaded = false;
  let destroyed = false;
  const queue: LiveEvent[] = [];
  const listeners = new Map<LiveEventType, Set<AnyHandler<S>>>();
  const pending = new Map<
    number,
    {
      resolve: (v: JsonValue | undefined) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  let nextRequestId = 1;
  const volume = createVolume();
  const speechListeners = new Map<number, (state: SpeechState) => void>();
  const phoneListeners = new Set<(action: PhoneAction) => void>();
  let resolveLoaded!: () => void;
  const loadedPromise = new Promise<void>((resolve) => {
    resolveLoaded = resolve;
  });

  const send = (message: Outgoing<ItemMessage>) => {
    if (!destroyed) transport.send(itemMessage(message));
  };

  const reportError = (error: unknown) => {
    const { message, stack } = describeError(error);
    send({
      type: 'error',
      message: truncate(message, PROTOCOL_LIMITS.logMessageChars),
      ...(stack ? { stack: truncate(stack, PROTOCOL_LIMITS.errorStackChars) } : {}),
    });
  };

  const guard = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      reportError(error);
    }
  };

  const requireInit = (): InitMessage => {
    if (!init)
      throw new Error('The widget is not loaded yet; use it inside onLoad or event handlers.');
    return init;
  };

  const request = (message: Outgoing<ItemMessage> & { requestId: number }) =>
    new Promise<JsonValue | undefined>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(message.requestId);
        reject(new Error('storage request timed out'));
      }, storageTimeoutMs);
      pending.set(message.requestId, { resolve, reject, timer });
      send(message);
    });

  const checkKey = (key: string) => {
    if (!PROTOCOL_LIMITS.storageKeyPattern.test(key)) {
      throw new Error('storage keys are 1-64 characters of A-Z, a-z, 0-9, _ . -');
    }
  };

  const storage: ItemStorage = {
    async get<T extends JsonValue = JsonValue>(key: string) {
      checkKey(key);
      return (await request({ type: 'storage_get', requestId: nextRequestId++, key })) as
        T | undefined;
    },
    async set(key, value) {
      checkKey(key);
      const text = JSON.stringify(value);
      if (text.length > PROTOCOL_LIMITS.storageValueBytes) {
        throw new Error(`storage values are limited to ${PROTOCOL_LIMITS.storageValueBytes} bytes`);
      }
      await request({ type: 'storage_set', requestId: nextRequestId++, key, value });
    },
    async remove(key) {
      checkKey(key);
      await request({ type: 'storage_set', requestId: nextRequestId++, key, value: null });
    },
  };

  const speech: WidgetSpeech = {
    speak(request, onState) {
      const length = Array.from(request.text).length;
      if (length < 1 || length > PROTOCOL_LIMITS.speechTextChars) {
        throw new RangeError(`speech text must be 1-${PROTOCOL_LIMITS.speechTextChars} characters`);
      }
      if (!(request.rate >= 0.5 && request.rate <= 2)) throw new RangeError('speech rate is 0.5-2');
      if (!(request.volume >= 0 && request.volume <= 1)) {
        throw new RangeError('speech volume is 0-1');
      }
      // The host keeps one active request per item, so earlier ones are over.
      speechListeners.clear();
      const requestId = nextRequestId++;
      speechListeners.set(requestId, onState);
      send({
        type: 'speak',
        requestId,
        text: request.text,
        lang: request.lang,
        rate: request.rate,
        volume: request.volume,
      });
      return requestId;
    },
    stop(requestId) {
      if (requestId === undefined) speechListeners.clear();
      else speechListeners.delete(requestId);
      send(requestId === undefined ? { type: 'speak_stop' } : { type: 'speak_stop', requestId });
    },
  };

  let sentPhoneState = '';
  const phoneStates = latestOnly<PhoneState>(PHONE_LIMITS.stateGapMs, (state) => {
    const text = JSON.stringify(state);
    if (text === sentPhoneState) return;
    sentPhoneState = text;
    send({ type: 'phone_state', state });
  });
  const phone: WidgetPhone = {
    publish(state) {
      const r = parsePhoneState(cutPhoneTexts(state));
      if (!r.ok) throw new RangeError(`phone state: ${r.error}`);
      if (!destroyed) phoneStates.push(r.value);
    },
    onAction(handler) {
      // Wrapped, so one function subscribed twice is two subscriptions.
      const listener = (action: PhoneAction) => {
        handler(action);
      };
      phoneListeners.add(listener);
      return () => {
        phoneListeners.delete(listener);
      };
    },
  };

  const deliver = (event: LiveEvent) => {
    if (handlers.onEvent) {
      const onEvent = handlers.onEvent;
      guard(() => {
        onEvent(event, widget);
      });
    }
    for (const handler of listeners.get(event.type) ?? []) {
      guard(() => {
        handler(event, widget);
      });
    }
  };

  const load = async (message: InitMessage) => {
    init = message;
    currentSettings = message.settings;
    try {
      await handlers.onLoad?.(widget);
    } catch (error) {
      reportError(error);
    }
    loaded = true;
    resolveLoaded();
    for (const event of queue.splice(0)) deliver(event);
  };

  const onData = (data: unknown) => {
    if (destroyed) return;
    const parsed = parseHostMessage(data);
    if (!parsed.ok) return;
    const message = parsed.message;
    switch (message.type) {
      case 'init':
        if (init === null) void load(message);
        break;
      case 'event':
        if (!loaded) {
          if (queue.length >= maxQueued) queue.shift();
          queue.push(message.event);
        } else {
          deliver(message.event);
        }
        break;
      case 'settings':
        currentSettings = message.settings;
        if (loaded && handlers.onSettingsChange) {
          const onSettingsChange = handlers.onSettingsChange;
          guard(() => {
            onSettingsChange(currentSettings as unknown as S, widget);
          });
        }
        break;
      case 'volume':
        volume.set(message.volume);
        break;
      case 'ping':
        send({ type: 'pong', seq: message.seq });
        break;
      case 'storage_result': {
        const req = pending.get(message.requestId);
        if (!req) break;
        pending.delete(message.requestId);
        clearTimeout(req.timer);
        if (message.ok) req.resolve(message.value);
        else req.reject(new Error(message.error ?? 'storage request failed'));
        break;
      }
      case 'speak_state': {
        const listener = speechListeners.get(message.requestId);
        if (!listener) break;
        if (message.state !== 'started') speechListeners.delete(message.requestId);
        guard(() => {
          listener(message.state);
        });
        break;
      }
      case 'phone_action':
        for (const listener of [...phoneListeners]) {
          guard(() => {
            listener(message.action);
          });
        }
        break;
    }
  };

  const widget: Widget<S> = {
    get loaded() {
      return loaded;
    },
    whenLoaded: () => loadedPromise,
    get item() {
      return requireInit().item;
    },
    get locale() {
      return init?.locale ?? 'th';
    },
    get platformMode() {
      return init?.platformMode ?? 'obs';
    },
    get hostSdkVersion() {
      return requireInit().sdkVersion;
    },
    settings<T = S>() {
      requireInit();
      return currentSettings as unknown as Readonly<T>;
    },
    asset(path) {
      const base = requireInit().assetBase ?? globalThis.location.href;
      return resolveAsset(path, base);
    },
    get storage() {
      return init?.item.permissions.includes('storage') ? storage : null;
    },
    get speech() {
      return init?.capabilities?.includes('speech') ? speech : null;
    },
    get phone() {
      return init?.capabilities?.includes('phone') ? phone : null;
    },
    volume: {
      get value() {
        return volume.value;
      },
      gain: (own) => volume.gain(own),
      onChange: (fn) =>
        volume.onChange((v) => {
          guard(() => {
            fn(v);
          });
        }),
    },
    get speechEngine() {
      return init?.speechEngine ?? null;
    },
    hasPermission(permission) {
      return init?.item.permissions.includes(permission) ?? false;
    },
    on(type, handler) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      const h = handler as AnyHandler<S>;
      set.add(h);
      return () => {
        listeners.get(type)?.delete(h);
      };
    },
    t(text) {
      return (this.locale === 'th' ? text.th : undefined) ?? text.en;
    },
    log(level, message) {
      send({ type: 'log', level, message: truncate(message, PROTOCOL_LIMITS.logMessageChars) });
    },
    destroy() {
      destroyed = true;
      unlisten();
      removeErrorCapture();
      for (const req of pending.values()) {
        clearTimeout(req.timer);
        req.reject(new Error('widget destroyed'));
      }
      pending.clear();
      speechListeners.clear();
      phoneStates.stop();
      phoneListeners.clear();
    },
  };

  let removeErrorCapture = () => {
    /* nothing captured */
  };
  if ((options.captureErrors ?? usesParent) && typeof window !== 'undefined') {
    const onError = (e: ErrorEvent) => {
      reportError(e.error ?? e.message);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      reportError(e.reason);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    removeErrorCapture = () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }

  const unlisten = transport.listen(onData);
  send({ type: 'ready', sdkVersion: SDK_VERSION });
  return widget;
}
