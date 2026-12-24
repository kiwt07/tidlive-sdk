/**
 * A tiny, dependency-free validator kit used for the postMessage protocol.
 *
 * Why not zod: the SDK is bundled into every marketplace item, so it must stay
 * small and has no dependencies. The API mirrors zod's shape (strict objects,
 * discriminated unions, inferred types) so it can be swapped for zod later
 * without changing any message definition.
 *
 * Every object validator is strict (unknown keys are rejected) and builds a
 * fresh object, so prototype keys or extra fields never reach handlers.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export interface Validator<T> {
  (input: unknown, path?: string): Result<T>;
}

/** Marks an object field as optional (absent key, never `undefined`). */
export interface OptionalValidator<T> extends Validator<T | undefined> {
  readonly optional: true;
}

export type Infer<V> = V extends Validator<infer T> ? T : never;

/** Anything that survives `JSON.stringify` and `JSON.parse`. */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type Shape = Record<string, Validator<unknown>>;
type OptionalKeys<S extends Shape> = {
  [K in keyof S]: S[K] extends { optional: true } ? K : never;
}[keyof S];
type Simplify<T> = { [K in keyof T]: T[K] } & {};
export type ObjectOutput<S extends Shape> = Simplify<
  { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & {
    [K in OptionalKeys<S>]?: Exclude<Infer<S[K]>, undefined>;
  }
>;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (path: string, message: string): { ok: false; error: string } => ({
  ok: false,
  error: `${path || '(root)'}: ${message}`,
});

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

export function string(
  opts: { min?: number; max?: number; maxCodePoints?: number; pattern?: RegExp } = {},
): Validator<string> {
  return (input, path = '') => {
    if (typeof input !== 'string') return fail(path, 'expected string');
    if (opts.min !== undefined && input.length < opts.min) return fail(path, 'too short');
    if (opts.max !== undefined && input.length > opts.max) return fail(path, 'too long');
    // A code point is at most 2 UTF-16 units, so only count when the length could exceed it.
    if (
      opts.maxCodePoints !== undefined &&
      input.length > opts.maxCodePoints &&
      Array.from(input).length > opts.maxCodePoints
    ) {
      return fail(path, 'too long');
    }
    if (opts.pattern && !opts.pattern.test(input)) return fail(path, 'invalid format');
    return ok(input);
  };
}

export function number(
  opts: { int?: boolean; min?: number; max?: number } = {},
): Validator<number> {
  return (input, path = '') => {
    if (typeof input !== 'number' || !Number.isFinite(input)) return fail(path, 'expected number');
    if (opts.int && !Number.isInteger(input)) return fail(path, 'expected integer');
    if (opts.min !== undefined && input < opts.min) return fail(path, 'too small');
    if (opts.max !== undefined && input > opts.max) return fail(path, 'too large');
    return ok(input);
  };
}

export function boolean(): Validator<boolean> {
  return (input, path = '') =>
    typeof input === 'boolean' ? ok(input) : fail(path, 'expected boolean');
}

export function literal<const L extends string | number>(value: L): Validator<L> {
  return (input, path = '') =>
    input === value ? ok(value) : fail(path, `expected ${JSON.stringify(value)}`);
}

export function enumOf<const T extends readonly string[]>(values: T): Validator<T[number]> {
  const allowed: ReadonlySet<unknown> = new Set(values);
  return (input, path = '') =>
    allowed.has(input) ? ok(input as T[number]) : fail(path, `expected one of ${values.join('|')}`);
}

export function optional<T>(inner: Validator<T>): OptionalValidator<T> {
  const v = (input: unknown, path = ''): Result<T | undefined> =>
    input === undefined ? ok(undefined) : inner(input, path);
  return Object.assign(v, { optional: true as const });
}

export function array<T>(item: Validator<T>, opts: { max?: number } = {}): Validator<T[]> {
  return (input, path = '') => {
    if (!Array.isArray(input)) return fail(path, 'expected array');
    if (opts.max !== undefined && input.length > opts.max) return fail(path, 'too many items');
    const out: T[] = [];
    for (let i = 0; i < input.length; i++) {
      const r = item(input[i], `${path}[${i}]`);
      if (!r.ok) return r;
      out.push(r.value);
    }
    return ok(out);
  };
}

/** Strict object: rejects unknown keys and returns a fresh object. */
export function object<S extends Shape>(shape: S): Validator<ObjectOutput<S>> {
  return (input, path = '') => {
    if (!isRecord(input)) return fail(path, 'expected object');
    for (const key of Object.keys(input)) {
      if (!Object.hasOwn(shape, key)) return fail(path, `unknown key "${key}"`);
    }
    const out: Record<string, unknown> = {};
    for (const [key, validate] of Object.entries(shape)) {
      const r = validate(input[key], path ? `${path}.${key}` : key);
      if (!r.ok) return r;
      if (r.value !== undefined) out[key] = r.value;
    }
    return ok(out as ObjectOutput<S>);
  };
}

export function record<T>(
  value: Validator<T>,
  opts: { maxKeys?: number; key?: RegExp } = {},
): Validator<Record<string, T>> {
  return (input, path = '') => {
    if (!isRecord(input)) return fail(path, 'expected object');
    const keys = Object.keys(input);
    if (opts.maxKeys !== undefined && keys.length > opts.maxKeys)
      return fail(path, 'too many keys');
    const out: Record<string, T> = {};
    for (const key of keys) {
      if (key === '__proto__' || (opts.key && !opts.key.test(key))) {
        return fail(path, `invalid key "${key}"`);
      }
      const r = value(input[key], path ? `${path}.${key}` : key);
      if (!r.ok) return r;
      out[key] = r.value;
    }
    return ok(out);
  };
}

/**
 * Any JSON value up to `maxBytes` once serialized. The value is round-tripped
 * through JSON, which strips functions, class instances and cycles.
 */
export function json(opts: { maxBytes: number }): Validator<JsonValue> {
  return (input, path = '') => {
    let text: string | undefined;
    try {
      text = stringify(input);
    } catch {
      return fail(path, 'not serializable');
    }
    if (text === undefined) return fail(path, 'not serializable');
    if (text.length > opts.maxBytes) return fail(path, `larger than ${opts.maxBytes} bytes`);
    return ok(JSON.parse(text) as JsonValue);
  };
}

/** JSON.stringify returns undefined for functions and `undefined`; the lib type hides that. */
const stringify = JSON.stringify as (value: unknown) => string | undefined;

type Variants = Record<string, Validator<unknown>>;

/** Union keyed by a discriminator field (like `z.discriminatedUnion`). */
export function discriminated<V extends Variants>(
  key: string,
  variants: V,
): Validator<{ [K in keyof V]: Infer<V[K]> }[keyof V]> {
  return (input, path = '') => {
    if (!isRecord(input)) return fail(path, 'expected object');
    const tag = input[key];
    if (typeof tag !== 'string' || !Object.hasOwn(variants, tag)) {
      return fail(path ? `${path}.${key}` : key, 'unknown variant');
    }
    return variants[tag]!(input, path) as Result<{ [K in keyof V]: Infer<V[K]> }[keyof V]>;
  };
}

export function custom<T>(check: (input: unknown) => input is T, message: string): Validator<T> {
  return (input, path = '') => (check(input) ? ok(input) : fail(path, message));
}
