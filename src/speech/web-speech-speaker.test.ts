import { createVolume } from '../volume.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSynth, type FakeUtterance } from './fakes.js';
import { createWebSpeechSpeaker } from './web-speech-speaker.js';

const OPTIONS = { lang: 'th-TH', rate: 1, volume: 0.8 };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('speaks at its own volume times the host volume', () => {
  const { scope, spoken } = fakeSynth();
  const host = createVolume();
  const speaker = createWebSpeechSpeaker(scope, host);
  const done = vi.fn();
  speaker.speak('หนึ่ง', OPTIONS, done);
  host.set({ level: 50, muted: false });
  speaker.speak('สอง', OPTIONS, done);
  host.set({ level: 50, muted: true });
  speaker.speak('สาม', OPTIONS, done);
  expect(spoken.map((u) => u.volume)).toEqual([0.8, 0.4, 0]);
  expect(speaker.engine).toBe('web');
});

it('muting cuts off the sentence that is being read', () => {
  const { scope, spoken, synth } = fakeSynth();
  const host = createVolume();
  const done = vi.fn();
  createWebSpeechSpeaker(scope, host).speak('ยาวมาก', OPTIONS, done);
  spoken[0]!.onstart!();
  host.set({ level: 30, muted: false });
  expect(synth.cancels).toBe(0);
  host.set({ level: 30, muted: true });
  expect(synth.cancels).toBe(1);
  expect(done).toHaveBeenCalledTimes(1);
  spoken[0]!.onerror!();
  expect(done).toHaveBeenCalledTimes(1);
});

it('muting before the sentence starts cuts it off when it does', () => {
  const { scope, spoken, synth } = fakeSynth();
  const host = createVolume();
  const onStart = vi.fn();
  createWebSpeechSpeaker(scope, host).speak('ช้า', { ...OPTIONS, onStart }, () => undefined);
  host.set({ level: 100, muted: true });
  expect(synth.cancels).toBe(0);
  spoken[0]!.onstart!();
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(synth.cancels).toBe(1);
});

it('moves on when the browser never says the sentence ended', () => {
  const { scope } = fakeSynth();
  const done = vi.fn();
  createWebSpeechSpeaker(scope).speak('ค้าง', OPTIONS, done);
  vi.advanceTimersByTime(10_000);
  expect(done).toHaveBeenCalledTimes(1);
});

it.each([
  [
    'the browser refuses it',
    (u: FakeUtterance) => {
      u.onerror!();
    },
  ],
  ['nothing happens until the watchdog', () => vi.advanceTimersByTime(10_000)],
])('a sentence that ends without starting is unspoken: %s', (_label, fail) => {
  const { scope, spoken } = fakeSynth();
  const seen: string[] = [];
  createWebSpeechSpeaker(scope).speak(
    'หาย',
    { ...OPTIONS, onStart: () => seen.push('start'), onUnspoken: () => seen.push('unspoken') },
    () => seen.push('done'),
  );
  fail(spoken[0]!);
  expect(seen).toEqual(['unspoken', 'done']);
});

it('the watchdog cancels a sentence that has not started, also when it starts later', () => {
  const { scope, spoken, synth } = fakeSynth();
  const onStart = vi.fn();
  createWebSpeechSpeaker(scope).speak('ช้ามาก', { ...OPTIONS, onStart }, () => undefined);
  vi.advanceTimersByTime(10_000);
  expect(synth.cancels).toBe(1);
  spoken[0]!.onstart!();
  expect(synth.cancels).toBe(2);
  expect(onStart).not.toHaveBeenCalled();
});

it('a sentence that fails after it started was heard: not unspoken', () => {
  const { scope, spoken } = fakeSynth();
  const onUnspoken = vi.fn();
  const done = vi.fn();
  createWebSpeechSpeaker(scope).speak('ครึ่ง', { ...OPTIONS, onUnspoken }, done);
  spoken[0]!.onstart!();
  spoken[0]!.onerror!();
  expect(done).toHaveBeenCalledTimes(1);
  expect(onUnspoken).not.toHaveBeenCalled();
});

