import { describe, expect, it, vi } from 'vitest';
import { createWidget, giftValue, type JsonValue, type LiveEvent } from './index.js';
import { createMockHost, mockEvent, simulateEvents } from './testing.js';

describe('createWidget', () => {
  it('loads with settings and locale before delivering events', async () => {
    const order: string[] = [];
    const { widget, host } = await simulateEvents<{ color: string }>(
      {
        async onLoad(w) {
          await Promise.resolve();
          order.push(`load:${w.settings().color}:${w.locale}`);
        },
        onEvent(e) {
          order.push(`event:${e.type}`);
        },
      },
      [mockEvent.like(3), mockEvent.gift()],
      { settings: { color: '#ff0000' }, locale: 'en' },
    );
    expect(widget.loaded).toBe(true);
    expect(order).toEqual(['load:#ff0000:en', 'event:like', 'event:gift']);
    expect(host.received[0]).toMatchObject({ type: 'ready', sdkVersion: '0.1.1' });
    expect(host.rejected).toEqual([]);
  });

  it('queues events that arrive while onLoad is still running', async () => {
    const host = createMockHost();
    const seen: string[] = [];
    let finish!: () => void;
    const widget = createWidget(
      {
        onLoad: () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
        onEvent: (e) => seen.push(e.id),
      },
      { transport: host.transport },
    );
    await host.settle();
    host.emit(mockEvent.gift({ id: 'early' }));
    await host.settle();
    expect(seen).toEqual([]);
    finish();
    await widget.whenLoaded();
    expect(seen).toEqual(['early']);
  });

  it('offers typed per-event handlers and gift value helper', async () => {
    const values: number[] = [];
    const host = createMockHost({ item: { events: ['gift', 'like'] } });
    const widget = createWidget({}, { transport: host.transport });
    const off = widget.on('gift', (gift) => values.push(giftValue(gift)));
    await host.simulateEvents([
      mockEvent.gift({ quantity: 5, unitValue: 2 }),
      mockEvent.like(10),
      mockEvent.comment('not subscribed'),
    ]);
    off();
    await host.simulateEvents([mockEvent.gift({ unitValue: 99 })]);
    expect(values).toEqual([10]);
  });

  it('reports handler errors to the host instead of crashing', async () => {
    const seen: LiveEvent[] = [];
    const { host } = await simulateEvents(
      {
        onEvent(e) {
          if (e.type === 'like') throw new Error('boom');
          seen.push(e);
        },
      },
      [mockEvent.like(), mockEvent.follow()],
    );
    expect(seen).toHaveLength(1);
    expect(host.errors[0]?.message).toBe('boom');
  });

  it('answers pings, forwards logs and settings changes', async () => {
    const changes: JsonValue[] = [];
    const { widget, host } = await simulateEvents(
      { onSettingsChange: (s) => changes.push(s) },
      [],
      { settings: { size: 1 } },
    );
    expect(await host.ping()).toBe(true);
    widget.log('info', 'hello');
    host.updateSettings({ size: 2 });
    await host.settle();
    expect(host.logs).toEqual([{ level: 'info', message: 'hello' }]);
    expect(changes).toEqual([{ size: 2 }]);
    expect(widget.settings()).toEqual({ size: 2 });
  });

  it('resolves bundle assets and refuses paths outside the bundle', async () => {
    const { widget } = await simulateEvents({}, [], {
      assetBase: 'https://items.example/com.example.x/1.0.0/index.html',
    });
    expect(widget.asset('sounds/pop.wav')).toBe(
      'https://items.example/com.example.x/1.0.0/sounds/pop.wav',
    );
    expect(() => widget.asset('../other/secret.js')).toThrow();
    expect(() => widget.asset('https://evil.example/x.js')).toThrow();
    expect(() => widget.asset('/root.js')).toThrow();
    expect(() => widget.asset('//evil.example/x.js')).toThrow();
  });

  it('picks the Thai or English string', async () => {
    const th = await simulateEvents({}, [], { locale: 'th' });
    const en = await simulateEvents({}, [], { locale: 'en' });
    expect(th.widget.t({ th: 'สวัสดี', en: 'Hello' })).toBe('สวัสดี');
    expect(en.widget.t({ th: 'สวัสดี', en: 'Hello' })).toBe('Hello');
    expect(th.widget.t({ en: 'Only English' })).toBe('Only English');
  });

  it('reports the platform mode so items can hide branding in TikTok LIVE Studio', async () => {
    const tiktok = await simulateEvents({}, [], { platformMode: 'tiktok' });
    expect(tiktok.widget.platformMode).toBe('tiktok');
    expect(tiktok.host.rejected).toEqual([]);
    const obs = await simulateEvents({}, [], { platformMode: 'obs' });
    expect(obs.widget.platformMode).toBe('obs');
    // Hosts that predate the field send no mode; the SDK reports `obs`.
    const old = await simulateEvents({}, []);
    expect(old.widget.platformMode).toBe('obs');
  });

  it('throws when settings are read before load', () => {
    const host = createMockHost();
    const widget = createWidget({}, { transport: host.transport });
    expect(() => widget.settings()).toThrow(/not loaded/);
  });
});

