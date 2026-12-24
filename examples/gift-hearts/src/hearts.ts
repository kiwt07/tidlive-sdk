/**
 * Pure logic of the Gift hearts effect: which gifts trigger it and how big
 * the burst is. No DOM, no clock, no randomness, so it is easy to test.
 */
import { giftValue, type GiftEvent, type Locale } from '@tidlive/sdk';

export interface GiftTrigger {
  /** Minimum total gift value (quantity × unit value). */
  minValue: number;
  /** Only these gift ids; empty = any gift. */
  giftIds: string[];
}

/** Mirrors the `settings` fields in lp-item.json. */
export interface HeartsSettings {
  heartColor: string;
  minGiftValue: number;
  sound: boolean;
  trigger: GiftTrigger;
}

export const DEFAULT_SETTINGS: HeartsSettings = {
  heartColor: '#ff4d8d',
  minGiftValue: 1,
  sound: true,
  trigger: { minValue: 0, giftIds: [] },
};

export interface HeartBurst {
  id: string;
  color: string;
  /** Heart size in CSS pixels. */
  size: number;
  count: number;
  /** Horizontal start of each heart, 0..1 (derived from the event id: cosmetic, not random). */
  positions: number[];
  label: string;
}

export const MIN_SIZE = 24;
export const MAX_SIZE = 160;
export const MAX_HEARTS = 12;

/** Bigger gifts → bigger hearts, on a log scale so a Universe does not fill the screen. */
export function heartSize(value: number): number {
  const size = MIN_SIZE + 16 * Math.log2(1 + Math.max(0, value));
  return Math.round(Math.min(MAX_SIZE, size));
}

export function triggers(event: GiftEvent, settings: HeartsSettings): boolean {
  const value = giftValue(event);
  if (value < settings.minGiftValue || value < settings.trigger.minValue) return false;
  const ids = settings.trigger.giftIds;
  return ids.length === 0 || ids.includes(event.giftId);
}

export function giftLabel(event: GiftEvent, locale: Locale): string {
  const name = event.viewer.displayName || event.viewer.handle;
  return locale === 'th'
    ? `${name} ส่ง ${event.giftName} ×${event.quantity}`
    : `${name} sent ${event.giftName} ×${event.quantity}`;
}

/** FNV-1a: stable pseudo-positions from the event id. */
function spread(seed: string, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    let h = 0x811c9dc5;
    for (const ch of `${seed}:${i}`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193);
    }
    out.push(((h >>> 0) % 1000) / 1000);
  }
  return out;
}

export function burstFor(
  event: GiftEvent,
  settings: HeartsSettings,
  locale: Locale,
): HeartBurst | null {
  if (!triggers(event, settings)) return null;
  const count = Math.min(MAX_HEARTS, Math.max(1, event.quantity));
  return {
    id: event.id,
    color: settings.heartColor,
    size: heartSize(giftValue(event)),
    count,
    positions: spread(event.id, count),
    label: giftLabel(event, locale),
  };
}

const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Settings arrive from the host already validated; this guards against partial objects in previews. */
export function withDefaults(raw: Partial<HeartsSettings>): HeartsSettings {
  return {
    heartColor:
      typeof raw.heartColor === 'string' && COLOR.test(raw.heartColor)
        ? raw.heartColor
        : DEFAULT_SETTINGS.heartColor,
    minGiftValue:
      typeof raw.minGiftValue === 'number' ? raw.minGiftValue : DEFAULT_SETTINGS.minGiftValue,
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
    trigger: raw.trigger ?? DEFAULT_SETTINGS.trigger,
  };
}
