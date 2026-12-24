import { createWidget, type Widget, type WidgetOptions } from '@tidlive/sdk';
import { burstFor, withDefaults, type HeartBurst, type HeartsSettings } from './hearts.js';

/** Where bursts are drawn and sounds played; the DOM version is in dom-stage.ts. */
export interface HeartsStage {
  show(burst: HeartBurst): void;
  /** `volume` is 0-1. */
  playSound(url: string, volume: number): void;
}

export const POP_SOUND = 'assets/pop.wav';

/** Wires the effect to the SDK. `options` lets tests pass a mock host transport. */
export function startGiftHearts(
  stage: HeartsStage,
  options: WidgetOptions = {},
): Widget<HeartsSettings> {
  const widget = createWidget<HeartsSettings>(
    {
      onLoad(w) {
        w.log('info', `gift hearts ${w.item.version} loaded (${w.locale})`);
      },
    },
    options,
  );

  widget.on('gift', (gift, w) => {
    const settings = withDefaults(w.settings());
    const burst = burstFor(gift, settings, w.locale);
    if (!burst) return;
    stage.show(burst);
    if (settings.sound && w.hasPermission('audio')) {
      // The streamer's volume slider and mute.
      stage.playSound(w.asset(POP_SOUND), w.volume.gain());
    }
  });

  return widget;
}
