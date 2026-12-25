import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createWidget,
  parseHostMessage,
  parseItemMessage,
  type Capability,
  type PhoneAction,
  type PhoneState,
} from './index.js';
import { parsePhonePress, parsePhoneState, PHONE_LIMITS } from './phone.js';
import { createMockHost } from './testing.js';

const target = { id: 7, x: 40, y: 60.5, size: 'm', label: 'a pimple' } as const;
const state = {
  kind: 'targets',
  title: 'Pop It!',
  status: 'Popped 3',
  hint: 'Tap a pimple',
  board: { color: '#ffccaa', shape: 'round' },
  targets: [{ ...target, progress: 0.5 }],
} satisfies PhoneState;
const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>')}`;
const astral = '\u{1D4D0}'; // 2 UTF-16 units, 1 code point

describe('parsePhoneState', () => {
  it('accepts a full state, and the smallest one', () => {
    expect(parsePhoneState(state)).toEqual({ ok: true, value: state });
    expect(parsePhoneState({ kind: 'targets', title: 'X', targets: [] }).ok).toBe(true);
    expect(parsePhoneState({ ...state, targets: [{ ...target, id: 'left-1' }] }).ok).toBe(true);
  });

  it('accepts a picture for the board, as data only', () => {
    const board = (address: string) =>
      parsePhoneState({ ...state, board: { picture: address } }).ok;
    expect(board(picture)).toBe(true);
    expect(board('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    for (const address of [
      'https://x.example/face.svg',
      'data:text/html,%3Cb%3E',
      'data:image/svg+xml,<svg>',
      'data:image/png,x"onerror="y',
      'javascript:alert(1)',
      `${picture}${'x'.repeat(PHONE_LIMITS.pictureChars)}`,
    ])
      expect(board(address), address.slice(0, 40)).toBe(false);
  });

  it('accepts notices within the limits only', () => {
    const notice = { id: 'pop-1', kind: 'burst', lines: ['From', 'Mint', 'popped!'], x: 40, y: 60 };
    const ok = (...notices: unknown[]) => parsePhoneState({ ...state, notices }).ok;
    expect(ok(notice, { id: 2, kind: 'done', lines: ['All clear!'] })).toBe(true);
    expect(ok(notice, notice, notice, notice)).toBe(false);
    for (const bad of [
      { kind: 'html' },
      { lines: ['a', 'b', 'c', 'd'] },
      { lines: [''] },
      { lines: ['x'.repeat(PHONE_LIMITS.labelChars + 1)] },
      { x: 101 },
      { by: 'Mint' },
    ])
      expect(ok({ ...notice, ...bad }), JSON.stringify(bad).slice(0, 40)).toBe(false);
  });

  it('gives back a fresh object', () => {
    const r = parsePhoneState(state);
    expect(r.ok && r.value).not.toBe(state);
    expect(r.ok && r.value.targets[0]).not.toBe(state.targets[0]);
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['another kind', { ...state, kind: 'html' }],
    ['an unknown field', { ...state, html: '<b>x</b>' }],
    ['no title', { kind: 'targets', targets: [] }],
    ['a long title', { ...state, title: 'x'.repeat(PHONE_LIMITS.titleChars + 1) }],
    ['a long status', { ...state, status: 'x'.repeat(PHONE_LIMITS.textChars + 1) }],
    ['a colour that is not #rrggbb', { ...state, board: { color: 'url(//x.example)' } }],
    ['an unknown shape', { ...state, board: { shape: 'star' } }],
    ['too many targets', many(PHONE_LIMITS.targets + 1)],
    ['two targets with one id', { ...state, targets: [target, target] }],
    ['a target off the board', { ...state, targets: [{ ...target, x: 101 }] }],
    ['a position that is not a number', { ...state, targets: [{ ...target, y: Number.NaN }] }],
    ['an unknown size', { ...state, targets: [{ ...target, size: 'xl' }] }],
    ['a target with no label', { ...state, targets: [{ ...target, label: '' }] }],
    ['an unknown field in a target', { ...state, targets: [{ ...target, onclick: 'x' }] }],
    ['progress above 1', { ...state, targets: [{ ...target, progress: 1.1 }] }],
    ['a fraction as id', { ...state, targets: [{ ...target, id: 1.5 }] }],
    ['a long id', { ...state, targets: [{ ...target, id: 'x'.repeat(33) }] }],
  ])('refuses %s', (_label, input) => {
    expect(parsePhoneState(input).ok).toBe(false);
  });

  it('counts texts in code points and stays small at every limit', () => {
    const largest = {
      ...state,
      title: astral.repeat(PHONE_LIMITS.titleChars),
      status: astral.repeat(PHONE_LIMITS.textChars),
      hint: astral.repeat(PHONE_LIMITS.textChars),
      board: { ...state.board, picture: picture.padEnd(PHONE_LIMITS.pictureChars, 'x') },
      targets: Array.from({ length: PHONE_LIMITS.targets }, (_, i) => ({
        ...target,
        id: `${i}`.padEnd(32, '-'),
        label: astral.repeat(PHONE_LIMITS.labelChars),
        progress: 0.123456,
      })),
      notices: Array.from({ length: PHONE_LIMITS.notices }, (_, i) => ({
        id: `${i}`.padEnd(32, '-'),
        kind: 'burst',
        lines: Array.from({ length: PHONE_LIMITS.noticeLines }, () =>
          astral.repeat(PHONE_LIMITS.labelChars),
        ),
        x: 12.345678,
        y: 12.345678,
      })),
    };
    expect(parsePhoneState(largest).ok).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(largest)).length).toBeLessThan(24 * 1024);
  });
});