it('is a safe no-op where speechSynthesis is missing', () => {
  const speaker = createWebSpeechSpeaker({});
  const done = vi.fn();
  const onUnspoken = vi.fn();
  speaker.speak('x', { ...OPTIONS, onUnspoken }, done);
  expect(speaker.available).toBe(false);
  expect(onUnspoken).toHaveBeenCalledTimes(1);
  expect(done).toHaveBeenCalledTimes(1);
});

it('a voice that starts late still has its full time: the watchdog counts again from there', async () => {
  const { scope, heard } = fakeSynth({ reads: () => ({ startMs: 3_900, readMs: 4_000 }) });
  createWebSpeechSpeaker(scope).speak('ช้า', OPTIONS, () => undefined);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(heard).toEqual(['+ช้า', 'ช้า']);
});

describe.each([
  ['sends an error event', true],
  ['sends nothing', false],
])('one queue for the page, a browser that %s after cancel()', (_label, eventOnCancel) => {
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  /** `A` never starts, the others start after 0.5 s and take 8 s. */
  const reads = (text: string) => ({ startMs: text === 'A' ? null : 500, readMs: 8_000 });
  const LONG = 'B'.repeat(40);

  it('a cancelled sentence is over: no done, no caption, no watchdog, no volume', async () => {
    const { scope, synth, heard } = fakeSynth({ eventOnCancel, reads });
    const host = createVolume();
    const speaker = createWebSpeechSpeaker(scope, host);
    const seen: string[] = [];
    const note = (what: string) => () => void seen.push(what);
    speaker.speak(
      'A',
      { ...OPTIONS, onStart: note('start'), onUnspoken: note('unspoken') },
      note('done'),
    );
    await wait(1_000);
    speaker.cancel();
    await wait(1_000);
    speaker.speak(LONG, OPTIONS, note('B done'));
    await wait(20_000);
    expect(heard).toEqual([`+${LONG}`, LONG]);
    expect(seen).toEqual(['B done']);
    host.set({ level: 100, muted: true });
    expect(synth.cancels).toBe(1);
  });

  it('a cancelled sentence that starts later is cut, and the one that waits is read', async () => {
    const { scope, spoken, heard, startLate } = fakeSynth({ eventOnCancel, reads });
    const speaker = createWebSpeechSpeaker(scope);
    const seen: string[] = [];
    speaker.speak('A', OPTIONS, () => seen.push('A done'));
    speaker.cancel();
    speaker.speak(
      LONG,
      { ...OPTIONS, onStart: () => seen.push('start'), onUnspoken: () => seen.push('unspoken') },
      () => seen.push('done'),
    );
    await wait(300);
    startLate(spoken[0]!);
    await wait(20_000);
    expect(heard).toEqual(['+A', '-A', `+${LONG}`, LONG]);
    expect(seen).toEqual(['start', 'done']);
  });

  it('that happens once for a sentence: the second time it is handed back', async () => {
    const { scope, spoken, heard, startLate } = fakeSynth({ eventOnCancel, reads });
    const speaker = createWebSpeechSpeaker(scope);
    const seen: string[] = [];
    speaker.speak('A', OPTIONS, () => undefined);
    speaker.cancel();
    speaker.speak(LONG, { ...OPTIONS, onUnspoken: () => seen.push('unspoken') }, () =>
      seen.push('done'),
    );
    startLate(spoken[0]!);
    await wait(100);
    startLate(spoken[0]!);
    expect(seen).toEqual(['unspoken', 'done']);
    await wait(20_000);
    expect(heard).toEqual(['+A', '-A', '+A', '-A']);
    expect(seen).toEqual(['unspoken', 'done']);
  });

  it('five sentences in a row in a browser that never sends `end`', async () => {
    const { scope, heard } = fakeSynth({
      eventOnCancel,
      sendsEnd: false,
      reads: () => ({ startMs: 200, readMs: 3_000 }),
    });
    const speaker = createWebSpeechSpeaker(scope);
    const next = (n: number) => {
      if (n > 5) return;
      speaker.speak(String(n), OPTIONS, () => {
        next(n + 1);
      });
    };
    next(1);
    await wait(60_000);
    expect(heard).toEqual(['+1', '1', '+2', '2', '+3', '3', '+4', '4', '+5', '5']);
  });
});
