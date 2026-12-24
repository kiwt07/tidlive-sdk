import type { GiftEvent, LiveEvent, LiveEventType } from './events.js';

/** The live event of one type, e.g. `EventOf<'gift'>`. */
export type EventOf<K extends LiveEventType> = Extract<LiveEvent, { type: K }>;

/**
 * Total platform value of a gift (quantity × value of one gift), in the
 * platform's own unit (TikTok diamonds etc.). Use it to size effects only:
 * it is never money.
 */
export function giftValue(event: GiftEvent): number {
  return event.quantity * event.unitValue;
}

/** Narrowing helper: `if (isEvent(e, 'gift')) e.giftName`. */
export function isEvent<K extends LiveEventType>(event: LiveEvent, type: K): event is EventOf<K> {
  return event.type === type;
}

const SAFE_ASSET = /^(?!\/)(?!.*\.\.)(?!.*\/\/)[\w./-]+$/;

/**
 * Resolves a path inside the item bundle (e.g. `sounds/pop.wav`) to a URL.
 * Absolute URLs, `..` and protocol tricks are rejected: items may only load
 * their own reviewed files.
 */
export function resolveAsset(path: string, base: string): string {
  if (!SAFE_ASSET.test(path)) throw new Error(`asset path must be relative to the bundle: ${path}`);
  const url = new URL(path, base);
  const baseUrl = new URL(base);
  if (url.origin !== baseUrl.origin) throw new Error(`asset escapes the bundle: ${path}`);
  return url.href;
}
