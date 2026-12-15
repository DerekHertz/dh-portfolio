#!/usr/bin/env node
// test-staleness.mjs: a merge-gate check for stale, skipped or ballooning tests.
// Node 18+, ESM, no dependencies. Copy it to <repo>/scripts/ and put
// test-staleness.config.json at the repo root (see README.md beside this file).
//
//   node scripts/test-staleness.mjs [--root <dir>] [--config <file>]
//        [--base <ref> [--pr-body <file>]] [--json <file>]
//   node scripts/test-staleness.mjs --self-test
//
// Checks: imports of deleted/renamed source (JS/TS + Rust), named imports a module
// no longer exports, silent/conditional skips, and PR test growth with no prune note.
// Exit: 0 clean, 1 findings, 2 usage/config error.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(import.meta.url);
const CONFIG_NAME = 'test-staleness.config.json';
const JS_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];
const RESOLVE_EXTS = [...JS_EXTS, '.d.ts', '.json', '.node', '.vue', '.svelte'];
const JS_TEST_EXT = '{js,jsx,ts,tsx,mjs,cjs,mts,cts}';

const DEFAULTS = {
  testGlobs: {
    js: [`**/*.{test,spec}.${JS_TEST_EXT}`, `**/__tests__/**/*.${JS_TEST_EXT}`],
    rust: ['**/tests/**/*.rs'],
  },
  sourceRoots: ['.'],
  exclude: ['node_modules', '.git', 'target', 'dist', 'build', 'coverage', 'out', '.next', '.turbo', 'vendor'],
  allowMarker: 'staleness-allow:',
  ratioThreshold: 5,
  minAddedLines: 40,
  rustInlineTests: true,
};
const CONFIG_KEYS = new Set([...Object.keys(DEFAULTS), '$schema', '$comment']);

class UsageError extends Error {}

// ---------------------------------------------------------------- CLI

function parseArgs(argv) {
  const a = {};
  const takes = { '--root': 'root', '--config': 'config', '--base': 'base', '--pr-body': 'prBody', '--json': 'json' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--self-test') a.selfTest = true;
    else if (k === '--help' || k === '-h') a.help = true;
    else if (takes[k]) {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new UsageError(`${k} needs a value`);
      a[takes[k]] = v;
    } else throw new UsageError(`unknown argument: ${k}`);
  }
  if (a.prBody && !a.base) throw new UsageError('--pr-body needs --base');
  return a;
}

const USAGE = `usage: node test-staleness.mjs [--root <dir>] [--config <file>] [--base <ref> [--pr-body <file>]] [--json <file>]
       node test-staleness.mjs --self-test
exit: 0 clean, 1 findings, 2 usage/config error`;

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`test-staleness: ${e.message}\n${USAGE}`);
    return 2;
  }
  if (args.help) { console.log(USAGE); return 0; }
  if (args.selfTest) return selfTest();
  try {
    const root = path.resolve(args.root ?? process.cwd());
    if (!isDir(root)) throw new UsageError(`root is not a directory: ${root}`);
    const cfg = loadConfig(root, args.config);
    const result = scan(root, cfg);
    if (args.base) result.growth = growthCheck(root, cfg, args.base, args.prBody, result.findings);
    const exitCode = result.findings.length ? 1 : 0;
    report(result, cfg, exitCode);
    if (args.json) {
      const json = { tool: 'test-staleness', root, config: cfg.source, exitCode, findings: result.findings, testFilesScanned: result.scanned, growth: result.growth ?? null };
      fs.writeFileSync(path.resolve(args.json), JSON.stringify(json, null, 2) + '\n');
    }
    return exitCode;
  } catch (e) {
    console.error(`test-staleness: ${e instanceof UsageError ? '' : 'internal error: '}${e.message}`);
    return 2;
  }
}

function report(result, cfg, exitCode) {
  const g = result.growth;
  const growthLine = g ? `; test lines vs ${g.base}: +${g.added}/-${g.removed}${g.pruneNote ? ' (prune note found)' : ''}` : '';
  if (!exitCode) {
    console.log(`test-staleness: clean (${result.scanned} test files scanned${growthLine})`);
    return;
  }
  console.log(`test-staleness: ${result.findings.length} finding(s) (${result.scanned} test files scanned${growthLine})`);
  for (const f of result.findings) console.log(`  ${f.file}:${f.line}  [${f.check}] ${f.message}`);
  console.log(`To allow a deliberate case, put "${cfg.allowMarker} <reason>" on the same or previous line.`);
}

// ---------------------------------------------------------------- config

