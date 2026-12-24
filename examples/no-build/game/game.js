/**
 * ขอบคุณของขวัญ / Gift thanks — a small item with no build step: plain JavaScript in a classic
 * script, loaded after lp-sdk.global.js (which defines the global `LiveSDK`).
 *
 * Each gift shows a card that rises and fades. Bigger gifts make bigger cards. Cards take turns
 * across five lanes, so nothing is random (randomness: "none").
 */
/* global LiveSDK, document */
(function () {
  'use strict';

  var LANES = 5;
  var stage = document.getElementById('stage');
  var lane = 0;

  var widget = LiveSDK.createWidget({
    onLoad: function (w) {
      w.log('info', 'loaded ' + w.item.id + '@' + w.item.version);
    },
  });

  widget.on('gift', function (gift, w) {
    var settings = w.settings();
    var value = LiveSDK.giftValue(gift);
    if (value < settings.minValue) return;

    var card = document.createElement('div');
    card.className = 'card';
    card.style.setProperty('--accent', settings.color);
    card.style.setProperty('--scale', String(Math.min(2.5, 1 + Math.log10(value + 1) / 2)));
    card.style.setProperty('--lane', String(lane));
    lane = (lane + 1) % LANES;
    // Viewer names are untrusted: always textContent, never innerHTML.
    card.textContent = settings.showName
      ? w.t({
          th: gift.viewer.displayName + ' ส่ง ' + gift.giftName + ' x' + gift.quantity,
          en: gift.viewer.displayName + ' sent ' + gift.giftName + ' x' + gift.quantity,
        })
      : gift.giftName + ' x' + gift.quantity;
    stage.append(card);
    card.addEventListener('animationend', function () {
      card.remove();
    });
  });
})();
