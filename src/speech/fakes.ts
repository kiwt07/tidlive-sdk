/** Test doubles for the speakers (never bundled). */
import type { SpeechRequest, SpeechState } from '../protocol.js';
import type { WidgetSpeech } from '../widget.js';

export interface FakeUtterance {
  text: string;
  volume: number;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
}

/** How the fake browser reads one sentence. */
export interface FakeReading {
  /** From the head of the queue to `start`; null: it never starts. */
  startMs: number | null;
  readMs: number;
}

export interface FakeSynthOptions {
  voices?: number;
  /** Some browsers send `error` for every sentence that `cancel()` drops, others send nothing. */
  eventOnCancel?: boolean;
  /** Some browsers never send `end`; the sentence then blocks the queue until a `cancel()`. */
  sendsEnd?: boolean;
  /** Reads by itself on (fake) timers. Without it the test fires the events in `spoken`. */
  reads?: (text: string) => FakeReading;
}

/**
 * A `window` with Web Speech: one queue for the whole page, which `cancel()` empties, whoever
 * put the sentences there. `heard` has what came out of the loudspeaker: `+text` started,
 * `text` was read to the end, `-text` was cut off.
 */
export function fakeSynth(options: FakeSynthOptions = {}) {
  const { eventOnCancel = true, sendsEnd = true, reads } = options;
  const spoken: FakeUtterance[] = [];
  const heard: string[] = [];
  const voiceListeners = new Set<() => void>();
  let queue: FakeUtterance[] = [];
  let playing: FakeUtterance | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const play = (u: FakeUtterance) => {
    playing = u;
    heard.push(`+${u.text}`);
    timer = setTimeout(() => {
      playing = null;
      heard.push(u.text);
      if (!sendsEnd) return;
      queue.shift();
      next();
      u.onend?.();
    }, reads?.(u.text).readMs);
    u.onstart?.();
  };
  const next = () => {
    const u = queue[0];
    const startMs = u && reads ? reads(u.text).startMs : null;
    if (!u || startMs === null) return;
    timer = setTimeout(() => {
      play(u);
    }, startMs);
  };
  const synth = {
    count: options.voices ?? 1,
    cancels: 0,
    getVoices: () => Array.from({ length: synth.count }, () => ({ lang: 'th-TH' })),
    speak: (u: FakeUtterance) => {
      spoken.push(u);
      queue.push(u);
      if (queue.length === 1) next();
    },
    cancel: () => {
      synth.cancels += 1;
      clearTimeout(timer);
      if (playing) heard.push(`-${playing.text}`);
      playing = null;
      const dropped = queue;
      queue = [];
      if (!eventOnCancel) return;
      for (const u of dropped) setTimeout(() => u.onerror?.(), 0);
    },
    addEventListener: (_type: string, fn: () => void) => voiceListeners.add(fn),
    removeEventListener: (_type: string, fn: () => void) => voiceListeners.delete(fn),
  };
  const scope = {
    speechSynthesis: synth,
    SpeechSynthesisUtterance: class {
      volume = 1;
      constructor(readonly text: string) {}
    },
  };
  const loadVoices = (count: number) => {
    synth.count = count;
    for (const fn of voiceListeners) fn();
  };
  /** A sentence that was cancelled starts all the same, ahead of the ones that wait. */
  const startLate = (u: FakeUtterance) => {
    clearTimeout(timer);
    queue.unshift(u);
    play(u);
  };
  return { scope, spoken, heard, synth, loadVoices, startLate };
}

/** A `widget.speech` that records requests; the test answers them with `answer`. */
export function fakeHostSpeech() {
  const requests: SpeechRequest[] = [];
  const stops: (number | undefined)[] = [];
  const listeners = new Map<number, (state: SpeechState) => void>();
  const speech: WidgetSpeech = {
    speak(request, onState) {
      requests.push(request);
      listeners.set(requests.length, onState);
      return requests.length;
    },
    stop(id) {
      stops.push(id);
      if (id === undefined) listeners.clear();
      else listeners.delete(id);
    },
  };
  /** Answers the latest request. */
  const answer = (...states: SpeechState[]) => {
    for (const state of states) listeners.get(requests.length)?.(state);
  };
  return { speech, requests, stops, answer };
}
