// Provenance: map system-prompt sections back to the plugin / file that registered them.
// Registration calls are intercepted on the SystemPrompt prototype (so Cordis's per-context
// service binding stays intact). Sections registered before the manager loaded fall back to a
// cached static scan of enabled plugin packages and a small set of name-prefix heuristics.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF_DIR = path.dirname(fileURLToPath(import.meta.url));
const RECORDS_KEY = Symbol.for('dsh-prompt-manager.provenance.records');
const PATCH_KEY = Symbol.for('dsh-prompt-manager.provenance.patch');
const METHODS = [
  { method: 'section', kind: 'section', names: function (args) { return args && args[0] && typeof args[0].name === 'string' ? [args[0].name] : []; } },
  { method: 'context', kind: 'context', names: function (args) { return args && args[0] && typeof args[0].name === 'string' ? [args[0].name] : []; } },
  { method: 'variable', kind: 'variable', names: function (args) { return args && typeof args[0] === 'string' ? [args[0]] : []; } },
];

function resolveDshHome() {
  const env = process.env.DSH_HOME;
  if (typeof env === 'string' && env.trim() !== '') return path.resolve(env);
  return path.join(os.homedir(), '.dsh');
}

function sharedRecords() {
  if (!globalThis[RECORDS_KEY]) globalThis[RECORDS_KEY] = { byName: new Map(), cache: new Map(), scanned: false };
  return globalThis[RECORDS_KEY];
}

