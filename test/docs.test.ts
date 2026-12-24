import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { SDK_VERSION } from '../src/index.js';

/** The READMEs are checked like code, so that they cannot go stale. */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const README_FILES = ['README.md', 'README.th.md'] as const;
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

const pkg = JSON.parse(read('package.json')) as { version: string; private?: boolean };
const { options } = ts.parseJsonConfigFileContent(
  ts.readConfigFile(path.join(ROOT, 'tsconfig.json'), () => read('tsconfig.json')).config,
  ts.sys,
  ROOT,
);

/** Fenced blocks of one language, each with the line it starts on. */
function blocks(markdown: string, lang: string): { line: number; code: string }[] {
  return [...markdown.matchAll(new RegExp(`^\`\`\`${lang}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map(
    (m) => ({
      line: markdown.slice(0, m.index).split('\n').length,
      code: m[1] ?? '',
    }),
  );
}

/** Type-checks samples as files of this project, where the package's name is its source. */
function typeErrors(samples: Map<string, string>): string[] {
  const files = new Map([...samples].map(([name, code]) => [path.join(ROOT, name), code]));
  const checked = { ...options, allowJs: true, checkJs: true, types: [] };
  const host = ts.createCompilerHost(checked);
  const disk = { ...host };
  host.fileExists = (f) => files.has(path.normalize(f)) || disk.fileExists(f);
  host.readFile = (f) => files.get(path.normalize(f)) ?? disk.readFile(f);
  host.getSourceFile = (f, languageVersion, ...rest) => {
    const code = files.get(path.normalize(f));
    return code === undefined
      ? disk.getSourceFile(f, languageVersion, ...rest)
      : ts.createSourceFile(f, code, languageVersion);
  };
  const program = ts.createProgram([...files.keys()], checked, host);
  return ts.getPreEmitDiagnostics(program).map((d) => {
    const at = d.file ? `${path.relative(ROOT, d.file.fileName)}: ` : '';
    return at + ts.flattenDiagnosticMessageText(d.messageText, '\n');
  });
}

describe.each(README_FILES)('%s', (file) => {
  const text = read(file);

  it('every TypeScript and JavaScript sample type-checks', () => {
    const samples = new Map<string, string>();
    for (const { line, code } of blocks(text, 'ts')) samples.set(`sample-line-${line}.ts`, code);
    expect(samples.size).toBeGreaterThan(10);
    expect(typeErrors(samples)).toEqual([]);

    // Plain scripts, where the one-file SDK has defined `LiveSDK`. An element that may be missing
    // is not the point there.
    const scripts = new Map<string, string>();
    for (const { line, code } of blocks(text, 'js')) scripts.set(`sample-line-${line}.js`, code);
    expect(scripts.size).toBeGreaterThan(0);
    const global = `declare const LiveSDK: typeof import('@tidlive/sdk');`;
    scripts.set('sample-global.d.ts', global);
    const errors = typeErrors(scripts).filter((e) => !e.includes("possibly 'null'"));
    expect(errors).toEqual([]);
  });

  it('every JSON sample parses', () => {
    for (const { code } of blocks(text, 'json'))
      expect(() => JSON.parse(code) as unknown).not.toThrow();
  });

  it('links to files that exist and to headings that exist', () => {
    const slug = (heading: string) =>
      heading
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
        .trim()
        .replace(/\s/g, '-');
    const headings = (markdown: string) =>
      [...markdown.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^#+ (.+)$/gm)].map((m) =>
        slug(m[1] ?? ''),
      );
    for (const [, link = ''] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(link)) continue;
      const [target = '', hash] = link.split('#');
      expect(target === '' || existsSync(path.join(ROOT, target)), link).toBe(true);
      if (hash !== undefined) expect(headings(target ? read(target) : text), link).toContain(hash);
    }
  });

  it('names this version, and says so while the package is not published', () => {
    for (const [, version] of text.matchAll(/tidlive-sdk-([\d.]+)\.tgz/g))
      expect(version).toBe(pkg.version);
    const note = file === 'README.md' ? 'not on the npm registry yet' : 'ยังไม่อยู่บน npm';
    expect(text.includes(note)).toBe(pkg.private === true);
  });
});

it('both READMEs have the same samples', () => {
  const [en, th] = README_FILES.map((f) => read(f).match(/^```\w+\n[\s\S]*?^```$/gm));
  expect(th).toEqual(en);
});

it('the version is the same everywhere', () => {
  expect(pkg.version).toBe(SDK_VERSION);
});

describe('public API', () => {
  const entries = { 'src/index.ts': '@tidlive/sdk', 'src/testing.ts': '@tidlive/sdk/testing' };
  const roots = Object.keys(entries).map((f) => path.join(ROOT, f));
  const program = ts.createProgram(roots, options);
  const checker = program.getTypeChecker();
  const exported = roots.flatMap((file) => {
    const module = checker.getSymbolAtLocation(program.getSourceFile(file)!)!;
    return checker.getExportsOfModule(module).map((s) => ({
      name: s.name,
      symbol: s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s,
    }));
  });

  it('every export has a comment', () => {
    expect(exported.length).toBeGreaterThan(50);
    const silent = exported.filter((e) => e.symbol.getDocumentationComment(checker).length === 0);
    expect(silent.map((e) => e.name)).toEqual([]);
  });

  it.each(README_FILES)('every export is in the API overview of %s', (file) => {
    const inTables = read(file)
      .split('\n')
      .filter((l) => l.startsWith('|'))
      .map((l) => l.split('|')[1] ?? '')
      .join(' ');
    const named = new Set([...inTables.matchAll(/`(\w+)/g)].map((m) => m[1]));
    expect(exported.map((e) => e.name).filter((name) => !named.has(name))).toEqual([]);
  });
});
