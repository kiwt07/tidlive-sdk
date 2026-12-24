/**
 * In-process mock host for unit-testing items without a browser or iframe.
 * It speaks the real protocol (messages are validated on both sides) and
 * delivers them asynchronously, like postMessage, so call `await host.settle()`
 * after acting.
 */
import type { GiftEvent, LiveEvent } from './events.js';
import type { PhoneAction, PhoneState } from './phone.js';
import {
  hostMessage,
  parseItemMessage,
  PROTOCOL_LIMITS,
  type HostMessage,
  type ItemInfo,
  type Capability,
  type ItemMessage,
  type Locale,
  type LogLevel,
  type Outgoing,
  type PlatformMode,
  type SpeechEngine,
} from './protocol.js';
import type { JsonValue } from './validate.js';
import { SDK_VERSION } from './version.js';
import type { HostVolume } from './volume.js';
import { createWidget, type ItemTransport, type Widget, type WidgetHandlers } from './widget.js';

/** What the mock host tells the item, and what it offers. */
export interface MockHostOptions {
  /** Parts of lp-item.json, e.g. `{ permissions: ['storage'] }`. */
  item?: Partial<ItemInfo>;
  settings?: Record<string, JsonValue>;
  locale?: Locale;
  /** Sent in `init`; omitted (the SDK then reports `obs`) when not given. */
  platformMode?: PlatformMode;
  /** Base URL that `asset()` resolves against. */
  assetBase?: string;
  /** Initial storage contents (only reachable with the `storage` permission). */
  storage?: Record<string, JsonValue>;
  /** Total bytes the item may store, like the real host. */
  storageQuotaBytes?: number;
  /** Host features offered in `init`; omitted when empty. */
  capabilities?: readonly Capability[];
  /** The streamer's volume, sent before `init`; not sent (full volume) when not given. */
  volume?: HostVolume;
  /** Sent in `init`; omitted when not given. */
  speechEngine?: SpeechEngine;
}

/** The mock host: act on the item, then look at what it did. */
export interface MockHost {
  /** Pass to `createWidget(handlers, { transport })`. */
  readonly transport: ItemTransport;
  /** True after the item said `ready` and received `init`. */
  readonly ready: boolean;
  /** Every valid message the item sent, in order. */
  readonly received: ItemMessage[];
  readonly logs: { level: LogLevel; message: string }[];
  readonly errors: { message: string; stack?: string }[];
  /** Protocol violations: messages that failed validation. */
  readonly rejected: string[];
  readonly storage: Map<string, JsonValue>;
  /** Post a `speak_state` to the item, like the real host does. */
  speakState(requestId: number, state: 'started' | 'ended' | 'blocked' | 'failed'): void;
  /** Every state the item published for the phone, in order (needs `capabilities: ['phone']`). */
  readonly phoneStates: PhoneState[];
  /** The streamer presses a target on the phone. */
  phoneAction(action: PhoneAction): void;
  /** Send one event, filtered by `item.events` like the real host. */
  emit(event: LiveEvent): void;
  simulateEvents(events: readonly LiveEvent[]): Promise<void>;
  updateSettings(settings: Record<string, JsonValue>): void;
  /** The streamer moves the volume slider or mutes. */
  setVolume(volume: HostVolume): void;
  /** Sends a ping and resolves true when the item answers. */
  ping(): Promise<boolean>;
  /** Wait until queued messages (and short async handlers) have run. */
  settle(): Promise<void>;
}

const DEFAULT_ITEM: ItemInfo = {
  id: 'com.example.test-item',
  version: '0.0.0',
  name: { en: 'Test item' },
  category: 'effect',
  events: ['gift', 'like', 'comment', 'follow', 'share', 'join'],
  permissions: [],
};

/**
 * A host for tests, without a browser.
 *
 * ```ts
 * const host = createMockHost({ settings: { color: '#ff4d8d' } });
 * const widget = createWidget({}, { transport: host.transport });
 * await host.settle();
 * ```
 */