function many(n: number) {
  return { ...state, targets: Array.from({ length: n }, (_, id) => ({ ...target, id })) };
}

describe('parsePhonePress', () => {
  it('accepts a press with its own id', () => {
    const press = { kind: 'press', id: 'k3f-1', target: 7 };
    expect(parsePhonePress(press)).toEqual({ ok: true, value: press });
  });

  it.each<[string, unknown]>([
    ['no id', { kind: 'press', target: 7 }],
    ['an empty id', { kind: 'press', id: '', target: 7 }],
    ['a long id', { kind: 'press', id: 'x'.repeat(65), target: 7 }],
    ['no target', { kind: 'press', id: 'a' }],
    ['another kind', { kind: 'squeeze', id: 'a', target: 7 }],
    ['an unknown field', { kind: 'press', id: 'a', target: 7, by: 'Mint' }],
  ])('refuses %s', (_label, input) => {
    expect(parsePhonePress(input).ok).toBe(false);
  });
});

describe('phone messages', () => {
  it('checks the state and the action inside the message', () => {
    expect(parseItemMessage({ lp: 1, type: 'phone_state', state }).ok).toBe(true);
    expect(parseItemMessage({ lp: 1, type: 'phone_state', state: { ...state, x: 1 } }).ok).toBe(
      false,
    );
    const action = { kind: 'press', target: 7 };
    expect(parseHostMessage({ lp: 1, type: 'phone_action', action }).ok).toBe(true);
    expect(
      parseHostMessage({ lp: 1, type: 'phone_action', action: { ...action, by: 'x' } }).ok,
    ).toBe(false);
  });
});

