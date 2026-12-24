/**
 * The host's volume, as an item sees it. No DOM here.
 */

/** The volume slider and mute button of the streamer's control page. */
export interface HostVolume {
  /** 0-100. */
  level: number;
  muted: boolean;
}

/** `value` inside 0-`max`, or `fallback` when it is not a finite number. */
const clamp = (value: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;

/**
 * What a sound may play at, 0-1: 0 when muted, else `own` (0-1, default 1) times the level. A
 * level that is not a finite number is 0: on a live stream, unknown must not mean loud.
 */
export function gainFor(volume: HostVolume, own = 1): number {
  return volume.muted ? 0 : (clamp(own, 1, 1) * clamp(volume.level, 100, 0)) / 100;
}

/** The read side of a {@link Volume}: what a sound needs to follow the host. */
export interface VolumeSource {
  readonly value: HostVolume;
  /** {@link gainFor} with the volume of this moment. Ask again for every sound. */
  gain(own?: number): number;
  /** Called after every change (for sounds that are already playing). Returns an unsubscribe. */
  onChange(fn: (volume: HostVolume) => void): () => void;
}

/** A volume that can be set, as {@link createVolume} makes it. */
export interface Volume extends VolumeSource {
  /** Keeps the level it has when the new one is not a finite number; `muted` always counts. */
  set(volume: HostVolume): void;
}

/**
 * Holds a volume. Without `initial` it is full, which is what a host that sends none means. A
 * level that is there but not a finite number starts at 0: silent is safer than loud on a stream.
 */
export function createVolume(initial: HostVolume = { level: 100, muted: false }): Volume {
  let value: HostVolume = { level: clamp(initial.level, 100, 0), muted: initial.muted };
  const listeners = new Set<(volume: HostVolume) => void>();
  return {
    get value() {
      return value;
    },
    gain: (own) => gainFor(value, own),
    set(next) {
      const level = clamp(next.level, 100, value.level);
      if (level === value.level && next.muted === value.muted) return;
      value = { level, muted: next.muted };
      for (const fn of listeners) fn(value);
    },
    onChange(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