export function createMockHost(options: MockHostOptions = {}): MockHost {
  const item: ItemInfo = { ...DEFAULT_ITEM, ...options.item };
  let settings = options.settings ?? {};
  const quota = options.storageQuotaBytes ?? 64 * 1024;
  const itemListeners = new Set<(data: unknown) => void>();
  const received: ItemMessage[] = [];
  const logs: MockHost['logs'] = [];
  const errors: MockHost['errors'] = [];
  const rejected: string[] = [];
  const phoneStates: PhoneState[] = [];
  const storage = new Map<string, JsonValue>(Object.entries(options.storage ?? {}));
  let ready = false;
  let seq = 0;
  const pongs = new Set<number>();

  const toItem = (message: Outgoing<HostMessage>) => {
    const data = structuredClone(hostMessage(message));
    queueMicrotask(() => {
      for (const listener of itemListeners) listener(data);
    });
  };

  const storageBytes = (except: string) => {
    let total = 0;
    for (const [k, v] of storage) if (k !== except) total += k.length + JSON.stringify(v).length;
    return total;
  };

  const handle = (message: ItemMessage) => {
    received.push(message);
    switch (message.type) {
      case 'ready':
        if (ready) return;
        ready = true;
        if (options.volume) toItem({ type: 'volume', volume: options.volume });
        toItem({
          type: 'init',
          item,
          settings,
          locale: options.locale ?? 'th',
          sdkVersion: SDK_VERSION,
          ...(options.assetBase ? { assetBase: options.assetBase } : {}),
          ...(options.platformMode ? { platformMode: options.platformMode } : {}),
          ...(options.capabilities?.length ? { capabilities: [...options.capabilities] } : {}),
          ...(options.speechEngine ? { speechEngine: options.speechEngine } : {}),
        });
        return;
      case 'pong':
        pongs.add(message.seq);
        return;
      case 'log':
        logs.push({ level: message.level, message: message.message });
        return;
      case 'error':
        errors.push(
          message.stack
            ? { message: message.message, stack: message.stack }
            : { message: message.message },
        );
        return;
      case 'storage_get':
      case 'storage_set': {
        const { requestId } = message;
        if (!item.permissions.includes('storage')) {
          toItem({
            type: 'storage_result',
            requestId,
            ok: false,
            error: 'storage permission not granted',
          });
          return;
        }
        if (message.type === 'storage_get') {
          const value = storage.get(message.key);
          toItem({
            type: 'storage_result',
            requestId,
            ok: true,
            ...(value === undefined ? {} : { value }),
          });
          return;
        }
        if (message.value === null) {
          storage.delete(message.key);
        } else {
          const size = message.key.length + JSON.stringify(message.value).length;
          if (storageBytes(message.key) + size > quota) {
            toItem({
              type: 'storage_result',
              requestId,
              ok: false,
              error: 'storage quota exceeded',
            });
            return;
          }
          storage.set(message.key, message.value);
        }
        toItem({ type: 'storage_result', requestId, ok: true });
        return;
      }
      case 'speak':
      case 'speak_stop':
        // Recorded in `received`; the test plays the host's answer with `speakState`.
        return;
      case 'phone_state':
        phoneStates.push(message.state);
        return;
    }
  };

  const transport: ItemTransport = {
    send(message) {
      const data = structuredClone(message);
      queueMicrotask(() => {
        const parsed = parseItemMessage(data);
        if (parsed.ok) handle(parsed.message);
        else rejected.push(parsed.error);
      });
    },
    listen(handler) {
      itemListeners.add(handler);
      return () => itemListeners.delete(handler);
    },
  };

  const settle = async () => {
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };

  return {
    transport,
    get ready() {
      return ready;
    },
    received,
    logs,
    errors,
    rejected,
    storage,
    speakState(requestId, state) {
      toItem({ type: 'speak_state', requestId, state });
    },
    phoneStates,
    phoneAction(action) {
      toItem({ type: 'phone_action', action });
    },
    emit(event) {
      if (item.events.includes(event.type)) toItem({ type: 'event', event });
    },
    async simulateEvents(events) {
      await settle();
      for (const event of events) this.emit(event);
      await settle();
    },
    updateSettings(next) {
      const size = JSON.stringify(next).length;
      if (size > PROTOCOL_LIMITS.settingsBytes) throw new Error('settings too large');
      settings = next;
      toItem({ type: 'settings', settings: next });
    },
    setVolume(volume) {
      toItem({ type: 'volume', volume });
    },
    async ping() {
      const current = ++seq;
      toItem({ type: 'ping', seq: current });
      await settle();
      return pongs.has(current);
    },
    settle,
  };
}

/**
 * One-call test helper: mounts `handlers` on a mock host, waits for load,
 * plays `events` and returns both sides for assertions.
 */
export async function simulateEvents<S extends object = Record<string, JsonValue>>(
  handlers: WidgetHandlers<S>,
  events: readonly LiveEvent[],
  options: MockHostOptions = {},
): Promise<{ widget: Widget<S>; host: MockHost }> {
  const host = createMockHost(options);
  const widget = createWidget<S>(handlers, { transport: host.transport, captureErrors: false });
  await host.settle();
  await widget.whenLoaded();
  await host.simulateEvents(events);
  return { widget, host };
}

let counter = 0;
const base = (overrides: { viewer?: Partial<LiveEvent['viewer']>; id?: string }) => {
  counter += 1;
  const name = overrides.viewer?.displayName ?? 'Viewer';
  return {
    id: overrides.id ?? `mock-${counter}`,
    channelId: 'mock-channel',
    platform: 'mock' as const,
    occurredAt: new Date(Date.UTC(2026, 0, 1, 0, 0, counter % 60)).toISOString(),
    viewer: {
      platformUserId: `viewer-${name.toLowerCase().replace(/\W+/g, '-')}`,
      handle: name.toLowerCase().replace(/\W+/g, '_') || 'viewer',
      displayName: name,
      ...overrides.viewer,
    },
  };
};

type Common = { id?: string; viewer?: Partial<LiveEvent['viewer']> };

/** Factories for valid {@link LiveEvent}s in tests. */
export const mockEvent = {
  gift(
    opts: Common &
      Partial<Pick<GiftEvent, 'giftId' | 'giftName' | 'quantity' | 'unitValue' | 'valueUnit'>> = {},
  ): GiftEvent {
    return {
      ...base(opts),
      type: 'gift',
      // A catalogue name, like the real host sends.
      giftId: opts.giftId ?? 'rose',
      giftName: opts.giftName ?? 'Rose',
      quantity: opts.quantity ?? 1,
      unitValue: opts.unitValue ?? 1,
      valueUnit: opts.valueUnit ?? 'mock',
    };
  },
  like(count = 1, opts: Common = {}): LiveEvent {
    return { ...base(opts), type: 'like', count };
  },
  comment(text: string, opts: Common = {}): LiveEvent {
    return { ...base(opts), type: 'comment', text };
  },
  follow(opts: Common = {}): LiveEvent {
    return { ...base(opts), type: 'follow' };
  },
  share(opts: Common = {}): LiveEvent {
    return { ...base(opts), type: 'share' };
  },
  join(opts: Common = {}): LiveEvent {
    return { ...base(opts), type: 'join' };
  },
};
