import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildStandalone } from '../scripts/build-standalone.js';
import { SDK_VERSION } from './version.js';

let dir: string;
let out: { esm: string; iife: string };

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lp-sdk-'));
  out = await buildStandalone(dir);
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('standalone lp-sdk.js', () => {
  it('ESM file exports the SDK', async () => {
    expect(out.esm.endsWith('lp-sdk.js')).toBe(true);
    const mod = (await import(pathToFileURL(out.esm).href)) as Record<string, unknown>;
    expect(typeof mod.createWidget).toBe('function');
    expect(typeof mod.giftValue).toBe('function');
    expect(mod.SDK_VERSION).toBe(SDK_VERSION);
  });

  it('IIFE file defines globalThis.LiveSDK in a classic script', async () => {
    const ctx = vm.createContext({});
    vm.runInContext(await readFile(out.iife, 'utf8'), ctx);
    const sdk = vm.runInContext('LiveSDK', ctx) as Record<string, unknown>;
    expect(typeof sdk.createWidget).toBe('function');
    expect(typeof sdk.isEvent).toBe('function');
    expect(typeof sdk.resolveAsset).toBe('function');
    expect(sdk.SDK_VERSION).toBe(SDK_VERSION);
  });

  it.each(['esm', 'iife'] as const)('%s file carries the version header', async (k) => {
    const text = await readFile(out[k], 'utf8');
    expect(text.startsWith(`/*! tidLIVE SDK ${SDK_VERSION}`)).toBe(true);
  });

  it.each(['esm', 'iife'] as const)('%s file has no dynamic code', async (k) => {
    const text = await readFile(out[k], 'utf8');
    expect(text).not.toMatch(/\beval\s*\(/);
    expect(text).not.toMatch(/new\s+Function\s*\(/);
  });
});
