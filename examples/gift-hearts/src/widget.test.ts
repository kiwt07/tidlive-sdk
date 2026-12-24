import { createMockHost, mockEvent, type MockHostOptions } from '@tidlive/sdk/testing';
import { describe, expect, it } from 'vitest';
import type { HeartBurst } from './hearts.js';
import { startGiftHearts, type HeartsStage } from './widget.js';

const BASE = 'https://items.example/com.example.gift-hearts/1.0.0/index.html';

async function run(options: MockHostOptions = {}) {
  const bursts: HeartBurst[] = [];
  const sounds: string[] = [];
  const volumes: number[] = [];
  const stage: HeartsStage = {
    show: (b) => bursts.push(b),
    playSound: (url, volume) => {
      sounds.push(url);
      volumes.push(volume);
    },
  };
  const host = createMockHost({
    item: {
      id: 'com.example.gift-hearts',
      version: '1.0.0',
      events: ['gift'],
      permissions: ['audio'],
    },
    assetBase: BASE,
    locale: 'en',
    ...options,
  });
  const widget = startGiftHearts(stage, { transport: host.transport });
  await host.settle();
  await widget.whenLoaded();
  return { host, widget, bursts, sounds, volumes };
}

describe('gift hearts widget (mock host)', () => {
  it('floats hearts and plays the bundled pop for a qualifying gift', async () => {
    const { host, bursts, sounds } = await run({
      settings: {
        heartColor: '#3366ff',
        minGiftValue: 5,
        sound: true,
        trigger: { minValue: 0, giftIds: [] },
      },
    });
    await host.simulateEvents([
      mockEvent.gift({ unitValue: 1, quantity: 2 }),
      mockEvent.gift({ giftName: 'Doughnut', unitValue: 30, viewer: { displayName: 'Nok' } }),
      mockEvent.like(50),
    ]);
    expect(bursts).toHaveLength(1);
    expect(bursts[0]).toMatchObject({ color: '#3366ff', label: 'Nok sent Doughnut ×1' });
    expect(sounds).toEqual(['https://items.example/com.example.gift-hearts/1.0.0/assets/pop.wav']);
    expect(host.logs[0]?.message).toContain('gift hearts 1.0.0 loaded');
    expect(host.errors).toEqual([]);
    expect(host.rejected).toEqual([]);
  });

  it("plays the pop at the host's volume", async () => {
    const { host, volumes } = await run({ volume: { level: 50, muted: false } });
    await host.simulateEvents([mockEvent.gift({ unitValue: 30 })]);
    host.setVolume({ level: 50, muted: true });
    await host.simulateEvents([mockEvent.gift({ unitValue: 30 })]);
    expect(volumes).toEqual([0.5, 0]);
  });

  it('stays silent when sound is off or the audio permission is missing', async () => {
    const off = await run({
      settings: {
        heartColor: '#ff4d8d',
        minGiftValue: 1,
        sound: false,
        trigger: { minValue: 0, giftIds: [] },
      },
    });
    await off.host.simulateEvents([mockEvent.gift()]);
    expect(off.bursts).toHaveLength(1);
    expect(off.sounds).toEqual([]);

    const noAudio = await run({ item: { events: ['gift'], permissions: [] } });
    await noAudio.host.simulateEvents([mockEvent.gift()]);
    expect(noAudio.bursts).toHaveLength(1);
    expect(noAudio.sounds).toEqual([]);
  });

  it('reacts to settings changes while on screen', async () => {
    const { host, bursts } = await run();
    host.updateSettings({
      heartColor: '#00ff00',
      minGiftValue: 1,
      sound: false,
      trigger: { minValue: 0, giftIds: ['galaxy'] },
    });
    await host.simulateEvents([
      mockEvent.gift({ giftId: 'rose' }),
      mockEvent.gift({ giftId: 'galaxy' }),
    ]);
    expect(bursts.map((b) => b.color)).toEqual(['#00ff00']);
  });
});