export function parseStackFrames(stack) {
  const out = [];
  if (typeof stack !== 'string') return out;
  for (const rawLine of stack.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('at ')) continue;
    let m = line.match(/\((.*):(\d+):(\d+)\)$/);
    if (!m) m = line.match(/^at\s+(.*):(\d+):(\d+)$/);
    if (!m) continue;
    let file = m[1];
    if (file.startsWith('file:///')) file = file.slice(8);
    else if (file.startsWith('file://')) file = file.slice(7);
    try { file = decodeURIComponent(file); } catch (e) { /* keep raw */ }
    if (/^\/[A-Za-z]:\//.test(file)) file = file.slice(1);
    file = file.replace(/\//g, path.sep);
    out.push({ file: file, line: Number(m[2]), column: Number(m[3]) });
  }
  return out;
}

function isInternalFrame(frame) {
  if (!frame || !frame.file) return true;
  if (frame.file.startsWith('node:')) return true;
  const normalized = frame.file.replace(/\\/g, '/');
  const selfNormalized = SELF_DIR.replace(/\\/g, '/');
  if (normalized.startsWith(selfNormalized + '/')) return true;
  if (normalized.startsWith('internal/') || normalized === '<anonymous>') return true;
  return false;
}

const pkgCache = new Map();
export function packageOfFile(file) {
  if (!file) return '';
  if (pkgCache.has(file)) return pkgCache.get(file);
  let result = '';
  const norm = file.replace(/\\/g, '/');
  const idx = norm.lastIndexOf('/node_modules/');
  if (idx >= 0) {
    const rest = norm.slice(idx + '/node_modules/'.length).split('/');
    result = rest[0] && rest[0].startsWith('@') ? rest[0] + '/' + (rest[1] || '') : (rest[0] || '');
  } else {
    let dir = path.dirname(file);
    for (let i = 0; i < 8; i++) {
      try {
        const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
        if (pj && typeof pj.name === 'string' && pj.name) { result = pj.name; break; }
      } catch (e) { /* keep walking */ }
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  pkgCache.set(file, result);
  return result;
}

function callerFromStack(stack) {
  const frames = parseStackFrames(stack);
  for (const frame of frames) {
    if (isInternalFrame(frame)) continue;
    const plugin = packageOfFile(frame.file);
    if (!plugin) continue;
    // Cordis service proxies call through their own runtime frame; skip it so the
    // attribution points at the plugin that actually registered the section.
    if (plugin === '@deepseek-ai/cordis' || /node_modules[\\/]@deepseek-ai[\\/]cordis[\\/]/.test(frame.file)) continue;
    return { plugin: plugin, file: frame.file, line: frame.line };
  }
  return { plugin: '', file: '', line: 0 };
}

function remember(kind, name, stack) {
  if (typeof name !== 'string' || !name) return;
  const shared = sharedRecords();
  if (shared.byName.has(name)) return;
  const caller = callerFromStack(stack);
  shared.byName.set(name, { kind: kind, name: name, plugin: caller.plugin, file: caller.file, line: caller.line, at: Date.now(), confidence: 'registration' });
}

function patchPrototype(svc) {
  if (!svc || typeof svc !== 'object') return null;
  let proto = svc;
  let found = null;
  for (let i = 0; i < 6 && proto; i++) {
    proto = Object.getPrototypeOf(proto);
    if (!proto || proto === Object.prototype) break;
    if (Object.prototype.hasOwnProperty.call(proto, 'section') || Object.prototype.hasOwnProperty.call(proto, 'context') || Object.prototype.hasOwnProperty.call(proto, 'variable')) { found = proto; break; }
  }
  if (!found) return null;
  let state = found[PATCH_KEY];
  if (!state) {
    state = { refs: 0, originals: {} };
    try { Object.defineProperty(found, PATCH_KEY, { value: state, configurable: true, enumerable: false }); } catch (e) { return null; }
  }
  state.refs += 1;
  for (const def of METHODS) {
    const original = found[def.method];
    if (typeof original !== 'function') continue;
    if (!state.originals[def.method]) {
      const wrapped = function wrappedRegistration(...args) {
        try {
          const names = def.names(args);
          if (names.length) {
            const stack = new Error().stack || '';
            for (const name of names) remember(def.kind, name, stack);
          }
        } catch (e) { /* never block registration */ }
        return original.apply(this, args);
      };
      state.originals[def.method] = original;
      try { found[def.method] = wrapped; } catch (e) { delete state.originals[def.method]; }
    }
  }
  return { proto: found, state: state };
}

function restorePrototype(handle) {
  if (!handle || !handle.proto || !handle.state) return;
  handle.state.refs -= 1;
  if (handle.state.refs > 0) return;
  for (const def of METHODS) {
    const original = handle.state.originals[def.method];
    if (original) {
      try { handle.proto[def.method] = original; } catch (e) { /* ignore */ }
    }
  }
  try { delete handle.proto[PATCH_KEY]; } catch (e) { /* ignore */ }
}

function candidatePackageDirs() {
  const dirs = [];
  try {
    const home = resolveDshHome();
    const profileDir = path.join(home, 'profiles', 'web');
    const nm = path.join(profileDir, 'node_modules');
    const names = new Set();
    try {
      const pj = JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8'));
      for (const field of ['dependencies', 'optionalDependencies']) {
        for (const n of Object.keys(pj[field] || {})) names.add(n);
      }
      const bundles = pj.dsh && pj.dsh.profile && pj.dsh.profile.bundles;
      if (Array.isArray(bundles)) {
        for (const b of bundles) {
          if (typeof b === 'string') names.add(b);
          else if (b && typeof b.name === 'string') names.add(b.name);
        }
      }
    } catch (e) { /* no profile manifest */ }
    try {
      const patchText = fs.readFileSync(path.join(profileDir, 'cordis.patch.yml'), 'utf8');
      for (const rawLine of patchText.split('\n')) {
        const m = rawLine.match(/^\s*(?:-\s*)?(?:name|id):\s*['"]?([@A-Za-z0-9_./-]+)/);
        if (!m) continue;
        if (m[1].startsWith('@')) {
          const parts = m[1].split('/');
          if (parts.length >= 2) names.add(parts.slice(0, 2).join('/'));
        } else {
          names.add(m[1].split('/')[0]);
        }
      }
    } catch (e) { /* no patch file */ }
    for (const name of names) {
      if (!name || name.startsWith('.')) continue;
      const dir = path.join(nm, name);
      try { if (fs.statSync(dir).isDirectory()) dirs.push({ dir: dir, plugin: name, priority: 0 }); } catch (e) { /* not installed */ }
    }
  } catch (e) { /* ignore */ }
  // Local source plugins (e.g. D:\DSH\plugins\*) that may not be listed in the profile manifest.
  try {
    const guess = path.resolve(resolveDshHome(), '..', 'DSH', 'plugins');
    if (fs.existsSync(guess) && fs.statSync(guess).isDirectory()) {
      for (const entry of fs.readdirSync(guess)) {
        const dir = path.join(guess, entry);
        try {
          if (!fs.statSync(dir).isDirectory()) continue;
          let plugin = entry;
          try { plugin = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).name || entry; } catch (e) { /* keep dir name */ }
          if (plugin === 'dsh-prompt-manager') continue;
          dirs.push({ dir: dir, plugin: plugin, priority: 1 });
        } catch (e) { /* ignore */ }
      }
    }
  } catch (e) { /* ignore */ }
  // Core @deepseek-ai packages from the installed DSH.
  const roots = [
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai'),
    path.join(path.dirname(process.execPath), 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai'),
  ];
  for (const root of roots) {
    try {
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root)) {
        if (!entry.startsWith('dsh-')) continue;
        if (/client|ui-|web|market|plugin-manager|plugin-market|launcher|desktop/.test(entry)) continue;
        const dir = path.join(root, entry);
        try { if (fs.statSync(dir).isDirectory()) dirs.push({ dir: dir, plugin: '@deepseek-ai/' + entry, priority: 2 }); } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
  }
  const seen = new Set();
  const out = [];
  for (const item of dirs.sort(function (a, b) { return a.priority - b.priority; })) {
    let real = item.dir;
    try { real = fs.realpathSync(item.dir); } catch (e) { /* keep */ }
    if (seen.has(real)) continue;
    seen.add(real);
    out.push(item);
  }
  return out;
}

function collectJsFiles(dir, out, depth) {
  if (out.length > 1600) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (/(^|[-_])(client|assets|types|test|tests|node_modules|dist)$/.test(entry.name)) continue;
      if (depth > 4) continue;
      collectJsFiles(full, out, depth + 1);
    } else if (entry.isFile() && /\.(js|mjs|cjs)$/.test(entry.name)) {
      try {
        const st = fs.statSync(full);
        if (st.size > 0 && st.size < 1600000) out.push(full);
      } catch (e) { /* ignore */ }
    }
  }
}

function scanMissing(names) {
  const shared = sharedRecords();
  const missing = names.filter(function (n) { return !shared.cache.has(n) && !shared.byName.has(n); });
  if (missing.length === 0) return;
  for (const n of missing) shared.cache.set(n, []);
  const files = [];
  for (const pkg of candidatePackageDirs()) {
    if (pkg.plugin === 'dsh-prompt-manager') continue;
    const before = files.length;
    const libDir = path.join(pkg.dir, 'lib');
    try {
      if (fs.statSync(libDir).isDirectory()) collectJsFiles(libDir, files, 0);
      else collectJsFiles(pkg.dir, files, 0);
    } catch (e) { /* ignore */ }
    for (let i = before; i < files.length; i++) files[i] = { file: files[i], plugin: pkg.plugin };
  }
  for (const item of files) {
    let text;
    try {
      const st = fs.statSync(item.file);
      if (!st.size || st.size > 1600000) continue;
      if (item.file.includes('dsh-prompt-manager')) continue;
      text = fs.readFileSync(item.file, 'utf8');
    } catch (e) { continue; }
    for (const n of missing) {
      const hits = shared.cache.get(n);
      if (!hits || hits.length >= 5) continue;
      const quote = String.fromCharCode(39);
      const dquote = String.fromCharCode(34);
      const bquote = String.fromCharCode(96);
      const candidates = [quote + n + quote, dquote + n + dquote, bquote + n + bquote];
      let pos = -1;
      let needle = '';
      for (const c of candidates) { pos = text.indexOf(c); if (pos >= 0) { needle = c; break; } }
      if (pos < 0) continue;
      let line = 1;
      for (let i = 0; i < pos; i++) if (text.charCodeAt(i) === 10) line += 1;
      if (!hits.some(function (h) { return h.file === item.file; })) hits.push({ plugin: item.plugin, file: item.file, line: line, needle: needle.length ? needle.slice(0, 1) : '' });
    }
  }
  shared.scanned = true;
}

function infer(name) {
  if (/^pm:/.test(name)) return { plugin: 'dsh-prompt-manager', confidence: 'manager' };
  if (/^dsh-purge/.test(name) || /^dshpg-/.test(name)) return { plugin: 'dsh-purge-community', confidence: 'inferred' };
  if (/^dsh-default-prompt/.test(name)) return { plugin: 'dsh-default-prompt', confidence: 'inferred' };
  if (/^deployment:persona/.test(name)) return { plugin: '@deepseek-ai/dsh-persona', confidence: 'inferred' };
  if (/^(tool:|tools:|mcp:|mcp-resource-servers)/.test(name)) return { plugin: '@deepseek-ai/dsh-tools', confidence: 'inferred' };
  return null;
}

export function createProvenance() {
  const shared = sharedRecords();
  let handle = null;
  return {
    attach: function (svc) {
      if (handle) return;
      handle = patchPrototype(svc);
    },
    dispose: function () {
      restorePrototype(handle);
      handle = null;
    },
    warm: function (names) {
      const list = Array.from(new Set((names || []).filter(function (n) { return typeof n === 'string' && n; })));
      try { scanMissing(list); } catch (e) { /* ignore */ }
    },
    resolveAll: function (names) {
      const list = Array.from(new Set((names || []).filter(function (n) { return typeof n === 'string' && n && n !== '<unknown>'; })));
      try { scanMissing(list); } catch (e) { /* ignore */ }
      const out = {};
      for (const name of list) {
        const rec = shared.byName.get(name);
        if (rec && rec.plugin) {
          out[name] = { section: name, plugin: rec.plugin, file: rec.file, line: rec.line, confidence: 'registration', hits: [] };
          continue;
        }
        const guess = infer(name);
        if (guess) {
          out[name] = { section: name, plugin: guess.plugin, file: '', line: 0, confidence: guess.confidence, hits: [] };
          continue;
        }
        const hits = shared.cache.get(name) || [];
        if (hits.length > 0) {
          out[name] = { section: name, plugin: hits[0].plugin, file: hits[0].file, line: hits[0].line, confidence: 'scanned', hits: hits };
          continue;
        }
        out[name] = { section: name, plugin: '', file: '', line: 0, confidence: 'unknown', hits: [] };
      }
      return out;
    },
    listRegistrations: function () {
      const out = [];
      for (const rec of shared.byName.values()) out.push(Object.assign({}, rec));
      return out;
    },
  };
}
