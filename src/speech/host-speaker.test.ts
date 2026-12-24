import { createVolume } from '../volume.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeHostSpeech } from './fakes.js';
import { createHostSpeaker } from './host-speaker.js';

const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const fake = fakeHostSpeech();
  const volume = createVolume();
  const speaker = createHostSpeaker(fake.speech, volume);
  const say = (text = 'สวัสดี', lang = 'th-TH') => {
    const seen: string[] = [];
    speaker.speak(
      text,
      {
        lang,
        rate: 1.2,
        volume: 0.8,
        onStart: () => seen.push('start'),
        onUnspoken: () => seen.push('unspoken'),
      },
      () => seen.push('done'),
    );
    return seen;
  };
  return { ...fake, volume, speaker, say };
}

describe('createHostSpeaker', () => {
  it('is available only when the host offers speech', () => {
    expect(setup().speaker).toMatchObject({ available: true, engine: 'host' });
    expect(createHostSpeaker(null, createVolume()).available).toBe(false);
  });

  it("asks once, at the item's own volume: the host applies its volume to its own audio", () => {
    const { say, requests, answer, volume } = setup();
    volume.set({ level: 50, muted: false });
    const seen = say();
    expect(requests).toEqual([{ text: 'สวัสดี', lang: 'th', rate: 1.2, volume: 0.8 }]);
    answer('started');
    expect(seen).toEqual(['start']);
    answer('ended');
    expect(seen).toEqual(['start', 'done']);
  });

  it('speaks English for an English voice and keeps to 200 characters', () => {
    const { say, requests } = setup();
    say('😀'.repeat(300), 'en-US');
    expect(requests[0]!.lang).toBe('en');
    expect(Array.from(requests[0]!.text)).toHaveLength(200);
  });

  it('after failed: a caption, no second try, and no request for a while', () => {
    const { say, requests, answer, speaker } = setup();
    const first = say();
    answer('failed');
    expect(first).toEqual(['unspoken', 'done']);
    expect(speaker.available).toBe(false);
    expect(say()).toEqual(['unspoken', 'done']);
    vi.advanceTimersByTime(MINUTE - 1);
    expect(say()).toEqual(['unspoken', 'done']);
    expect(requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(speaker.available).toBe(true);
    say();
    expect(requests).toHaveLength(2);
  });

  it('after blocked (the streamer pressed stop): a caption, and the host stays the one to ask', () => {
    const { say, requests, answer, speaker } = setup();
    const first = say();
    answer('blocked');
    expect(first).toEqual(['unspoken', 'done']);
    expect(speaker.available).toBe(true);
    say();
    expect(requests).toHaveLength(2);
  });

  it('hands over a sentence that it could not read, when someone else may', () => {
    const { speaker, answer } = setup();
    const seen: string[] = [];
    const speak = () => {
      speaker.speak(
        'สวัสดี',
        {
          lang: 'th-TH',
          rate: 1,
          volume: 1,
          onUnspoken: () => seen.push('unspoken'),
          onRefused: () => seen.push('refused'),
        },
        () => seen.push('done'),
      );
    };
    speak();
    answer('failed');
    speak(); // not asked during the pause
    expect(seen.splice(0)).toEqual(['refused', 'refused']);
    vi.advanceTimersByTime(MINUTE);
    speak();
    vi.advanceTimersByTime(10_000); // no answer
    expect(seen.splice(0)).toEqual(['refused']);
    vi.advanceTimersByTime(2 * MINUTE);
    speak();
    answer('blocked');
    speak();
    answer('ended');
    expect(seen).toEqual(['unspoken', 'done', 'done']);
  });

  it('waits twice as long after each refusal, at most 15 minutes, until one is spoken', () => {
    const { say, requests, answer } = setup();
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      say();
      answer('failed');
      const asked = requests.length;
      let minutes = 0;
      while (requests.length === asked) {
        vi.advanceTimersByTime(MINUTE);
        minutes += 1;
        say();
      }
      waits.push(minutes);
      // `say` above asked again: let that one be refused by the next round's answer.
      answer('ended');
    }
    expect(waits).toEqual([1, 2, 4, 8, 15, 15]);
    say();
    answer('started', 'ended');
    say();
    answer('failed');
    vi.advanceTimersByTime(MINUTE);
    const asked = requests.length;
    say();
    expect(requests).toHaveLength(asked + 1);
  });

  it('gives up on a request that never starts, and stops it', () => {
    const { say, stops } = setup();
    const seen = say();
    vi.advanceTimersByTime(10_000);
    expect(seen).toEqual(['unspoken', 'done']);
    expect(stops).toEqual([1]);
  });

  it('gives up on a sentence that never ends, without a caption', () => {
    const { say, answer } = setup();
    const seen = say();
    answer('started');
    vi.advanceTimersByTime(60_000);
    expect(seen).toEqual(['start', 'done']);
  });

  it('a sentence the server filter dropped (ended, never started) shows nothing', () => {
    const { say, answer } = setup();
    const seen = say();
    answer('ended');
    expect(seen).toEqual(['done']);
  });

  it('does not buy speech nobody hears: muted sentences pass in silence', () => {
    const { say, requests, volume } = setup();
    volume.set({ level: 100, muted: true });
    const seen = say();
    expect(requests).toEqual([]);
    expect(seen).toEqual(['start']);
    vi.advanceTimersByTime(10_000);
    expect(seen).toEqual(['start', 'done']);
  });
});
