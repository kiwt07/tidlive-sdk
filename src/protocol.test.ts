import { describe, expect, it } from 'vitest';
import { hostMessage, parseHostMessage, parseItemMessage, PROTOCOL_VERSION } from './index.js';

describe('protocol', () => {
  it('accepts well-formed item messages and stamps the version', () => {
    const r = parseItemMessage({ lp: PROTOCOL_VERSION, type: 'log', level: 'info', message: 'hi' });
    expect(r).toEqual({ ok: true, message: { lp: 1, type: 'log', level: 'info', message: 'hi' } });
    expect(hostMessage({ type: 'ping', seq: 3 })).toEqual({ lp: 1, type: 'ping', seq: 3 });
  });

  it('rejects other versions, unknown types, extra keys and oversized fields', () => {
    expect(parseItemMessage({ lp: 2, type: 'pong', seq: 1 }).ok).toBe(false);
    expect(parseItemMessage({ lp: 1, type: 'eval', code: 'x' }).ok).toBe(false);
    expect(parseItemMessage({ lp: 1, type: 'pong', seq: 1, extra: true }).ok).toBe(false);
    expect(
      parseItemMessage({ lp: 1, type: 'log', level: 'info', message: 'x'.repeat(2001) }).ok,
    ).toBe(false);
    expect(parseItemMessage({ lp: 1, type: 'pong', seq: -1 }).ok).toBe(false);
    expect(parseItemMessage('{"lp":1,"type":"pong","seq":1}').ok).toBe(false);
    expect(parseItemMessage(null).ok).toBe(false);
  });

  it('validates storage keys and value size', () => {
    const base = { lp: 1, type: 'storage_set', requestId: 1 };
    expect(parseItemMessage({ ...base, key: 'best.score', value: { n: 1 } }).ok).toBe(true);
    expect(parseItemMessage({ ...base, key: '../x', value: 1 }).ok).toBe(false);
    expect(parseItemMessage({ ...base, key: 'k', value: 'x'.repeat(17_000) }).ok).toBe(false);
  });

  it('does not let a __proto__ key through', () => {
    const evil = JSON.parse(
      '{"lp":1,"type":"pong","seq":1,"__proto__":{"polluted":true}}',
    ) as unknown;
    expect(parseItemMessage(evil).ok).toBe(false);
  });

  it('parses init with a manifest subset', () => {
    const r = parseHostMessage({
      lp: 1,
      type: 'init',
      item: {
        id: 'com.example.x',
        version: '1.0.0',
        name: { en: 'X' },
        category: 'effect',
        events: ['gift'],
        permissions: ['audio'],
      },
      settings: { color: '#ffffff' },
      locale: 'en',
      sdkVersion: '0.1.1',
    });
    expect(r.ok).toBe(true);
    const base = r.ok ? r.message : undefined;
    expect(parseHostMessage({ ...base, platformMode: 'tiktok' }).ok).toBe(true);
    expect(parseHostMessage({ ...base, platformMode: 'youtube' }).ok).toBe(false);
    expect(parseHostMessage({ lp: 1, type: 'event', event: { id: 'e', type: 'nope' } }).ok).toBe(
      false,
    );
  });
  describe('speech', () => {
    const speak = {
      lp: 1,
      type: 'speak',
      requestId: 1,
      text: 'สวัสดี',
      lang: 'th',
      rate: 1,
      volume: 1,
    };

    it('accepts a valid speak, speak_stop with and without an id, and speak_state', () => {
      expect(parseItemMessage(speak).ok).toBe(true);
      expect(parseItemMessage({ lp: 1, type: 'speak_stop' }).ok).toBe(true);
      expect(parseItemMessage({ lp: 1, type: 'speak_stop', requestId: 4 }).ok).toBe(true);
      expect(
        parseHostMessage({ lp: 1, type: 'speak_state', requestId: 1, state: 'ended' }).ok,
      ).toBe(true);
    });

    it.each([
      ['201 characters', { text: 'x'.repeat(201) }],
      ['empty text', { text: '' }],
      ['rate above 2', { rate: 2.1 }],
      ['rate below 0.5', { rate: 0.4 }],
      ['unknown language', { lang: 'de' }],
      ['volume above 1', { volume: 1.5 }],
    ])('rejects speak with %s', (_label, patch) => {
      expect(parseItemMessage({ ...speak, ...patch }).ok).toBe(false);
    });

    it('counts the text limit in code points, not UTF-16 units', () => {
      const astral = '\u{1D4D0}'; // 2 UTF-16 units, 1 code point
      expect(parseItemMessage({ ...speak, text: astral.repeat(200) }).ok).toBe(true);
      expect(parseItemMessage({ ...speak, text: astral.repeat(201) }).ok).toBe(false);
    });

    it('rejects an unknown speak_state', () => {
      expect(parseHostMessage({ lp: 1, type: 'speak_state', requestId: 1, state: 'x' }).ok).toBe(
        false,
      );
    });

    it('parses init with capabilities, and without', () => {
      const init = {
        lp: 1,
        type: 'init',
        item: {
          id: 'a.b',
          version: '1.0.0',
          name: { en: 'x' },
          category: 'widget',
          events: [],
          permissions: ['audio'],
        },
        settings: {},
        locale: 'th',
        sdkVersion: '0.1.1',
      };
      expect(parseHostMessage({ ...init, capabilities: ['speech'] }).ok).toBe(true);
      expect(parseHostMessage({ ...init, capabilities: ['speech', 'phone'] }).ok).toBe(true);
      expect(parseHostMessage(init).ok).toBe(true);
      expect(parseHostMessage({ ...init, capabilities: ['camera'] }).ok).toBe(false);
    });
  });
});
