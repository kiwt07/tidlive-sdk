import type { HeartsStage } from './widget.js';

export interface DomStageOptions {
  /** How long a burst stays in the DOM (matches the CSS animation). */
  lifetimeMs?: number;
  /** Hearts on screen at once; older bursts are removed first. */
  maxHearts?: number;
}

/**
 * Draws bursts with plain DOM. Viewer names are set with textContent only,
 * and styles via CSSOM (the item CSP has no 'unsafe-inline').
 */
export function createDomStage(root: HTMLElement, options: DomStageOptions = {}): HeartsStage {
  const lifetime = options.lifetimeMs ?? 3200;
  const maxHearts = options.maxHearts ?? 120;
  const doc = root.ownerDocument;
  const sounds = new Map<string, HTMLAudioElement>();

  const heartsOnScreen = () => root.querySelectorAll('.heart').length;

  return {
    show(burst) {
      while (heartsOnScreen() + burst.count > maxHearts && root.firstElementChild) {
        root.firstElementChild.remove();
      }
      const group = doc.createElement('div');
      group.className = 'burst';
      group.dataset['eventId'] = burst.id;

      const label = doc.createElement('p');
      label.className = 'burst__label';
      label.textContent = burst.label;
      group.appendChild(label);

      burst.positions.forEach((x, i) => {
        const heart = doc.createElement('span');
        heart.className = 'heart';
        heart.textContent = '❤';
        heart.setAttribute('aria-hidden', 'true');
        heart.style.setProperty('--size', `${burst.size}px`);
        heart.style.setProperty('--x', `${Math.round(x * 90 + 5)}%`);
        heart.style.setProperty('--delay', `${i * 90}ms`);
        heart.style.color = burst.color;
        group.appendChild(heart);
      });

      root.appendChild(group);
      setTimeout(
        () => {
          group.remove();
        },
        lifetime + burst.count * 90,
      );
    },
    playSound(url, volume) {
      let audio = sounds.get(url);
      if (!audio) {
        audio = new Audio(url);
        sounds.set(url, audio);
      }
      audio.volume = volume;
      audio.currentTime = 0;
      audio.play().catch(() => {
        /* autoplay may be blocked outside OBS; the effect still shows */
      });
    },
  };
}
