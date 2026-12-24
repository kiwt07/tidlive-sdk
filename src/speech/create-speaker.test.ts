import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeechEngine } from '../protocol.js';
import { createVolume } from '../volume.js';
import { createSpeaker, selectSpeaker } from './create-speaker.js';
import { fakeHostSpeech, fakeSynth, type FakeSynthOptions } from './fakes.js';
import type { Speaker } from './speaker.js';

const speaker = (engine: SpeechEngine, available = true): Speaker => ({
  available,
  engine,
  speak: () => undefined,
  cancel: () => undefined,
});

describe('selectSpeaker', () => {
  const web = speaker('web');
  const host = speaker('host');
  const healthy = () => Promise.resolve({ voices: 3, started: true });

  it('keeps the web speaker after a healthy probe', async () => {
    expect(await selectSpeaker({ web, host, probe: healthy })).toBe(web);
  });

  it.each([
    ['no voices', { voices: 0, started: false }],
    ['no start', { voices: 3, started: false }],
  ])('%s: the host', async (_label, result) => {
    const probe = () => Promise.resolve(result);
    expect(await selectSpeaker({ web, host, probe })).toBe(host);
  });

  it('no speechSynthesis: the host, without a probe', async () => {
    const probe = vi.fn(healthy);
    const none = speaker('web', false);
    expect(await selectSpeaker({ web: none, host, probe })).toBe(host);
    expect(probe).not.toHaveBeenCalled();
  });

  it('neither can speak: an unavailable speaker, engine none', async () => {
    const chosen = await selectSpeaker({
      web: speaker('web', false),
      host: speaker('host', false),
      probe: healthy,
    });
    expect(chosen).toMatchObject({ available: false, engine: 'none' });
  });
});

