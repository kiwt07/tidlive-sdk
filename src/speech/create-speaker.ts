/** Chooses who reads each sentence: tidLIVE's voice (the host's speech) or the computer's (the browser's). */
import { speakableSentence } from './word-filter/filter.js';
import type { Widget } from '../widget.js';
import { SILENT_SPEAKER, type ItemSpeaker, type SpeakOptions, type Speaker } from './speaker.js';
import { createHostSpeaker } from './host-speaker.js';
import { createWebSpeechSpeaker } from './web-speech-speaker.js';

const VOICES_MS = 2_000;
const WEB_START_MS = 1_500;
/** This many sentences in a row that the web voice did not start: the host takes over. */
const MAX_MISSES = 3;
/** How often the web voice then gets another try. */
const RETRY_WEB_MS = 10 * 60_000;

export interface SpeakerChoice {
  web: Speaker;
  host: Speaker;
  /** Tries the web voice: how many voices there are, and whether a sentence really started. */
  probe(): Promise<{ voices: number; started: boolean }>;
}

/**
 * For a streamer who chose the computer's voice: the host when there is no speechSynthesis, no
 * voice, or no sentence that starts. When that offers no speech, a speaker with engine `none`.
 */
export async function selectSpeaker(o: SpeakerChoice): Promise<Speaker> {
  const fallback = o.host.available ? o.host : SILENT_SPEAKER;
  if (!o.web.available) return fallback;
  const { voices, started } = await o.probe();
  return voices > 0 && started ? o.web : fallback;
}

/** Waits up to 2 s for a browser that loads its voices late; the number of voices then. */
function waitForVoices(synth: SpeechSynthesis): Promise<number> {
  const count = () => synth.getVoices().length;
  return new Promise((resolve) => {
    const settle = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', onChange);
      resolve(count());
    };
    const onChange = () => {
      if (count() > 0) settle();
    };
    const timer = setTimeout(settle, VOICES_MS);
    synth.addEventListener('voiceschanged', onChange);
  });
}

/** What an item asks for, kept to what the host takes; 1 when it is no number. */
const within = (value = 1, min: number, max: number) =>
  Number.isNaN(value) ? 1 : Math.min(max, Math.max(min, value));

const NO_PERMISSION =
  'nothing is read aloud: add "speech" (and "audio") to "permissions" in lp-item.json';

/**
 * The speaker of an item. Needs the `speech` permission; without it nothing is read and every
 * sentence comes back as `onUnspoken`. Make it once, in `onLoad`.
 *
 * Every sentence goes through a word filter first, whichever voice reads it (the server has the same
 * one, but the computer's voice never meets the server). A sentence that is taken out, or has nothing
 * to read in it, is over at once: `done`, without `onUnspoken`.
 *
 * The streamer chooses the voice for the channel (`widget.speechEngine`):
 *
 * - `host`, tidLIVE's voice: viewers hear it in OBS. A sentence that it cannot read (the day's quota
 *   is used up, no answer) is read by the computer's voice instead, and so are the next ones for a
 *   while. A sentence that the word filter took out is read by nobody.
 * - `web`, the computer's voice, also when the streamer chose nothing: the host reads only the
 *   sentences that the browser has not started within 1.5 s. After 3 of those in a row the host
 *   reads everything, except one try with the browser every 10 minutes. One sentence that starts
 *   resets that. While there are no voices the host reads, and the browser is back as soon as there
 *   is one.
 *
 *   That is only for a host that can take over. While it offers no speech, or is not asked after a
 *   refusal, a slow web voice is better than none: it has until its own watchdog, and a sentence it
 *   does not start is a caption without counting as a miss.
 */