describe('widget.phone', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const start = async (capabilities?: readonly Capability[]) => {
    const host = createMockHost(capabilities ? { capabilities } : {});
    const widget = createWidget({}, { transport: host.transport, captureErrors: false });
    await host.settle();
    await widget.whenLoaded();
    return { host, widget };
  };
  const titled = (title: string): PhoneState => ({ ...state, title });
  const titles = (host: { phoneStates: readonly PhoneState[] }) =>
    host.phoneStates.map((s) => s.title);

  it('is null without the capability, also beside speech', async () => {
    expect((await start()).widget.phone).toBeNull();
    expect((await start(['speech'])).widget.phone).toBeNull();
    const both = (await start(['speech', 'phone'])).widget;
    expect(both.speech).not.toBeNull();
    expect(both.phone).not.toBeNull();
  });

  it('sends the state', async () => {
    const { host, widget } = await start(['phone']);
    widget.phone!.publish(state);
    await host.settle();
    expect(host.phoneStates).toEqual([state]);
    expect(host.rejected).toEqual([]);
  });

  it('does not send the same state twice', async () => {
    const { host, widget } = await start(['phone']);
    widget.phone!.publish(state);
    await vi.advanceTimersByTimeAsync(PHONE_LIMITS.stateGapMs * 2);
    widget.phone!.publish(structuredClone(state));
    await vi.advanceTimersByTimeAsync(PHONE_LIMITS.stateGapMs * 2);
    expect(host.phoneStates).toHaveLength(1);
  });

  it('joins fast changes, and the newest always goes out', async () => {
    const { host, widget } = await start(['phone']);
    for (const t of ['a', 'b', 'c']) widget.phone!.publish(titled(t));
    await host.settle();
    expect(titles(host)).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(PHONE_LIMITS.stateGapMs);
    expect(titles(host)).toEqual(['a', 'c']);
  });

  it('goes back to the state on the phone when a change is undone in between', async () => {
    const { host, widget } = await start(['phone']);
    for (const t of ['a', 'b', 'a']) widget.phone!.publish(titled(t));
    await vi.advanceTimersByTimeAsync(PHONE_LIMITS.stateGapMs * 3);
    expect(titles(host).at(-1)).toBe('a');
  });

  it('cuts texts that are too long, by whole characters', async () => {
    const { host, widget } = await start(['phone']);
    widget.phone!.publish({
      ...state,
      title: astral.repeat(500),
      status: 'x'.repeat(500),
      targets: [{ ...target, label: 'y'.repeat(500) }],
      notices: [{ id: 1, kind: 'note', lines: ['z'.repeat(500)] }],
    });
    await host.settle();
    expect(host.rejected).toEqual([]);
    const [sent] = host.phoneStates;
    expect(sent!.title).toBe(`${astral.repeat(PHONE_LIMITS.titleChars - 1)}…`);
    expect(sent!.targets[0]!.label).toHaveLength(PHONE_LIMITS.labelChars);
    expect(sent!.notices![0]!.lines[0]).toHaveLength(PHONE_LIMITS.labelChars);
  });

  it('throws on a state the host would refuse', async () => {
    const { host, widget } = await start(['phone']);
    expect(() => {
      widget.phone!.publish({ ...state, targets: [{ ...target, x: 200 }] });
    }).toThrow(/targets\[0\]\.x/);
    await host.settle();
    expect(host.phoneStates).toEqual([]);
  });

  it('delivers actions until unsubscribed, and reports what a listener throws', async () => {
    const { host, widget } = await start(['phone']);
    const seen: PhoneAction[] = [];
    const off = widget.phone!.onAction((a) => seen.push(a));
    const offBad = widget.phone!.onAction(() => {
      throw new Error('boom');
    });
    host.phoneAction({ kind: 'press', target: 7 });
    await host.settle();
    expect(seen).toEqual([{ kind: 'press', target: 7 }]);
    expect(host.errors.map((e) => e.message)).toEqual(['boom']);
    off();
    offBad();
    host.phoneAction({ kind: 'press', target: 8 });
    await host.settle();
    expect(seen).toHaveLength(1);
  });

  it('sends and hears nothing after destroy', async () => {
    const { host, widget } = await start(['phone']);
    const seen: PhoneAction[] = [];
    const phone = widget.phone!;
    phone.onAction((a) => seen.push(a));
    phone.publish(titled('a'));
    phone.publish(titled('b'));
    await host.settle();
    widget.destroy();
    host.phoneAction({ kind: 'press', target: 7 });
    await vi.advanceTimersByTimeAsync(PHONE_LIMITS.stateGapMs * 3);
    expect(titles(host)).toEqual(['a']);
    expect(seen).toEqual([]);
  });
});