function loadConfig(root, explicit) {
  const file = explicit ? path.resolve(explicit) : path.join(root, CONFIG_NAME);
  let user = {};
  const present = fs.existsSync(file);
  if (present) {
    try { user = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new UsageError(`config ${file}: invalid JSON (${e.message})`); }
  } else if (explicit) throw new UsageError(`config not found: ${file}`);
  if (!isPlainObject(user)) throw new UsageError(`config ${file}: must be a JSON object`);
  const errs = Object.keys(user).filter((k) => !CONFIG_KEYS.has(k)).map((k) => `unknown key "${k}"`);
  const cfg = { ...DEFAULTS, ...user, source: present ? file : '(defaults)' };
  const strArr = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string' && s.length);
  if (!isPlainObject(cfg.testGlobs) || !Object.keys(cfg.testGlobs).length || !Object.values(cfg.testGlobs).every(strArr))
    errs.push('testGlobs must be { "<language>": ["<glob>", ...] }');
  if (!strArr(cfg.sourceRoots) || !cfg.sourceRoots.length) errs.push('sourceRoots must be a non-empty array of paths');
  if (!strArr(cfg.exclude)) errs.push('exclude must be an array of directory names');
  if (typeof cfg.allowMarker !== 'string' || !cfg.allowMarker.trim()) errs.push('allowMarker must be a non-empty string');
  if (typeof cfg.ratioThreshold !== 'number' || !(cfg.ratioThreshold > 0)) errs.push('ratioThreshold must be a number > 0');
  if (!Number.isInteger(cfg.minAddedLines) || cfg.minAddedLines < 0) errs.push('minAddedLines must be an integer >= 0');
  if (typeof cfg.rustInlineTests !== 'boolean') errs.push('rustInlineTests must be true or false');
  if (errs.length) throw new UsageError(`config ${file}: ${errs.join('; ')}`);
  cfg.globRes = Object.entries(cfg.testGlobs).map(([lang, gs]) => ({ lang, res: gs.map(globToRegExp) }));
  cfg.excludeSet = new Set(cfg.exclude);
  cfg.allowRe = new RegExp(escapeRe(cfg.allowMarker) + '\\s*\\S');
  for (const r of cfg.sourceRoots) if (!isDir(path.resolve(root, r))) throw new UsageError(`config ${file}: source root not found: ${r}`);
  return cfg;
}

function testLanguage(rel, cfg) {
  if (rel.split('/').some((seg) => cfg.excludeSet.has(seg))) return null;
  for (const { lang, res } of cfg.globRes) if (res.some((re) => re.test(rel))) return lang;
  return null;
}

function globToRegExp(glob) {
  let g = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!g.includes('/')) g = '**/' + g;
  return new RegExp('^' + globBody(g) + '$');
}

function globBody(g) {
  let out = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') {
      if ((i === 0 || g[i - 1] === '/') && g[i + 2] === '/') { out += '(?:[^/]+/)*'; i += 2; } else { out += '.*'; i += 1; }
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '{') {
      const end = matchingClose(g, i, '{', '}');
      if (end < 0) { out += '\\{'; continue; }
      out += '(?:' + splitTopLevel(g.slice(i + 1, end), ',').map(globBody).join('|') + ')';
      i = end;
    } else out += escapeRe(c);
  }
  return out;
}

// ---------------------------------------------------------------- scan

function scan(root, cfg) {
  const ctx = { root, cfg, exports: new Map(), stripped: new Map(), crates: new Map() };
  const files = new Set();
  for (const r of cfg.sourceRoots) walk(path.resolve(root, r), cfg.excludeSet, files);
  for (const f of files) {
    if (path.basename(f) === 'Cargo.toml') {
      const name = crateName(readText(f));
      if (name) ctx.crates.set(name, path.dirname(f));
    }
  }
  const findings = [];
  let scanned = 0;
  for (const file of [...files].sort()) {
    const rel = relPath(root, file);
    let lang = testLanguage(rel, cfg);
    const ext = path.extname(file);
    if (!lang && ext === '.rs' && cfg.rustInlineTests) {
      if (/#\[\s*(?:cfg\s*\(\s*test\s*\)|test)\s*\]/.test(stripped(ctx, file, 'rust'))) lang = 'rust';
    }
    if (!lang) continue;
    const kind = ext === '.rs' ? 'rust' : JS_EXTS.includes(ext) ? 'js' : null;
    if (!kind) continue; // other languages: counted for PR growth only
    scanned++;
    const raw = [];
    if (kind === 'js') checkJs(ctx, file, raw);
    else checkRust(ctx, file, raw);
    const lines = readText(file).split(/\r?\n/);
    const allowed = (n) => cfg.allowRe.test(lines[n - 1] ?? '') || cfg.allowRe.test(lines[n - 2] ?? '');
    for (const f of raw) if (!allowed(f.line)) findings.push({ check: f.check, file: rel, line: f.line, message: f.message });
  }
  return { findings, scanned };
}

function walk(dir, exclude, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!exclude.has(e.name)) walk(p, exclude, out); } else if (e.isFile()) out.add(p);
  }
}

