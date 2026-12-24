import { PROTOCOL_LIMITS } from '../protocol.js';
import type { VolumeSource } from '../volume.js';
import type { WidgetSpeech } from '../widget.js';
import type { SpeakOptions, Speaker } from './speaker.js';

/** The host gives a request 8 s to produce audio; after this it is not coming. */
const START_MS = 10_000;
/** After a refusal (quota, speech off, no network) nothing is asked for this long, then doubled. */
const FIRST_PAUSE_MS = 60_000;
const MAX_PAUSE_MS = 15 * 60_000;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface HostSpeakOptions extends SpeakOptions {
  /**
   * The host could not read this one, and someone else may. Called instead of `onUnspoken` and
   * `done`. Never for a sentence that the word filter took out, or while everything is stopped.
   */
  onRefused?: () => void;
}

export interface HostSpeaker extends Speaker {
  speak(text: string, options: HostSpeakOptions, done: () => void): void;
}

/**
 * Reads with the host's speech (`widget.speech`), tidLIVE's voice. Every request counts against
 * the channel's daily quota, so a sentence is asked for once at most: a refused one is handed over or
 * becomes a caption, and so do the ones after it until the pause is over.
 *
 * Requests carry the item's own volume only. The audio plays in the host's page, and the host
 * applies the streamer's volume there.
 */
export function createHostSpeaker(
  speech: WidgetSpeech | null,
  volume: Pick<VolumeSource, 'gain'>,
): HostSpeaker {
  let pauseMs = 0;
  let pausedUntil = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    /** False while the host is not asked after a refusal, too. */
    get available() {
      return speech !== null && Date.now() >= pausedUntil;
    },
    engine: 'host',
    speak(text, options, done) {
      clearTimeout(timer);
      const unspoken = () => {
        options.onUnspoken?.();
        done();
      };
      const handOver = options.onRefused ?? unspoken;
      if (!speech || Date.now() < pausedUntil) {
        handOver();
        return;
      }
      const chars = Array.from(text);
      if (volume.gain(options.volume) === 0) {
        // Nobody would hear it: let its time pass, as a silent browser voice does.
        options.onStart?.();
        timer = setTimeout(done, Math.min(8_000, 1_500 + (chars.length * 80) / options.rate));
        return;
      }

      let phase: 'waiting' | 'speaking' | 'over' = 'waiting';
      const finish = (next: () => void) => {
        if (phase === 'over') return;
        phase = 'over';
        clearTimeout(timer);
        next();
      };
      const refused = () => {
        pauseMs = clamp(pauseMs * 2, FIRST_PAUSE_MS, MAX_PAUSE_MS);
        pausedUntil = Date.now() + pauseMs;
        handOver();
      };
      const id = speech.speak(
        {
          text: chars.slice(0, PROTOCOL_LIMITS.speechTextChars).join(''),
          lang: options.lang.startsWith('en') ? 'en' : 'th',
          rate: clamp(options.rate, 0.5, 2),
          volume: clamp(options.volume, 0, 1),
        },
        (state) => {
          if (state === 'started') {
            if (phase !== 'waiting') return;
            phase = 'speaking';
            pauseMs = 0;
            clearTimeout(timer);
            timer = setTimeout(
              () => {
                speech.stop(id);
                finish(done);
              },
              START_MS + (chars.length * 180) / options.rate,
            );
            options.onStart?.();
          } else if (state === 'ended' || phase === 'speaking') {
            // `ended` without `started`: the server's word filter dropped the sentence, and it
            // must not be shown either.
            finish(done);
          } else {
            // `blocked`: the streamer pressed stop. No pause: the next sentence may ask again.
            finish(state === 'blocked' ? unspoken : refused);
          }
        },
      );
      timer = setTimeout(() => {
        speech.stop(id);
        finish(refused);
      }, START_MS);
    },
    cancel() {
      clearTimeout(timer);
      speech?.stop();
    },
  };
}