export function createSpeaker(
  widget: Pick<Widget<object>, 'volume' | 'speech' | 'speechEngine' | 'hasPermission' | 'log'>,
  scope: object = globalThis,
): ItemSpeaker {
  if (!widget.hasPermission('speech')) {
    let told = false;
    return {
      ...SILENT_SPEAKER,
      speak(_text, options, done) {
        if (!told) widget.log('warn', NO_PERMISSION);
        told = true;
        options?.onUnspoken?.();
        done?.();
      },
    };
  }
  const hostFirst = widget.speechEngine === 'host';
  const web = createWebSpeechSpeaker(scope, widget.volume);
  const host = createHostSpeaker(widget.speech, widget.volume);
  const synth = (scope as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
  /** Who read the last sentence, or would read the first. */
  let reader: Speaker = (hostFirst && host.available) || !web.available ? host : web;
  let turn = 0;
  let busy = false;
  let waited = false;
  let misses = 0;
  let retryWebAt = 0;

  const cancel = () => {
    turn += 1;
    busy = false;
    web.cancel();
    host.cancel();
  };

  /** Counted for every sentence: voices can load at any time. Only the first one waits for them. */
  const countVoices = async () => {
    const count = synth?.getVoices().length ?? 0;
    if (count > 0 || waited || !synth) return count;
    waited = true;
    return waitForVoices(synth);
  };

  const speakHostFirst = (text: string, options: SpeakOptions, done: () => void) => {
    const mine = turn;
    reader = host;
    host.speak(
      text,
      {
        ...options,
        onRefused: () => {
          if (turn !== mine) return;
          reader = web;
          web.speak(text, options, done);
        },
      },
      done,
    );
  };

  const speakWebFirst = (text: string, options: SpeakOptions, done: () => void) => {
    const mine = turn;
    const hostCanRead = host.available;
    const tryWeb = () =>
      new Promise<boolean>((resolve) => {
        let result: boolean | null = null;
        const settle = (started: boolean) => {
          if (result !== null) return;
          result = started;
          clearTimeout(timer);
          if (started) {
            misses = 0;
            reader = web;
          } else if (hostCanRead && turn === mine) {
            misses += 1;
            retryWebAt = Date.now() + RETRY_WEB_MS;
          }
          resolve(started);
        };
        const timer = hostCanRead
          ? setTimeout(() => {
              settle(false);
              // Before the hand-over, so the sentence is never read twice.
              if (turn === mine) web.cancel();
            }, WEB_START_MS)
          : undefined;
        web.speak(
          text,
          {
            lang: options.lang,
            rate: options.rate,
            volume: options.volume,
            onStart: () => {
              settle(true);
              options.onStart?.();
            },
          },
          () => {
            // Over before it started: the browser refused it, and the sentence is still unread.
            settle(false);
            if (result) done();
          },
        );
      });
    const probe = async () => {
      const hostTookOver = misses >= MAX_MISSES && Date.now() < retryWebAt;
      if (hostCanRead && hostTookOver) return { voices: 0, started: false };
      const voices = await countVoices();
      const started = voices > 0 && turn === mine && (await tryWeb());
      return { voices, started };
    };
    void selectSpeaker({ web, host, probe }).then((speaker) => {
      // The web voice has read this one already, as the probe.
      if (turn !== mine || speaker === web) return;
      reader = speaker;
      speaker.speak(text, options, done);
    });
  };

  return {
    get available() {
      return reader.available;
    },
    get engine() {
      return reader.available ? reader.engine : 'none';
    },
    speak(text, options, done) {
      if (busy) cancel();
      const mine = ++turn;
      const sentence = speakableSentence(text);
      if (sentence === null) {
        done?.();
        return;
      }
      busy = true;
      const all: SpeakOptions = {
        ...options,
        lang: options?.lang ?? 'th-TH',
        rate: within(options?.rate, 0.5, 2),
        volume: within(options?.volume, 0, 1),
      };
      const over = () => {
        if (turn === mine) busy = false;
        done?.();
      };
      if (hostFirst) speakHostFirst(sentence, all, over);
      else speakWebFirst(sentence, all, over);
    },
    cancel,
  };
}