describe('storage', () => {
  it('is null without the storage permission', async () => {
    const { widget } = await simulateEvents({}, []);
    expect(widget.storage).toBeNull();
  });

  it('round-trips values and enforces the quota', async () => {
    const { widget, host } = await simulateEvents({}, [], {
      item: { permissions: ['storage'] },
      storageQuotaBytes: 40,
    });
    const storage = widget.storage!;
    await storage.set('best', { score: 3 });
    expect(await storage.get('best')).toEqual({ score: 3 });
    await expect(storage.set('big', 'x'.repeat(100))).rejects.toThrow(/quota/);
    await storage.remove('best');
    expect(await storage.get('best')).toBeUndefined();
    expect(host.storage.size).toBe(0);
    await expect(storage.set('bad key!', 1)).rejects.toThrow(/storage keys/);
  });

  it('times out when the host never answers', async () => {
    vi.useFakeTimers();
    try {
      const listeners: ((d: unknown) => void)[] = [];
      const widget = createWidget(
        {},
        {
          storageTimeoutMs: 100,
          transport: {
            send(m) {
              if (m.type === 'ready') {
                queueMicrotask(() => {
                  for (const l of listeners)
                    l({
                      lp: 1,
                      type: 'init',
                      item: {
                        id: 'com.example.x',
                        version: '1.0.0',
                        name: { en: 'X' },
                        category: 'widget',
                        events: ['gift'],
                        permissions: ['storage'],
                      },
                      settings: {},
                      locale: 'th',
                      sdkVersion: '0.1.1',
                    });
                });
              }
            },
            listen(h) {
              listeners.push(h);
              return () => undefined;
            },
          },
        },
      );
      await widget.whenLoaded();
      const pending = widget.storage!.get('k');
      vi.advanceTimersByTime(100);
      await expect(pending).rejects.toThrow(/timed out/);
    } finally {
      vi.useRealTimers();
    }
  });
  describe('speech', () => {
    const request = { text: 'สวัสดี', lang: 'th', rate: 1, volume: 1 } as const;
    const start = async (capabilities?: readonly 'speech'[]) => {
      const host = createMockHost(capabilities ? { capabilities } : {});
      const widget = createWidget({}, { transport: host.transport, captureErrors: false });
      await host.settle();
      await widget.whenLoaded();
      return { host, widget };
    };

    it('is null without the capability', async () => {
      const { widget } = await start();
      expect(widget.speech).toBeNull();
    });

    it('posts speak with incrementing ids and delivers states for that id only', async () => {
      const { host, widget } = await start(['speech']);
      const a: string[] = [];
      const b: string[] = [];
      const idA = widget.speech!.speak(request, (s) => a.push(s));
      host.speakState(idA, 'started');
      host.speakState(idA, 'ended');
      await host.settle();
      const idB = widget.speech!.speak(request, (s) => b.push(s));
      expect(idB).toBe(idA + 1);
      host.speakState(idA, 'started');
      host.speakState(idB, 'started');
      await host.settle();
      expect(host.received.filter((m) => m.type === 'speak').map((m) => m.requestId)).toEqual([
        idA,
        idB,
      ]);
      expect(a).toEqual(['started', 'ended']);
      expect(b).toEqual(['started']);
      expect(host.rejected).toEqual([]);
    });

    it('a new speak supersedes the previous request locally, like the host', async () => {
      const { host, widget } = await start(['speech']);
      const a: string[] = [];
      const idA = widget.speech!.speak(request, (s) => a.push(s));
      widget.speech!.speak(request, () => undefined);
      host.speakState(idA, 'started');
      await host.settle();
      expect(a).toEqual([]);
    });

    it('throws on a request the host would reject', async () => {
      const { host, widget } = await start(['speech']);
      expect(() => widget.speech!.speak({ ...request, text: '' }, () => undefined)).toThrow(
        RangeError,
      );
      expect(() => widget.speech!.speak({ ...request, rate: 3 }, () => undefined)).toThrow(
        RangeError,
      );
      expect(() =>
        widget.speech!.speak({ ...request, text: '\u{1D4D0}'.repeat(200) }, () => undefined),
      ).not.toThrow();
      await host.settle();
      expect(host.rejected).toEqual([]);
    });

    it('drops a late state after stop(id) and sends speak_stop', async () => {
      const { host, widget } = await start(['speech']);
      const seen: string[] = [];
      const id = widget.speech!.speak(request, (s) => seen.push(s));
      host.speakState(id, 'started');
      await host.settle();
      widget.speech!.stop(id);
      host.speakState(id, 'ended');
      await host.settle();
      expect(seen).toEqual(['started']);
      expect(host.received.at(-1)).toMatchObject({ type: 'speak_stop', requestId: id });
    });

    it('stop() without an id stops everything', async () => {
      const { host, widget } = await start(['speech']);
      const seen: string[] = [];
      const id = widget.speech!.speak(request, (s) => seen.push(s));
      widget.speech!.stop();
      host.speakState(id, 'started');
      await host.settle();
      expect(seen).toEqual([]);
      const last = host.received.at(-1);
      expect(last).toMatchObject({ type: 'speak_stop' });
      expect(last).not.toHaveProperty('requestId');
    });
  });
});
