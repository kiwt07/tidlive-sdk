/**
 * Builds the one-file SDK for games made with any tool (plain HTML/JS, another engine).
 *
 * Both outputs come from src/index.ts, minified, target chrome103 (OBS 30):
 *   dist/lp-sdk.js         ES module:  <script type="module">import { createWidget } from './lp-sdk.js'</script>
 *   dist/lp-sdk.global.js  classic script: <script src="lp-sdk.global.js"></script> -> window.LiveSDK.createWidget(...)
 * dist/ is git-ignored; copy the file you need next to your index.html.
 */
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type BuildOptions } from 'esbuild';
import { SDK_VERSION } from '../src/version.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function buildStandalone(outDir: string): Promise<{ esm: string; iife: string }> {
  await mkdir(outDir, { recursive: true });
  const common: BuildOptions = {
    entryPoints: [join(root, 'src/index.ts')],
    bundle: true,
    minify: true,
    target: 'chrome103',
    legalComments: 'none',
    banner: { js: `/*! tidLIVE SDK ${SDK_VERSION} */` },
    logLevel: 'silent',
  };
  const esm = join(outDir, 'lp-sdk.js');
  const iife = join(outDir, 'lp-sdk.global.js');
  await build({ ...common, format: 'esm', outfile: esm });
  await build({ ...common, format: 'iife', globalName: 'LiveSDK', outfile: iife });
  return { esm, iife };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await buildStandalone(join(root, 'dist'));
  process.stdout.write(`built ${out.esm}\nbuilt ${out.iife}\n`);
}