// ---------------------------------------------------------------- JS / TS

function checkJs(ctx, file, out) {
  const code = stripped(ctx, file, 'js');
  const starts = lineStarts(code);
  const add = (idx, check, message) => out.push({ check, line: lineAt(starts, idx), message });

  for (const imp of jsImports(code)) {
    if (!/^\.\.?(\/|$)/.test(imp.spec)) continue;
    const target = resolveJs(path.dirname(file), imp.spec);
    if (!target) {
      add(imp.index, 'unresolved-import', `${imp.kind} '${imp.spec}' does not resolve to a file (source deleted or renamed?)`);
      continue;
    }
    if (!imp.names.length || !JS_EXTS.includes(path.extname(target))) continue;
    const exported = jsExports(ctx, target);
    if (!exported) continue; // `export *`, CommonJS or destructured exports: unknown, don't guess
    for (const n of imp.names)
      if (!exported.has(n)) add(imp.index, 'missing-export', `'${n}' is not exported by ${relPath(ctx.root, target)} (renamed or removed?)`);
  }

  const skipRes = [
    [/(?<![\w$.])(?:describe|it|test|suite|context|bench)(?:\.[\w$]+)*?\.(skip|skipIf|todo)\b/g, (m) => m[0]],
    [/(?<![\w$.])(xit|xdescribe|xtest|xcontext)\s*\(/g, (m) => m[1]],
    [/(?<![\w$.])(?:describe|it|test|suite)(?:\.[\w$]+)*?\.runIf\s*\(\s*!/g, (m) => `${m[0].replace(/\s+/g, '')}…)`],
  ];
  for (const [re, label] of skipRes)
    for (const m of code.matchAll(re)) add(m.index, 'skip', `skipped test '${label(m)}' has no allow-marker with a reason`);

  // A test body whose first statement is `if (!cond) return`: a silent skip.
  const head = /(?<![\w$.])(?:it|test)(?:\.[\w$]+)*\s*\(\s*(['"`])(?:\\.|(?!\1)[^\\])*\1\s*,\s*(?:async\s+)?(?:function\s*[\w$]*\s*)?(?:\([^)]*\)|[\w$]+)\s*(?:=>\s*)?\{\s*if\s*\(\s*!/g;
  for (const m of code.matchAll(head)) {
    const open = code.lastIndexOf('(', m.index + m[0].length);
    const close = matchingClose(code, open, '(', ')');
    if (close > 0 && /^\s*(?:\{\s*)?return\b/.test(code.slice(close + 1, close + 40)))
      add(m.index, 'skip', 'test body starts with `if (!…) return` (silent skip) and has no allow-marker');
  }
}

function jsImports(code) {
  const out = [];
  const push = (index, kind, spec, clause = '') => out.push({ index, kind, spec, names: namedImports(clause) });
  for (const m of code.matchAll(/(?<![\w$.])(import|export)\s+(?:type\s+)?([\w$*{}\s,]*?)\s*from\s*(['"])([^'"\n]+)\3/g))
    push(m.index, m[1], m[4], m[2]);
  for (const m of code.matchAll(/(?<![\w$.])import\s*(['"])([^'"\n]+)\1/g)) push(m.index, 'import', m[2]);
  for (const m of code.matchAll(/(?<![\w$.])import\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g)) push(m.index, 'import()', m[2]);
  for (const m of code.matchAll(/(?<![\w$.])require\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g)) push(m.index, 'require', m[2]);
  for (const m of code.matchAll(/(?<![\w$.])(vi|jest)\.(mock|doMock|unmock|importActual|requireActual|importMock|requireMock)\s*\(\s*(['"])([^'"\n]+)\3/g))
    push(m.index, `${m[1]}.${m[2]}`, m[4]);
  return out;
}

function namedImports(clause) {
  const m = /\{([^}]*)\}/.exec(clause);
  if (!m) return [];
  return m[1].split(',').map((p) => p.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim()).filter((n) => /^[\w$]+$/.test(n));
}

function resolveJs(dir, spec) {
  const base = path.resolve(dir, spec.replace(/[?#].*$/, ''));
  const cands = [base, ...RESOLVE_EXTS.map((e) => base + e)];
  const ext = path.extname(base);
  const swap = { '.js': ['.ts', '.tsx'], '.jsx': ['.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] }[ext];
  if (swap) for (const e of swap) cands.push(base.slice(0, -ext.length) + e);
  for (const e of RESOLVE_EXTS) cands.push(path.join(base, 'index' + e));
  const hit = cands.find((c) => existsExact(c, 'file'));
  if (hit) return hit;
  return existsExact(base, 'dir') && existsExact(path.join(base, 'package.json'), 'file') ? base : null;
}

function jsExports(ctx, file) {
  if (ctx.exports.has(file)) return ctx.exports.get(file);
  const code = stripped(ctx, file, 'js');
  let names = new Set();
  const unknown =
    /(?<![\w$.])export\s*\*\s*from\b/.test(code) ||
    /(?<![\w$.])module\.exports\b|(?<![\w$.])exports\.[\w$]+\s*=|(?<![\w$.])export\s*=/.test(code) ||
    /(?<![\w$.])export\s+(?:declare\s+)?(?:const|let|var)\s*[{[]/.test(code);
  if (unknown) names = null;
  else {
    const decl = /(?<![\w$.])export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\s*\*?\s*|(class|const\s+enum|const|let|var|type|interface|enum|namespace|module)\s+)([\w$]+)/g;
    for (const m of code.matchAll(decl)) {
      names.add(m[2]);
      if (/^(const|let|var)$/.test(m[1] ?? '')) for (const n of moreDeclarators(code, m.index + m[0].length)) names.add(n);
    }
    if (/(?<![\w$.])export\s+default\b/.test(code)) names.add('default');
    for (const m of code.matchAll(/(?<![\w$.])export\s+(?:type\s+)?\{([^}]*)\}/g))
      for (const part of m[1].split(',')) {
        const p = part.trim().replace(/^type\s+/, '');
        if (!p) continue;
        const bits = p.split(/\s+as\s+/);
        names.add(bits[bits.length - 1].trim());
      }
    for (const m of code.matchAll(/(?<![\w$.])export\s*\*\s*as\s+([\w$]+)/g)) names.add(m[1]);
    for (const m of code.matchAll(/(?<![\w$.])export\s+import\s+([\w$]+)/g)) names.add(m[1]);
  }
  ctx.exports.set(file, names);
  return names;
}

// `export const a = 1, b = 2;` -> ['b']
function moreDeclarators(code, from) {
  const names = [];
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (--depth < 0) break; }
    else if (depth === 0 && c === ';') break;
    else if (depth === 0 && c === '\n' && /^\s*(?:export|import|const|let|var|function|class)\b/.test(code.slice(i + 1, i + 40))) break;
    else if (depth === 0 && c === ',') {
      const m = /^\s*([\w$]+)\s*[=:,;\n]/.exec(code.slice(i + 1, i + 200));
      if (m) names.push(m[1]);
    }
  }
  return names;
}

// ---------------------------------------------------------------- Rust

function checkRust(ctx, file, out) {
  const code = stripped(ctx, file, 'rust');
  const starts = lineStarts(code);
  const add = (idx, check, message) => out.push({ check, line: lineAt(starts, idx), message });

  // `mod x;` and `#[path = "…"] mod x;` at file level.
  const modRe = /((?:#\[[^\]]*\]\s*)*)(?<![\w])(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+([A-Za-z_]\w*)\s*;/g;
  let depth = 0, pos = 0;
  for (const m of code.matchAll(modRe)) {
    const modIdx = m.index + m[1].length;
    for (; pos < modIdx; pos++) { if (code[pos] === '{') depth++; else if (code[pos] === '}') depth--; }
    if (depth !== 0) continue; // inside an inline module: path rules differ, skip
    const pathAttr = /#\[\s*path\s*=\s*"([^"]+)"\s*\]/.exec(m[1]);
    if (pathAttr) {
      const target = path.resolve(path.dirname(file), pathAttr[1]);
      if (!existsExact(target, 'file')) add(modIdx, 'unresolved-module', `mod ${m[2]}: #[path] target ${relPath(ctx.root, target)} does not exist`);
      continue;
    }
    const dir = rustModDir(file);
    const a = path.join(dir, `${m[2]}.rs`), b = path.join(dir, m[2], 'mod.rs');
    if (!existsExact(a, 'file') && !existsExact(b, 'file'))
      add(modIdx, 'unresolved-module', `mod ${m[2]}: neither ${relPath(ctx.root, a)} nor ${relPath(ctx.root, b)} exists (source deleted or renamed?)`);
  }

  // `use crate::a::b` and `use <crate_name>::a::b`.
  for (const m of code.matchAll(/(?<![\w])use\s+([^;]+);/g)) {
    const tree = m[1].replace(/\s+as\s+\w+/g, '').replace(/\s+/g, '').replace(/^::/, '');
    for (const p of expandUseTree(tree)) {
      const segs = p.split('::').filter(Boolean);
      if (segs.length < 2) continue;
      let rootFile = null;
      if (segs[0] === 'crate') rootFile = rustCrateRoot(file);
      else if (ctx.crates.has(segs[0])) rootFile = libRoot(ctx.crates.get(segs[0]));
      if (!rootFile) continue;
      const problem = resolveRustPath(ctx, rootFile, segs.slice(1));
      if (problem) add(m.index, 'unresolved-module', `use ${segs.join('::')}: ${problem}`);
    }
  }

  for (const m of code.matchAll(/#\[\s*ignore\b[^\]]*\]/g)) add(m.index, 'skip', `'${m[0]}' test has no allow-marker with a reason`);
}

function expandUseTree(t) {
  const brace = t.indexOf('{');
  if (brace < 0) return [t.replace(/::\*$/, '')];
  const end = matchingClose(t, brace, '{', '}');
  if (end < 0) return [];
  const prefix = t.slice(0, brace);
  return splitTopLevel(t.slice(brace + 1, end), ',')
    .filter(Boolean)
    .flatMap((part) => (part === 'self' ? [prefix.replace(/::$/, '')] : expandUseTree(prefix + part)));
}

function resolveRustPath(ctx, rootFile, segs) {
  let modFile = rootFile;
  let modDir = path.dirname(rootFile);
  for (const seg of segs) {
    if (!/^[A-Za-z_]\w*$/.test(seg) || seg === 'self' || seg === 'super') return null;
    const a = path.join(modDir, `${seg}.rs`), b = path.join(modDir, seg, 'mod.rs');
    if (existsExact(a, 'file')) { modFile = a; modDir = path.join(modDir, seg); continue; }
    if (existsExact(b, 'file')) { modFile = b; modDir = path.join(modDir, seg); continue; }
    const parent = stripped(ctx, modFile, 'rust');
    if (new RegExp(`(?<![\\w])mod\\s+${seg}\\s*;`).test(parent)) {
      if (/#\[\s*path\s*=/.test(parent)) return null;
      return `module '${seg}' is declared in ${relPath(ctx.root, modFile)} but neither ${relPath(ctx.root, a)} nor ${relPath(ctx.root, b)} exists`;
    }
    const declared =
      new RegExp(`(?<![\\w])(?:fn|struct|enum|trait|type|const|static|mod|union|macro_rules!)\\s+${seg}\\b`).test(parent) ||
      new RegExp(`(?<![\\w])use\\s+[^;]*\\b${seg}\\b[^;]*;`).test(parent) ||
      /(?<![\w])use\s+[^;]*::\*\s*;/.test(parent) ||
      new RegExp(`(?<![\\w])extern\\s+crate\\s+\\w+\\s+as\\s+${seg}\\b`).test(parent);
    if (declared) return null; // an item (fn, type, re-export…): stop walking
    return `'${seg}' not found: no ${relPath(ctx.root, a)}, ${relPath(ctx.root, b)}, or item in ${relPath(ctx.root, modFile)} (source deleted or renamed?)`;
  }
  return null;
}

function isRustCrateRoot(file) {
  const dir = path.dirname(file), up = path.dirname(dir), name = path.basename(dir);
  if (['tests', 'benches', 'examples'].includes(name) && fs.existsSync(path.join(up, 'Cargo.toml'))) return true;
  if (name === 'bin' && path.basename(up) === 'src') return true;
  return path.basename(file) === 'build.rs' && fs.existsSync(path.join(dir, 'Cargo.toml'));
}

function rustModDir(file) {
  const base = path.basename(file);
  if (['mod.rs', 'lib.rs', 'main.rs'].includes(base) || isRustCrateRoot(file)) return path.dirname(file);
  return path.join(path.dirname(file), base.slice(0, -3));
}

function rustCrateRoot(file) {
  let dir = path.dirname(file);
  for (let i = 0; i < 40; i++) {
    if (fs.existsSync(path.join(dir, 'Cargo.toml'))) break;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  const rel = relPath(dir, file).split('/');
  if (rel[0] === 'src') return libRoot(dir) ?? (existsExact(path.join(dir, 'src', 'main.rs'), 'file') ? path.join(dir, 'src', 'main.rs') : null);
  if (rel.length === 2 && ['tests', 'benches', 'examples'].includes(rel[0])) return file;
  return null;
}

function libRoot(crateDir) {
  const f = path.join(crateDir, 'src', 'lib.rs');
  return existsExact(f, 'file') ? f : null;
}

function crateName(toml) {
  const section = (name) => new RegExp(`^\\[${name}\\]\\s*$([\\s\\S]*?)(?=^\\[|(?![\\s\\S]))`, 'm').exec(toml)?.[1] ?? '';
  const nameIn = (s) => /^\s*name\s*=\s*"([^"]+)"/m.exec(s)?.[1];
  const n = nameIn(section('lib')) ?? nameIn(section('package'));
  return n ? n.replace(/-/g, '_') : null;
}

// ---------------------------------------------------------------- PR growth

function git(cwd, args, env) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  if (r.error) throw new UsageError(`could not run git: ${r.error.message}`);
  return r;
}

function growthCheck(root, cfg, base, prBody, findings) {
  if (git(root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]).status !== 0) throw new UsageError(`--base ${base} is not a commit in ${root}`);
  const diff = git(root, ['diff', '--numstat', '-z', '--no-renames', `${base}...HEAD`]);
  if (diff.status !== 0) throw new UsageError(`git diff failed: ${diff.stderr.trim()}`);
  let added = 0, removed = 0;
  const perFile = [];
  for (const rec of diff.stdout.split('\0')) {
    const m = /^(\d+|-)\t(\d+|-)\t(.+)$/s.exec(rec.replace(/^\n/, ''));
    if (!m || m[1] === '-' || !testLanguage(m[3], cfg)) continue;
    added += +m[1];
    removed += +m[2];
    perFile.push({ file: m[3], added: +m[1] });
  }
  let pruneNote = false;
  const noteRe = /^prune[- ]note:/im;
  if (prBody) {
    const f = path.resolve(prBody);
    if (!fs.existsSync(f)) throw new UsageError(`--pr-body file not found: ${f}`);
    pruneNote = noteRe.test(fs.readFileSync(f, 'utf8'));
  }
  if (!pruneNote) {
    const log = git(root, ['log', '--format=%B%x00', `${base}..HEAD`]);
    if (log.status !== 0) throw new UsageError(`git log failed: ${log.stderr.trim()}`);
    pruneNote = noteRe.test(log.stdout);
  }
  const growth = { base, added, removed, ratioThreshold: cfg.ratioThreshold, minAddedLines: cfg.minAddedLines, pruneNote };
  if (added > cfg.ratioThreshold * removed && added >= cfg.minAddedLines && !pruneNote) {
    perFile.sort((a, b) => b.added - a.added);
    const top = perFile.slice(0, 3).map((p) => `${p.file} (+${p.added})`).join(', ');
    findings.push({
      check: 'test-growth',
      file: perFile[0].file,
      line: 1,
      message: `test lines +${added}/-${removed} vs ${base} (more than ${cfg.ratioThreshold}x removed and >= ${cfg.minAddedLines} added) with no "prune-note:" line in the PR body or commits; top: ${top}`,
    });
  }
  return growth;
}

// ---------------------------------------------------------------- text helpers

// Blank out comments, keeping offsets and newlines, so regexes don't match commented-out code.
function stripComments(src, lang) {
  const out = src.split('');
  const n = src.length;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' '; };
  const skipString = (i, q, multiline) => {
    for (i++; i < n; i++) {
      if (src[i] === '\\') { i++; continue; }
      if (src[i] === q) return i + 1;
      if (!multiline && src[i] === '\n') return i;
    }
    return n;
  };
  let i = 0;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; blank(i, j); i = j; continue; }
    if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; blank(i, j); i = j; continue; }
    if (lang === 'rust') {
      const prev = src[i - 1] ?? '', prev2 = src[i - 2] ?? '';
      if (c === 'r' && (d === '"' || d === '#') && (!/\w/.test(prev) || (prev === 'b' && !/\w/.test(prev2)))) {
        const m = /^r(#*)"/.exec(src.slice(i, i + 300));
        if (m) { const close = '"' + m[1]; const j = src.indexOf(close, i + m[0].length); i = j < 0 ? n : j + close.length; continue; }
      }
      if (c === "'") {
        if (d === '\\') { const j = src.indexOf("'", i + 3); i = j < 0 ? n : j + 1; continue; }
        if (src[i + 2] === "'") { i += 3; continue; }
        i++; continue; // a lifetime
      }
      if (c === '"') { i = skipString(i, '"', true); continue; }
    } else if (c === '"' || c === "'" || c === '`') { i = skipString(i, c, c === '`'); continue; }
    i++;
  }
  return out.join('');
}

function stripped(ctx, file, lang) {
  const key = `${lang}:${file}`;
  if (!ctx.stripped.has(key)) ctx.stripped.set(key, stripComments(readText(file), lang));
  return ctx.stripped.get(key);
}

function readText(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

function lineStarts(s) {
  const a = [0];
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) a.push(i + 1);
  return a;
}

function lineAt(starts, idx) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
  return lo + 1;
}

function matchingClose(s, open, o, c) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === o) depth++;
    else if (s[i] === c && --depth === 0) return i;
  }
  return -1;
}

function splitTopLevel(s, sep) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '{' || ch === '(') depth++;
    if (ch === '}' || ch === ')') depth--;
    if (ch === sep && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += ch;
  }
  parts.push(cur.trim());
  return parts;
}

// Case-exact existence check, so a Windows/macOS checkout catches what a Linux CI would.
const dirCache = new Map();
function existsExact(p, kind) {
  const d = path.dirname(p);
  if (!dirCache.has(d)) { let s = null; try { s = new Set(fs.readdirSync(d)); } catch {} dirCache.set(d, s); }
  const names = dirCache.get(d);
  if (!names || !names.has(path.basename(p))) return false;
  try { const st = fs.statSync(p); return kind === 'dir' ? st.isDirectory() : st.isFile(); } catch { return false; }
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const relPath = (from, to) => path.relative(from, to).split(path.sep).join('/');

// ---------------------------------------------------------------- self-test

function selfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'test-staleness-selftest-'));
  const emptyGitConfig = path.join(tmp, 'empty.gitconfig');
  fs.writeFileSync(emptyGitConfig, '');
  // Hermetic git: fixtures ignore the user's global/system git config.
  const env = {
    PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyGitConfig,
    GIT_AUTHOR_NAME: 'fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  };
  const lines = (prefix, count) => Array.from({ length: count }, (_, i) => `it('${prefix} ${i}', () => { expect(${i}).toBe(${i}); });`).join('\n') + '\n';

  const CLEAN = {
    'test-staleness.config.json': JSON.stringify({ testGlobs: { js: ['**/*.test.js'], rust: ['**/tests/**/*.rs'] }, sourceRoots: ['.'] }, null, 2),
    'src/math.js': 'export function sum(a, b) { return a + b; }\nexport const PI = 3.14, TAU = 6.28;\nexport default sum;\n',
    'src/index.js': "export * from './math.js';\n",
    'test/math.test.js': [
      "import { describe, it, expect, vi } from 'vitest';",
      "import { sum, PI, TAU } from '../src/math.js';",
      "import { whatever } from '../src/index.js'; // export * from: unknown, never flagged",
      "vi.mock('../src/math.js');",
      '// it.skip(\'commented out code is ignored\')',
      '// staleness-allow: needs a POSIX shell, tracked in the issue tracker',
      "it.skipIf(process.platform === 'win32')('runs a shell', () => {});",
      "it('adds', () => { expect(sum(1, 2)).toBe(3); expect(PI + TAU).toBeGreaterThan(9); });",
      '',
    ].join('\n'),
    'test/growth.test.js': lines('old', 10),
    'crates/core/Cargo.toml': '[package]\nname = "core-lib"\nversion = "0.1.0"\n',
    'crates/core/src/lib.rs': 'pub mod util;\n\n#[cfg(test)]\nmod tests {\n    use crate::util::helper;\n    #[test]\n    fn helper_works() { helper(); }\n}\n',
    'crates/core/src/util.rs': 'pub mod deep;\npub fn helper() {}\n',
    'crates/core/src/util/deep.rs': 'pub fn thing() {}\n',
    'crates/core/tests/it.rs': 'mod common;\nuse core_lib::util::{helper, deep::thing};\n\n#[test]\nfn works() { common::setup(); helper(); thing(); }\n',
    'crates/core/tests/common/mod.rs': 'pub fn setup() {}\n',
  };

  const cases = [
    { name: 'clean repo passes', expect: 0, checks: [] },
    {
      name: 'clean PR with modest test growth passes',
      branch: { files: { 'test/extra.test.js': lines('extra', 20) } },
      base: true, expect: 0, checks: [],
    },
    { name: 'deleted source -> unresolved-import', mutate: { rm: ['src/math.js'] }, expect: 1, checks: ['unresolved-import'] },
    {
      name: 'renamed export -> missing-export',
      mutate: { files: { 'src/math.js': 'export function add(a, b) { return a + b; }\nexport const PI = 3.14, TAU = 6.28;\n' } },
      expect: 1, checks: ['missing-export'],
    },
    {
      name: 'skipIf without allow-marker -> skip',
      mutate: { edit: ['test/math.test.js', (s) => s.replace(/^\/\/ staleness-allow:.*\n/m, '')] },
      expect: 1, checks: ['skip'],
    },
    {
      name: 'early-return test body -> skip',
      mutate: { files: { 'test/env.test.js': "it('needs a db', async () => {\n  if (!process.env.DB_URL) return;\n  expect(1).toBe(1);\n});\n" } },
      expect: 1, checks: ['skip'],
    },
    {
      name: 'rust #[ignore] test -> skip',
      mutate: { edit: ['crates/core/tests/it.rs', (s) => s + '\n#[test]\n#[ignore]\nfn slow() {}\n'] },
      expect: 1, checks: ['skip'],
    },
    { name: 'rust deleted test module -> unresolved-module', mutate: { rm: ['crates/core/tests/common/mod.rs'] }, expect: 1, checks: ['unresolved-module'] },
    {
      name: 'rust use of deleted module -> unresolved-module',
      mutate: { rm: ['crates/core/src/util/deep.rs'], files: { 'crates/core/src/util.rs': 'pub fn helper() {}\n' } },
      expect: 1, checks: ['unresolved-module'],
    },
    {
      name: '6x test growth, no note -> test-growth',
      branch: { files: { 'test/growth.test.js': lines('new', 60) } },
      base: true, expect: 1, checks: ['test-growth'],
    },
    {
      name: '6x test growth + prune note in commit passes',
      branch: { files: { 'test/growth.test.js': lines('new', 60) }, message: 'grow tests\n\nPrune-note: old cases folded into table-driven ones' },
      base: true, expect: 0, checks: [],
    },
    {
      name: '6x test growth + prune note in PR body passes',
      branch: { files: { 'test/growth.test.js': lines('new', 60) } },
      base: true, prBody: 'Summary\n\nprune note: removed 10 duplicate cases\n', expect: 0, checks: [],
    },
    { name: 'unknown flag -> exit 2', args: ['--bogus'], expect: 2, checks: [] },
    { name: 'invalid config -> exit 2', mutate: { files: { 'test-staleness.config.json': '{ "ratioThreshold": "five" }' } }, expect: 2, checks: [] },
  ];

  let failed = 0;
  try {
    cases.forEach((c, n) => {
      const dir = path.join(tmp, `case${n}`);
      const run = (...a) => { const r = spawnSync('git', a, { cwd: dir, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); };
      const write = (files) => { for (const [rel, body] of Object.entries(files)) { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); } };
      fs.mkdirSync(dir);
      write(CLEAN);
      run('init', '-q', '-b', 'main');
      run('add', '-A');
      run('commit', '-q', '-m', 'clean fixture');
      if (c.mutate) {
        for (const rel of c.mutate.rm ?? []) fs.rmSync(path.join(dir, rel));
        write(c.mutate.files ?? {});
        if (c.mutate.edit) { const [rel, fn] = c.mutate.edit; const p = path.join(dir, rel); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); }
      }
      if (c.branch) {
        run('checkout', '-q', '-b', 'feature');
        write(c.branch.files);
        run('add', '-A');
        run('commit', '-q', '-m', c.branch.message ?? 'grow tests');
      }
      const jsonOut = path.join(tmp, `case${n}.json`);
      const args = c.args ?? ['--root', dir, '--json', jsonOut];
      if (c.base) args.push('--base', 'main');
      if (c.prBody) { const f = path.join(tmp, `case${n}.md`); fs.writeFileSync(f, c.prBody); args.push('--pr-body', f); }
      const r = spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' });
      const got = fs.existsSync(jsonOut) ? [...new Set(JSON.parse(fs.readFileSync(jsonOut, 'utf8')).findings.map((f) => f.check))].sort() : [];
      const ok = r.status === c.expect && JSON.stringify(got) === JSON.stringify([...c.checks].sort());
      if (!ok) failed++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}  (exit ${r.status}${got.length ? `, findings: ${got.join(', ')}` : ''})`);
      if (!ok) console.log(`      expected exit ${c.expect} with [${c.checks.join(', ')}]\n${(r.stdout + r.stderr).replace(/^/gm, '      | ')}`);
    });
  } catch (e) {
    failed++;
    console.log(`FAIL  self-test harness error: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`self-test: ${cases.length - failed}/${cases.length} cases as expected${failed ? ' -- FAILED' : ''}; fixtures removed: ${!fs.existsSync(tmp)}`);
  return failed ? 1 : 0;
}

process.exitCode = main();