describe.each([
  ['sends an error event', true],
  ['sends nothing', false],
])('createSpeaker, a browser that %s after cancel()', (_label, eventOnCancel) => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  interface SetupOptions extends Omit<FakeSynthOptions, 'eventOnCancel'> {
    engine?: SpeechEngine;
    offered?: boolean;
    permitted?: boolean;
  }

  function setup(o: SetupOptions = {}) {
    const synth = fakeSynth({ ...o, eventOnCancel });
    const host = fakeHostSpeech();
    const logs: string[] = [];
    const tts = createSpeaker(
      {
        volume: createVolume(),
        speech: o.offered === false ? null : host.speech,
        speechEngine: o.engine ?? null,
        hasPermission: (p) => p === 'audio' || o.permitted !== false,
        log: (level, message) => logs.push(`${level}: ${message}`),
      },
      synth.scope,
    );
    const say = (text: string) => {
      const seen: string[] = [];
      tts.speak(
        text,
        {
          lang: 'th-TH',
          rate: 1,
          volume: 1,
          onStart: () => seen.push('start'),
          onUnspoken: () => seen.push('unspoken'),
        },
        () => seen.push('done'),
      );
      return seen;
    };
    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
    return { ...synth, host, tts, say, wait, logs };
  }

  it('the web voice works: it reads everything and the host is never asked', async () => {
    const { say, wait, spoken, host, tts } = setup();
    const first = say('หนึ่ง');
    await wait(100);
    spoken[0]!.onstart!();
    await wait(3_000);
    expect(first).toEqual(['start']);
    spoken[0]!.onend!();
    expect(first).toEqual(['start', 'done']);
    say('สอง');
    await wait(0);
    expect(spoken.map((u) => u.text)).toEqual(['หนึ่ง', 'สอง']);
    expect(tts.engine).toBe('web');
    expect(host.requests).toEqual([]);
  });

  it('onstart never fires: after 1.5 s the host reads that same sentence, once', async () => {
    const { say, wait, synth, spoken, host, tts } = setup();
    const order: string[] = [];
    synth.cancel = () => order.push('cancel web');
    const ask = host.speech.speak.bind(host.speech);
    host.speech.speak = (request, onState) => {
      order.push('ask host');
      return ask(request, onState);
    };
    const first = say('หนึ่ง');
    await wait(1_499);
    expect(order).toEqual([]);
    await wait(1);
    expect(order).toEqual(['cancel web', 'ask host']);
    expect(host.requests.map((r) => r.text)).toEqual(['หนึ่ง']);
    // The cancelled utterance reports an error; the sentence is not over yet.
    spoken[0]!.onerror!();
    expect(first).toEqual([]);
    host.answer('started', 'ended');
    expect(first).toEqual(['start', 'done']);
    expect(tts.engine).toBe('host');
  });

  it('a cancelled web sentence that starts anyway is cut off: the host is reading it', async () => {
    const { say, wait, synth, spoken } = setup();
    const first = say('หนึ่ง');
    await wait(1_500);
    expect(synth.cancels).toBe(1);
    spoken[0]!.onstart!();
    expect(synth.cancels).toBe(2);
    expect(first).toEqual([]);
  });

  it('one slow start costs one sentence: the web voice reads the next', async () => {
    const { say, wait, spoken, host, tts } = setup();
    say('หนึ่ง');
    await wait(1_500);
    host.answer('started', 'ended');
    const second = say('สอง');
    await wait(1_000);
    spoken[1]!.onstart!();
    spoken[1]!.onend!();
    await wait(0);
    expect(second).toEqual(['start', 'done']);
    expect(host.requests.map((r) => r.text)).toEqual(['หนึ่ง']);
    expect(tts.engine).toBe('web');
  });

  /** One sentence the web voice never starts, read by the host. */
  const miss = async (t: ReturnType<typeof setup>, text: string) => {
    t.say(text);
    await t.wait(1_500);
    t.host.answer('started', 'ended');
  };

  it('after 3 misses in a row the host reads, and the web voice gets a try every 10 minutes', async () => {
    const t = setup();
    for (const text of ['a1', 'a2', 'a3']) await miss(t, text);
    expect(t.spoken.map((u) => u.text)).toEqual(['a1', 'a2', 'a3']);

    t.say('a4');
    await t.wait(0);
    t.host.answer('started', 'ended');
    expect(t.host.requests.map((r) => r.text)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(t.spoken).toHaveLength(3);

    await t.wait(10 * 60_000);
    await miss(t, 'a5');
    expect(t.spoken.map((u) => u.text)).toEqual(['a1', 'a2', 'a3', 'a5']);
    // That try failed, so the next is 10 minutes away again.
    t.say('a6');
    await t.wait(0);
    t.host.answer('started', 'ended');
    expect(t.spoken).toHaveLength(4);
    expect(t.host.requests).toHaveLength(6);

    await t.wait(10 * 60_000);
    t.say('a7');
    await t.wait(0);
    t.spoken.at(-1)!.onstart!();
    t.spoken.at(-1)!.onend!();
    await t.wait(0);
    t.say('a8');
    await t.wait(0);
    expect(t.spoken.map((u) => u.text)).toEqual(['a1', 'a2', 'a3', 'a5', 'a7', 'a8']);
    expect(t.host.requests).toHaveLength(6);
  });

  it('a sentence the web voice reads starts the count again', async () => {
    const t = setup();
    await miss(t, 'a1');
    await miss(t, 'a2');
    t.say('a3');
    await t.wait(0);
    t.spoken.at(-1)!.onstart!();
    t.spoken.at(-1)!.onend!();
    await t.wait(0);
    await miss(t, 'a4');
    await miss(t, 'a5');
    t.say('a6');
    await t.wait(0);
    expect(t.spoken.map((u) => u.text)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  });

  it('the browser refuses the first sentence: the host reads it at once', async () => {
    const { say, wait, spoken, host } = setup();
    say('หนึ่ง');
    await wait(0);
    spoken[0]!.onerror!();
    await wait(0);
    expect(host.requests.map((r) => r.text)).toEqual(['หนึ่ง']);
  });

  it('over at once, without a start (OBS on a Mac): nobody heard it, so the host reads it', async () => {
    const { spoken, host, say, wait } = setup();
    const seen = say('สวัสดีครับ ทดสอบเสียง');
    await wait(5);
    spoken[0]!.onend!();
    await wait(0);
    expect(host.requests).toHaveLength(1);
    host.answer('started', 'ended');
    expect(seen).toEqual(['start', 'done']);
  });

  it('a browser that says only that the sentence ended has read it all the same', async () => {
    const { spoken, host, say, wait } = setup();
    const seen = say('ครับ');
    await wait(900);
    spoken[0]!.onend!();
    await wait(0);
    expect(host.requests).toHaveLength(0);
    expect(seen).toEqual(['start', 'done']);
  });

  it('no voices within 2 s of the first sentence: the host, and later ones do not wait', async () => {
    const { say, wait, spoken, host, loadVoices } = setup({ voices: 0 });
    await wait(1_000);
    say('หนึ่ง');
    await wait(1_999);
    expect(host.requests).toEqual([]);
    await wait(1);
    expect(host.requests).toHaveLength(1);
    host.answer('started', 'ended');
    say('สอง');
    await wait(0);
    expect(host.requests).toHaveLength(2);
    expect(spoken).toEqual([]);
    host.answer('started', 'ended');
    // Looking for voices is free, so the web voice is back as soon as there is one.
    loadVoices(3);
    say('สาม');
    await wait(0);
    expect(spoken.map((u) => u.text)).toEqual(['สาม']);
    expect(host.requests).toHaveLength(2);
  });

  it('voices that load after 2 s are found when the first sentence comes', async () => {
    const { say, wait, spoken, loadVoices, host } = setup({ voices: 0 });
    await wait(2_300);
    loadVoices(3);
    await wait(700);
    say('หนึ่ง');
    await wait(0);
    expect(spoken).toHaveLength(1);
    expect(host.requests).toEqual([]);
  });

  it('voices that load late are used', async () => {
    const { say, wait, spoken, loadVoices, host } = setup({ voices: 0 });
    say('หนึ่ง');
    await wait(500);
    loadVoices(2);
    await wait(0);
    expect(spoken).toHaveLength(1);
    expect(host.requests).toEqual([]);
  });

  describe("tidLIVE's voice is chosen", () => {
    it('it reads, and the web voice is not tried', async () => {
      const { say, wait, spoken, host, tts } = setup({ engine: 'host' });
      const seen = say('หนึ่ง');
      await wait(0);
      expect(host.requests).toHaveLength(1);
      host.answer('started', 'ended');
      expect(seen).toEqual(['start', 'done']);
      expect(spoken).toEqual([]);
      expect(tts.engine).toBe('host');
    });

    it('it fails (quota used up, no answer): the web voice reads that same sentence, once', async () => {
      const { say, wait, spoken, host, tts } = setup({ engine: 'host' });
      const seen = say('หนึ่ง');
      host.answer('failed');
      expect(spoken.map((u) => u.text)).toEqual(['หนึ่ง']);
      spoken[0]!.onstart!();
      spoken[0]!.onend!();
      expect(seen).toEqual(['start', 'done']);
      expect(tts.engine).toBe('web');
      // During the pause the web voice has the sentence at once.
      const second = say('สอง');
      expect(host.requests).toHaveLength(1);
      spoken[1]!.onstart!();
      spoken[1]!.onend!();
      expect(second).toEqual(['start', 'done']);
      // Then tidLIVE's voice is asked again.
      await wait(60_000);
      say('สาม');
      expect(host.requests.map((r) => r.text)).toEqual(['หนึ่ง', 'สาม']);
    });

    it('it gives no sign of life for 10 s: the web voice takes the sentence', async () => {
      const { say, wait, spoken, host } = setup({ engine: 'host' });
      say('หนึ่ง');
      await wait(9_999);
      expect(spoken).toEqual([]);
      await wait(1);
      expect(spoken.map((u) => u.text)).toEqual(['หนึ่ง']);
      expect(host.stops).toEqual([1]);
    });

    it.each([
      ['the word filter took it out', ['ended'] as const, ['done']],
      ['the streamer pressed stop', ['blocked'] as const, ['unspoken', 'done']],
    ])('%s: the web voice never reads it', async (_label, states, expected) => {
      const { say, wait, spoken, host } = setup({ engine: 'host' });
      const seen = say('หนึ่ง');
      host.answer(...states);
      await wait(20_000);
      expect(seen).toEqual(expected);
      expect(spoken).toEqual([]);
    });

    it('the host offers no speech: the web voice reads', () => {
      const { say, spoken, tts } = setup({ engine: 'host', offered: false });
      say('หนึ่ง');
      expect(spoken.map((u) => u.text)).toEqual(['หนึ่ง']);
      expect(tts.engine).toBe('web');
    });

    it('a sentence that was cancelled is not handed over', async () => {
      const { say, wait, spoken, tts } = setup({ engine: 'host' });
      say('หนึ่ง');
      tts.cancel();
      await wait(20_000);
      expect(spoken).toEqual([]);
    });
  });

  it.each(['web', 'host'] as const)(
    'a new sentence cuts off the one that is being read (%s)',
    async (engine) => {
      const { say, wait, spoken, host, synth } = setup({ engine });
      const first = say('หนึ่ง');
      await wait(0);
      if (engine === 'web') spoken[0]!.onstart!();
      else host.answer('started');
      say('สอง');
      await wait(0);
      expect(first).toEqual(['start']);
      if (engine === 'web') expect(synth.cancels).toBe(1);
      else expect(host.stops).toEqual([undefined]);
    },
  );

  it('without the speech permission nothing is read, and the log says why, once', async () => {
    const { say, wait, spoken, host, logs, tts } = setup({ permitted: false });
    expect(say('หนึ่ง')).toEqual(['unspoken', 'done']);
    say('สอง');
    await wait(20_000);
    expect(spoken).toEqual([]);
    expect(host.requests).toEqual([]);
    expect(tts).toMatchObject({ available: false, engine: 'none' });
    expect(logs).toEqual([expect.stringMatching(/^warn: .*"speech"/)]);
  });

  it.each<[string, SpeechEngine]>([
    ["tidLIVE's voice", 'host'],
    ["the computer's voice", 'web'],
  ])('%s: a banned sentence, or one with nothing to say, is over at once', async (_n, engine) => {
    const { tts, spoken, host, wait } = setup({ engine });
    for (const text of ['you are a bitch', '', '   ', '🎉🎉']) {
      const events: string[] = [];
      tts.speak(
        text,
        { onStart: () => events.push('start'), onUnspoken: () => events.push('unspoken') },
        () => events.push('done'),
      );
      await wait(3_000);
      expect(events, text).toEqual(['done']);
    }
    expect([spoken.length, host.requests.length]).toEqual([0, 0]);
  });

  it('after a refusal the computer does not read what the server never saw', async () => {
    const { tts, spoken, host, wait } = setup({ engine: 'host' });
    tts.speak('หนึ่ง');
    host.answer('failed');
    await wait(0);
    tts.speak('you are a bitch');
    await wait(3_000);
    expect(spoken.map((u) => u.text)).toEqual(['หนึ่ง']);
  });

  it('a speed or volume that is no number, or too big, never stops the queue', async () => {
    const { tts, host, wait } = setup({ engine: 'host' });
    const done = vi.fn();
    tts.speak('หนึ่ง', { rate: Number.NaN, volume: Number.NaN }, done);
    expect(host.requests.at(-1)).toMatchObject({ rate: 1, volume: 1 });
    host.answer('started', 'ended');
    await wait(0);
    expect(done).toHaveBeenCalledOnce();
    tts.speak('สอง', { rate: 9, volume: 5 });
    expect(host.requests.at(-1)).toMatchObject({ rate: 2, volume: 1 });
  });

  it('needs only the text: Thai, normal speed, full volume', () => {
    const { tts, host } = setup({ engine: 'host' });
    tts.speak('สวัสดี');
    host.answer('started', 'ended');
    expect(host.requests).toEqual([{ text: 'สวัสดี', lang: 'th', rate: 1, volume: 1 }]);
    tts.speak('hello', { lang: 'en' });
    expect(host.requests[1]).toMatchObject({ lang: 'en', rate: 1 });
  });

  /** `ms` after it was asked for, the web voice reads the latest sentence. */
  const webReads = async (t: ReturnType<typeof setup>, ms: number) => {
    await t.wait(ms);
    t.spoken.at(-1)!.onstart!();
    t.spoken.at(-1)!.onend!();
    await t.wait(0);
  };

  it('no host speech: a voice that needs 2 s to start is left alone, every time', async () => {
    const t = setup({ offered: false });
    for (const text of ['a1', 'a2', 'a3', 'a4', 'a5']) {
      const seen = t.say(text);
      await webReads(t, 2_000);
      expect(seen).toEqual(['start', 'done']);
    }
    expect(t.synth.cancels).toBe(0);
    expect(t.tts.engine).toBe('web');
  });

  it('no host speech: a voice that never starts costs a caption, and the next still tries', async () => {
    const t = setup({ offered: false });
    for (const text of ['a1', 'a2', 'a3', 'a4', 'a5']) {
      const seen = t.say(text);
      await t.wait(4_000);
      expect(seen).toEqual([]);
      await t.wait(1_000);
      expect(seen).toEqual(['unspoken', 'done']);
    }
    expect(t.spoken.map((u) => u.text)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
    // Each one was cancelled, so it cannot speak over its caption.
    expect(t.synth.cancels).toBe(5);
  });

  it('the host fails in the middle: one caption, then the web voice without a limit', async () => {
    const t = setup();
    await miss(t, 'a1');
    const refused = t.say('a2');
    await t.wait(1_500);
    t.host.answer('failed');
    expect(refused).toEqual(['unspoken', 'done']);
    for (const text of ['a3', 'a4', 'a5', 'a6']) {
      const seen = t.say(text);
      await webReads(t, 2_000);
      expect(seen).toEqual(['start', 'done']);
    }
    expect(t.host.requests).toHaveLength(2);
  });

  it('the host refuses after it took over: the web voice is back for the next sentence', async () => {
    const t = setup();
    for (const text of ['a1', 'a2', 'a3']) await miss(t, text);
    const refused = t.say('a4');
    await t.wait(0);
    t.host.answer('failed');
    expect(refused).toEqual(['unspoken', 'done']);
    // Never starts: a caption for this one only, and no miss while there is no host to go to.
    const lost = t.say('a5');
    await t.wait(5_000);
    expect(lost).toEqual(['unspoken', 'done']);
    const read = t.say('a6');
    await webReads(t, 2_000);
    expect(read).toEqual(['start', 'done']);
    expect(t.host.requests).toHaveLength(4);
  });

  it('when the pause after a refusal is over, the host helps again', async () => {
    const t = setup();
    t.say('a1');
    await t.wait(1_500);
    t.host.answer('failed');
    await t.wait(60_000);
    t.say('a2');
    await t.wait(1_500);
    expect(t.host.requests.map((r) => r.text)).toEqual(['a1', 'a2']);
  });

  /** Says all of `texts`, each when the one before is done. The host reads what it is given. */
  const sayAll = (t: ReturnType<typeof setup>, texts: string[]) => {
    const captions: string[] = [];
    const ask = t.host.speech.speak.bind(t.host.speech);
    t.host.speech.speak = (request, onState) => {
      setTimeout(() => {
        onState('started');
        onState('ended');
      }, 1_700);
      return ask(request, onState);
    };
    const next = (i: number) => {
      const text = texts[i];
      if (text === undefined) return;
      const onUnspoken = () => captions.push(text);
      t.tts.speak(text, { lang: 'th-TH', rate: 1, volume: 1, onUnspoken }, () => {
        next(i + 1);
      });
    };
    next(0);
    return captions;
  };

  it('the next sentence runs past the watchdog of the one the host took over', async () => {
    const reads = (text: string) => ({ startMs: text.startsWith('A') ? null : 200, readMs: 5_000 });
    const t = setup({ reads });
    const captions = sayAll(t, ['A234567890', 'B234567890', 'C234567890']);
    await t.wait(30_000);
    expect(t.host.requests.map((r) => r.text)).toEqual(['A234567890']);
    expect(t.heard).toEqual(['+B234567890', 'B234567890', '+C234567890', 'C234567890']);
    expect(captions).toEqual([]);
  });

  it.each([true, false])(
    'a browser that never sends `end` reads all of five sentences (host speech: %s)',
    async (offered) => {
      const t = setup({
        offered,
        sendsEnd: false,
        reads: () => ({ startMs: 200, readMs: 3_000 }),
      });
      const captions = sayAll(t, ['a1', 'a2', 'a3', 'a4', 'a5']);
      await t.wait(60_000);
      expect(t.heard).toEqual(['+a1', 'a1', '+a2', 'a2', '+a3', 'a3', '+a4', 'a4', '+a5', 'a5']);
      expect(t.host.requests).toEqual([]);
      expect(captions).toEqual([]);
    },
  );

  it('nothing can speak: every sentence is unspoken and the engine is none', async () => {
    const { say, wait, tts } = setup({ voices: 0, offered: false });
    const first = say('หนึ่ง');
    await wait(2_000);
    expect(first).toEqual(['unspoken', 'done']);
    expect(tts).toMatchObject({ available: false, engine: 'none' });
  });
});
