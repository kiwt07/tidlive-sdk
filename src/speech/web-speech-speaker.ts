import { createVolume, type VolumeSource } from '../volume.js';
import { SILENT_SPEAKER, type Speaker } from './speaker.js';

interface SpeechScope {
  speechSynthesis?: SpeechSynthesis;
  SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtterance;
}

export function pickVoice(
  voices: readonly Pick<SpeechSynthesisVoice, 'lang' | 'localService'>[],
  lang: string,
): number {
  const norm = (l: string) => l.replace('_', '-').toLowerCase();
  const want = norm(lang);
  const prefix = want.split('-')[0] ?? want;
  const exact = voices.findIndex((v) => norm(v.lang) === want);
  if (exact !== -1) return exact;
  return voices.findIndex((v) => norm(v.lang).split('-')[0] === prefix);
}

/** The sentence that is being read, or waits for the voice to start. */
interface Current {
  /** Makes it over, without telling anyone: no `done`, and none of its timers or events count. */
  retire(): void;
  /** An older sentence was heard in its place: cut that one and ask for this one again. */
  askAgain(): void;
}

/**
 * Thin wrapper over the Web Speech API (`speechSynthesis`). Picks a voice by
 * language; if none is installed the browser default is used with the `lang` hint.
 *
 * The page has one queue, and `synth.cancel()` empties all of it. So only the current sentence may
 * cancel, and a sentence that is over keeps no timer that could. Not every browser says so when a
 * sentence was cancelled, and some (CEF) never send `end`: a watchdog then cancels the sentence,
 * which would block the queue, and moves on.
 *
 * An utterance keeps the volume it started with: a new level counts from the next sentence, but
 * muting cuts off the one being read.
 */
export function createWebSpeechSpeaker(
  scope: object = globalThis,
  host: VolumeSource = createVolume(),
): Speaker {
  const s = scope as SpeechScope;
  const synth = s.speechSynthesis;
  const Utter = s.SpeechSynthesisUtterance;
  let current: Current | null = null;
  return {
    available: synth !== undefined && Utter !== undefined,
    engine: 'web',
    speak(text, options, done) {
      if (!synth || !Utter) {
        SILENT_SPEAKER.speak(text, options, done);
        return;
      }
      let utterance: SpeechSynthesisUtterance | null = null;
      let started = false;
      let over = false;
      let askedAgain = false;
      let watchdog: ReturnType<typeof setTimeout> | undefined;

      const retire = () => {
        over = true;
        clearTimeout(watchdog);
        unfollow();
        if (current === me) current = null;
      };
      const finish = (cut: boolean) => {
        if (over) return;
        const mine = current === me;
        retire();
        if (cut && mine) synth.cancel();
        if (!started) options.onUnspoken?.();
        done();
      };
      const watch = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(
          () => {
            finish(true);
          },
          4000 + (Array.from(text).length * 180) / options.rate,
        );
      };
      const cutWhenMuted = () => {
        // One that started silent may run on: it keeps the pace of the queue.
        if (started && utterance?.volume !== 0 && host.gain() === 0) finish(true);
      };
      const begin = () => {
        if (started || over) return;
        started = true;
        watch(); // the whole time again: a voice may need seconds to start
        options.onStart?.();
        cutWhenMuted();
      };
      const ask = () => {
        const u = new Utter(text);
        utterance = u;
        u.lang = options.lang;
        u.rate = options.rate;
        u.volume = host.gain(options.volume);
        const voices = synth.getVoices();
        const voice = voices[pickVoice(voices, options.lang)];
        if (voice) u.voice = voice;
        u.onstart = () => {
          if (!over && utterance === u) begin();
          // It was cancelled and is heard all the same: someone else has the sentence by now.
          else if (current) current.askAgain();
          else synth.cancel();
        };
        u.onend = () => {
          if (utterance !== u) return;
          // OBS on a Mac says at once that it is over, and never that it began: nothing was heard.
          const shortest = Math.max(300, Array.from(text).length * 30) / options.rate;
          if (Date.now() - askedAt >= shortest) begin();
          finish(false);
        };
        u.onerror = () => {
          if (utterance === u) finish(false);
        };
        watch();
        const askedAt = Date.now();
        synth.speak(u);
      };
      const me: Current = {
        retire,
        askAgain() {
          // Being read already, so the other one is not: its event only came late.
          if (started) return;
          if (askedAgain) {
            finish(true);
            return;
          }
          askedAgain = true;
          utterance = null; // the events of the one that is cancelled here do not count
          synth.cancel();
          ask();
        },
      };
      const unfollow = host.onChange(cutWhenMuted);
      current = me;
      ask();
    },
    cancel() {
      current?.retire();
      synth?.cancel();
    },
  };
}
