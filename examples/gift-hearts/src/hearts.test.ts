import { mockEvent } from '@tidlive/sdk/testing';
import { describe, expect, it } from 'vitest';
import manifest from '../lp-item.json';
import {
  burstFor,
  DEFAULT_SETTINGS,
  giftLabel,
  heartSize,
  MAX_HEARTS,
  MAX_SIZE,
  MIN_SIZE,
  triggers,
  withDefaults,
} from './hearts.js';

describe('heartSize', () => {
  it('grows with gift value and stays within bounds', () => {
    expect(heartSize(0)).toBe(MIN_SIZE);
    expect(heartSize(1)).toBeLessThan(heartSize(30));
    expect(heartSize(30)).toBeLessThan(heartSize(1000));
    expect(heartSize(44_999 * 99)).toBe(MAX_SIZE);
    expect(heartSize(-5)).toBe(MIN_SIZE);
  });
});

describe('triggers', () => {
  it('respects the minimum value (quantity × unit value)', () => {
    const s = { ...DEFAULT_SETTINGS, minGiftValue: 10 };
    expect(triggers(mockEvent.gift({ unitValue: 1, quantity: 5 }), s)).toBe(false);
    expect(triggers(mockEvent.gift({ unitValue: 2, quantity: 5 }), s)).toBe(true);
  });

  it('applies the gift-trigger filter', () => {
    const s = { ...DEFAULT_SETTINGS, trigger: { minValue: 0, giftIds: ['galaxy'] } };
    expect(triggers(mockEvent.gift({ giftId: 'rose' }), s)).toBe(false);
    expect(triggers(mockEvent.gift({ giftId: 'galaxy', unitValue: 1000 }), s)).toBe(true);
    const min = { ...DEFAULT_SETTINGS, trigger: { minValue: 100, giftIds: [] } };
    expect(triggers(mockEvent.gift({ unitValue: 99 }), min)).toBe(false);
  });
});

describe('burstFor', () => {
  it('builds a burst in the streamer colour with a localized label', () => {
    const gift = mockEvent.gift({
      id: 'evt-1',
      giftName: 'Rose',
      quantity: 5,
      unitValue: 1,
      viewer: { displayName: 'นก' },
    });
    const burst = burstFor(gift, { ...DEFAULT_SETTINGS, heartColor: '#00ff00' }, 'th')!;
    expect(burst).toMatchObject({
      id: 'evt-1',
      color: '#00ff00',
      count: 5,
      label: 'นก ส่ง Rose ×5',
    });
    expect(burst.positions).toHaveLength(5);
    expect(burst.positions.every((x) => x >= 0 && x < 1)).toBe(true);
    // cosmetic spread is deterministic, never random
    expect(burstFor(gift, DEFAULT_SETTINGS, 'th')!.positions).toEqual(burst.positions);
  });

  it('caps the number of hearts and returns null when not triggered', () => {
    expect(burstFor(mockEvent.gift({ quantity: 99 }), DEFAULT_SETTINGS, 'en')!.count).toBe(
      MAX_HEARTS,
    );
    expect(burstFor(mockEvent.gift({ unitValue: 0 }), DEFAULT_SETTINGS, 'en')).toBeNull();
  });

  it('labels in English too', () => {
    const gift = mockEvent.gift({ giftName: 'Galaxy', viewer: { displayName: 'Arm' } });
    expect(giftLabel(gift, 'en')).toBe('Arm sent Galaxy ×1');
  });
});

describe('settings', () => {
  it('defaults match lp-item.json', () => {
    const fromManifest = Object.fromEntries(manifest.settings.map((f) => [f.key, f.default]));
    expect(fromManifest).toEqual(DEFAULT_SETTINGS);
  });

  it('fills missing or malformed values', () => {
    expect(withDefaults({ heartColor: 'red', sound: false })).toEqual({
      ...DEFAULT_SETTINGS,
      sound: false,
    });
  });
});
