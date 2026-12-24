/** What reads a sentence aloud. `createSpeaker` is what an item uses. */
import type { SpeechEngine } from '../protocol.js';

export type { SpeechEngine };

/** How to read a sentence, and what to be told about it. */
export interface SpeakOptions {
  /** `th-TH` or `en-US`. */
  lang: string;
  /** Speed, 0.5-2; 1 is normal. */
  rate: number;
  /** The item's own volume, 0-1. The speaker applies the streamer's volume itself. */
  volume: number;
  /** The sentence can be heard from now on (or would be, if the streamer had not muted). */
  onStart?: () => void;
  /** Nothing will read this sentence, so show it. Called before `done`, never after `onStart`. */
  onUnspoken?: () => void;
}

export interface Speaker {
  readonly available: boolean;
  /** `none`: nothing here can speak, only captions are left. */
  readonly engine: SpeechEngine | 'none';
  /** `done` is called once, when the next sentence may start. */
  speak(text: string, options: SpeakOptions, done: () => void): void;
  cancel(): void;
}

/** What `createSpeaker` gives an item. */
export interface ItemSpeaker extends Speaker {
  /**
   * Reads one sentence: Thai at normal speed and full volume unless `options` says otherwise.
   * `done` is called once, when the next sentence may start: read, not readable, or taken out by
   * the word filter. A new sentence cuts off the one before it, whose `done` then never comes.
   */
  speak(text: string, options?: Partial<SpeakOptions>, done?: () => void): void;
}

/** For when no engine works: hands every sentence back to be shown as a caption. */
export const SILENT_SPEAKER: Speaker = {
  available: false,
  engine: 'none',
  speak(_text, options, done) {
    options.onUnspoken?.();
    done();
  },
  cancel() {
    /* nothing is ever playing */
  },
};
