import { describe, expect, it } from 'vitest';
import { hostMessage, parseHostMessage } from './protocol.js';
import { createMockHost, type MockHostOptions } from './testing.js';
import { createVolume, gainFor, type HostVolume } from './volume.js';
import { createWidget } from './widget.js';

describe('gainFor', () => {
  it('multiplies the own level by the host level, and is 0 when muted', () => {
    expect(gainFor({ level: 50, muted: false }, 0.8)).toBe(0.4);
    expect(gainFor({ level: 30, muted: false })).toBe(0.3);
    expect(gainFor({ level: 100, muted: true }, 0.8)).toBe(0);
  });

  it('never leaves 0-1, whatever it is given', () => {
    expect(gainFor({ level: 400, muted: false }, 3)).toBe(1);
    expect(gainFor({ level: -5, muted: false })).toBe(0);
    expect(gainFor({ level: 100, muted: false }, -1)).toBe(0);
    expect(gainFor({ level: 100, muted: false }, Number.NaN)).toBe(1);
    // Unknown must not mean loud on a live stream.
    for (const level of [Number.NaN, Infinity]) expect(gainFor({ level, muted: false })).toBe(0);
  });
});

describe('createVolume', () => {
  it('starts at full volume', () => {
    const volume = createVolume();
    expect(volume.value).toEqual({ level: 100, muted: false });
    expect(volume.gain()).toBe(1);
  });

  it('set changes the gain and notifies until unsubscribed', () => {
    const volume = createVolume({ level: 80, muted: false });
    const seen: HostVolume[] = [];
    const off = volume.onChange((v) => seen.push(v));
    volume.set({ level: 50, muted: false });
    expect(volume.gain(0.8)).toBe(0.4);
    volume.set({ level: 50, muted: true });
    expect(volume.gain(0.8)).toBe(0);
    off();
    volume.set({ level: 10, muted: false });
    expect(seen).toEqual([
      { level: 50, muted: false },
      { level: 50, muted: true },
    ]);
  });

  it.each([Number.NaN, Infinity, -Infinity])('level %s keeps the level it had', (level) => {
    const volume = createVolume({ level: 30, muted: false });
    let calls = 0;
    volume.onChange(() => (calls += 1));
    volume.set({ level, muted: false });
    expect(volume.value).toEqual({ level: 30, muted: false });
    expect(calls).toBe(0);
    // The mute button still counts.
    volume.set({ level, muted: true });
    expect(volume.value).toEqual({ level: 30, muted: true });
  });

  it('starts silent when the volume it is given is broken, full only when there is none', () => {
    for (const level of [Number.NaN, Infinity]) {
      expect(createVolume({ level, muted: false }).value).toEqual({ level: 0, muted: false });
    }
    expect(createVolume(undefined).value).toEqual({ level: 100, muted: false });
  });

  it('does not notify when nothing changed', () => {
    const volume = createVolume();
    let calls = 0;
    volume.onChange(() => (calls += 1));
    volume.set({ level: 100, muted: false });
    expect(calls).toBe(0);
  });
});

describe('volume in the protocol', () => {
  it('accepts a volume message and refuses a level outside 0-100', () => {
    const ok = hostMessage({ type: 'volume', volume: { level: 40, muted: false } });
    expect(parseHostMessage(ok)).toEqual({ ok: true, message: ok });
    for (const level of [-1, 101, Number.NaN]) {
      expect(parseHostMessage({ lp: 1, type: 'volume', volume: { level, muted: false } }).ok).toBe(
        false,
      );
    }
  });
});

describe('volume and init', () => {
  it('init carries no volume: it has a message of its own', () => {
    const init = hostMessage({
      type: 'init',
      item: {
        id: 'com.example.a',
        version: '1.0.0',
        name: { en: 'A' },
        category: 'effect',
        events: [],
        permissions: [],
      },
      settings: {},
      locale: 'th',
      sdkVersion: '0.1.0',
    });
    expect(parseHostMessage(init).ok).toBe(true);
    expect(parseHostMessage({ ...init, volume: { level: 40, muted: false } }).ok).toBe(false);
  });
});

describe('widget.volume and widget.speechEngine', () => {
  const start = async (options: MockHostOptions = {}) => {
    const host = createMockHost(options);
    const atLoad: number[] = [];
    const widget = createWidget(
      { onLoad: (w) => void atLoad.push(w.volume.gain()) },
      { transport: host.transport, captureErrors: false },
    );
    const before = widget.volume.gain();
    await host.settle();
    await widget.whenLoaded();
    return { host, widget, atLoad, before };
  };

  it('has the volume sent before init in onLoad, then follows volume messages', async () => {
    const { host, widget, atLoad, before } = await start({ volume: { level: 40, muted: false } });
    expect(before).toBe(1);
    expect(atLoad).toEqual([0.4]);
    const seen: HostVolume[] = [];
    widget.volume.onChange((v) => seen.push(v));
    host.setVolume({ level: 70, muted: true });
    await host.settle();
    expect(widget.volume.value).toEqual({ level: 70, muted: true });
    expect(widget.volume.gain()).toBe(0);
    expect(seen).toEqual([{ level: 70, muted: true }]);
  });

  it('plays at full volume under a host that never sends one', async () => {
    const { widget, atLoad } = await start();
    expect(atLoad).toEqual([1]);
    expect(widget.volume.value).toEqual({ level: 100, muted: false });
    expect(widget.speechEngine).toBeNull();
  });

  it('a listener that throws is reported and does not break the item', async () => {
    const { host, widget } = await start();
    widget.volume.onChange(() => {
      throw new Error('bad listener');
    });
    host.setVolume({ level: 10, muted: false });
    await host.settle();
    expect(host.errors.map((e) => e.message)).toEqual(['bad listener']);
    expect(widget.volume.gain()).toBe(0.1);
  });

  it('reads the speech engine the streamer chose', async () => {
    const { widget } = await start({ speechEngine: 'host' });
    expect(widget.speechEngine).toBe('host');
  });
});
