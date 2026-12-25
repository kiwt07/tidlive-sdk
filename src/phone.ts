/**
 * Control from the streamer's phone: what the phone shows and what it sends back.
 *
 * An item never sends HTML or code. It names a *kind* of control and gives plain data; the phone
 * page draws it. The one kind so far is `targets`: things on a board that the streamer presses.
 *
 * The same checks run at every hop (item, sandbox host, overlay, API, phone page), so this file
 * imports nothing but the validator kit and works without a DOM.
 */
import {
  array,
  enumOf,
  type Infer,
  literal,
  number,
  object,
  optional,
  type Result,
  string,
  type Validator,
} from './validate.js';

/** Kinds of control the phone page can draw. Kept in sync with `phoneControl` in the manifest. */
export const PHONE_KINDS = ['targets'] as const;
export const PHONE_TARGET_SIZES = ['s', 'm', 'l'] as const;
export const PHONE_BOARD_SHAPES = ['round', 'square'] as const;
/** `burst`: big, with a splash at its place. `note`: a small tag. `done`: a banner at the bottom. */
export const PHONE_NOTICE_KINDS = ['burst', 'note', 'done'] as const;

/** Limits of what `widget.phone` can show. Text lengths are in code points, not UTF-16 units. */
export const PHONE_LIMITS = {
  targets: 24,
  notices: 3,
  /** Lines of one notice, each at most `labelChars` long. */
  noticeLines: 3,
  titleChars: 40,
  /** `status` and `hint`. */
  textChars: 120,
  labelChars: 80,
  /** The whole `data:` address of `board.picture`. It goes out with every state: keep it small. */
  pictureChars: 8192,
  targetIdChars: 32,
  pressIdChars: 64,
  /** At most one state in this time; the newest always goes out. */
  stateGapMs: 100,
} as const;

const targetNumber = number({ int: true, min: 0, max: 1_000_000_000 });
const targetName = string({ min: 1, max: PHONE_LIMITS.targetIdChars });
const targetId: Validator<number | string> = (input, path) =>
  typeof input === 'number' ? targetNumber(input, path) : targetName(input, path);
const percent = number({ min: 0, max: 100 });

const stateShape = object({
  kind: literal('targets'),
  /** Name of the game, in the streamer's language. */
  title: string({ min: 1, maxCodePoints: PHONE_LIMITS.titleChars }),
  /** One line about the game now, e.g. a count. */
  status: optional(string({ maxCodePoints: PHONE_LIMITS.textChars })),
  /** What to do. */
  hint: optional(string({ maxCodePoints: PHONE_LIMITS.textChars })),
  board: optional(
    object({
      /** `#rrggbb` */
      color: optional(string({ pattern: /^#[0-9a-fA-F]{6}$/ })),
      shape: optional(enumOf(PHONE_BOARD_SHAPES)),
      /**
       * Drawn behind the targets, over the whole board (10 wide, 11 high), in place of `color` and
       * `shape`: an SVG, PNG or WebP as a `data:` address. Shown as an image, so nothing in it runs
       * or loads. Say in `title`, `status` or `hint` whatever a screen reader has to know.
       */
      picture: optional(
        string({
          max: PHONE_LIMITS.pictureChars,
          pattern: /^data:image\/(?:svg\+xml|png|webp)(?:;base64)?,[\w%.~!*'()+/=-]+$/,
        }),
      ),
    }),
  ),
  targets: array(
    object({
      id: targetId,
      /** Centre, in percent of the board from the left and from the top. */
      x: percent,
      y: percent,
      size: enumOf(PHONE_TARGET_SIZES),
      /** Read by a screen reader; not drawn. */
      label: string({ min: 1, maxCodePoints: PHONE_LIMITS.labelChars }),
      /** 0 to 1: how far this target is done. */
      progress: optional(number({ min: 0, max: 1 })),
    }),
    { max: PHONE_LIMITS.targets },
  ),
  /**
   * Short messages over the board, such as who sent what was just popped. One appears when its `id`
   * is new, goes away by itself after a few seconds, and earlier when it is no longer in the state.
   * Leave it in the state: it is not shown twice, nor on a phone that opens later.
   */
  notices: optional(
    array(
      object({
        id: targetId,
        kind: enumOf(PHONE_NOTICE_KINDS),
        /** Of three lines, the first is small. */
        lines: array(string({ min: 1, maxCodePoints: PHONE_LIMITS.labelChars }), {
          max: PHONE_LIMITS.noticeLines,
        }),
        /** Where it happened, in percent of the board; the middle without them. */
        x: optional(percent),
        y: optional(percent),
      }),
      { max: PHONE_LIMITS.notices },
    ),
  ),
});

const actionShape = { kind: literal('press'), target: targetId };

/** Everything the phone shows. Send the whole state again after every change. */
export type PhoneState = Infer<typeof stateShape>;
/** One thing to press on the phone's board. */
export type PhoneTarget = PhoneState['targets'][number];

export const PhoneStateValidator: Validator<PhoneState> = (input, path = '') => {
  const r = stateShape(input, path);
  if (!r.ok) return r;
  const ids = new Set(r.value.targets.map((t) => t.id));
  return ids.size === r.value.targets.length
    ? r
    : { ok: false, error: `${path ? `${path}.` : ''}targets: ids must be unique` };
};

export const PhoneActionValidator = object(actionShape);
/** What an item gets when the streamer presses a target. */
export type PhoneAction = Infer<typeof PhoneActionValidator>;

/** The same press on its way from the phone. `id` is new for every press, so a repeat is known. */
export const PhonePressValidator = object({
  ...actionShape,
  id: string({ min: 1, max: PHONE_LIMITS.pressIdChars }),
});
export type PhonePress = Infer<typeof PhonePressValidator>;

export const parsePhoneState = (input: unknown): Result<PhoneState> => PhoneStateValidator(input);
export const parsePhonePress = (input: unknown): Result<PhonePress> => PhonePressValidator(input);

function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : text;
}

/** The state with its texts cut to the limits. Everything else is left for the validator. */
export function cutPhoneTexts(state: PhoneState): PhoneState {
  return {
    ...state,
    title: cut(state.title, PHONE_LIMITS.titleChars),
    ...(state.status === undefined ? {} : { status: cut(state.status, PHONE_LIMITS.textChars) }),
    ...(state.hint === undefined ? {} : { hint: cut(state.hint, PHONE_LIMITS.textChars) }),
    targets: state.targets.map((t) => ({ ...t, label: cut(t.label, PHONE_LIMITS.labelChars) })),
    ...(state.notices === undefined
      ? {}
      : {
          notices: state.notices.map((n) => ({
            ...n,
            lines: n.lines.map((line) => cut(line, PHONE_LIMITS.labelChars)),
          })),
        }),
  };
}

/**
 * Lets one value through at once, then at most one per `gapMs`. Values in between are replaced by
 * the newest, which always goes out.
 */
export function latestOnly<T>(
  gapMs: number,
  send: (value: T) => void,
): { push(value: T): void; stop(): void } {
  let waiting: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pass = (value: T) => {
    timer = setTimeout(() => {
      timer = undefined;
      const next = waiting;
      waiting = null;
      if (next) pass(next.value);
    }, gapMs);
    send(value);
  };
  return {
    push(value) {
      if (timer === undefined) pass(value);
      else waiting = { value };
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
      waiting = null;
    },
  };
}
