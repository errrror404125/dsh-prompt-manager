// Configuration loading, validation and hot reload for dsh-prompt-manager.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { MATCH_FIELDS } from './match.js';

export function resolveDshHome() {
  const env = process.env.DSH_HOME;
  if (typeof env === 'string' && env.trim() !== '') return path.resolve(env);
  return path.join(os.homedir(), '.dsh');
}

let yamlParserLoaded = false;
let yamlParser = null;

function getYamlParser() {
  if (yamlParserLoaded) return yamlParser;
  yamlParserLoaded = true;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const anchors = [];
  anchors.push(path.join(here, '..', 'package.json'));
  anchors.push(path.join(resolveDshHome(), 'profiles', 'web', 'package.json'));
  if (process.env.APPDATA) anchors.push(path.join(process.env.APPDATA, 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'));
  anchors.push(path.join(path.dirname(process.execPath), 'node_modules', '@deepseek-ai', 'dsh', 'package.json'));
  for (const anchor of anchors) {
    try {
      const req = createRequire(anchor);
      const mod = req('yaml');
      if (mod && typeof mod.parse === 'function') { yamlParser = mod; return mod; }
    } catch (e) { /* next anchor */ }
  }
  return null;
}

export function parseConfigText(text, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.json') return JSON.parse(text);
  const parser = getYamlParser();
  if (parser) return parser.parse(text);
  try { return JSON.parse(text); } catch (e) { throw new Error('YAML parser unavailable: install "yaml" or use a .json config file'); }
}

export function serializeConfig(raw, filePath) {
  const ext = filePath ? path.extname(filePath).toLowerCase() : '.yaml';
  if (ext === '.json') return JSON.stringify(raw, null, 2) + '\n';
  const parser = getYamlParser();
  if (parser && typeof parser.stringify === 'function') {
    return '# dsh-prompt-manager configuration (saved from the Prompt Manager UI)\n' + parser.stringify(raw, { lineWidth: 0 });
  }
  return JSON.stringify(raw, null, 2) + '\n';
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function fail(label, message) {
  throw new Error('config error at ' + label + ': ' + message);
}

function checkKnownKeys(obj, allowed, label) {
  for (const key of Object.keys(obj)) {
    if (allowed.indexOf(key) < 0) fail(label, 'unknown key "' + key + '"');
  }
}

const BLOCK_KEYS = ['id', 'inline', 'file', 'order', 'position', 'when', 'except', 'interpolate', 'description'];
const SOURCE_KEYS = ['id', 'match', 'action', 'inline', 'file', 'when', 'except', 'plugin', 'description'];
const REWRITER_KEYS = ['id', 'sections', 'action', 'when', 'except', 'description'];
const TOP_KEYS = ['version', 'enabled', 'blocks', 'sources', 'rewriters', 'description'];

function validateSpecValue(spec, label) {
  if (Array.isArray(spec)) {
    if (spec.length === 0) fail(label, 'array must not be empty');
    for (let i = 0; i < spec.length; i++) validateSpecValue(spec[i], label + '[' + i + ']');
    return;
  }
  if (typeof spec === 'string') {
    if (spec === '') fail(label, 'pattern must not be empty');
    return;
  }
  if (typeof spec === 'number') {
    if (!Number.isFinite(spec)) fail(label, 'number must be finite');
    return;
  }
  if (isPlainObject(spec)) {
    const keys = Object.keys(spec);
    if (keys.length !== 1) fail(label, 'object spec must have exactly one of glob/exact/prefix');
    const k = keys[0];
    if (k === 'glob' || k === 'prefix') {
      if (typeof spec[k] !== 'string' || spec[k] === '') fail(label, k + ' must be a non-empty string');
    } else if (k === 'exact') {
      if (typeof spec.exact !== 'string' && typeof spec.exact !== 'number') fail(label, 'exact must be a string or number');
    } else {
      fail(label, 'unknown spec key "' + k + '"');
    }
    return;
  }
  fail(label, 'unsupported condition value');
}

function validateCondition(cond, label) {
  if (cond === undefined || cond === null) return null;
  if (!isPlainObject(cond)) fail(label, 'must be an object');
  const keys = Object.keys(cond);
  if (keys.length === 0) return null;
  for (const key of keys) {
    if (MATCH_FIELDS.indexOf(key) < 0) fail(label, 'unknown condition field "' + key + '" (allowed: ' + MATCH_FIELDS.join(', ') + ')');
    validateSpecValue(cond[key], label + '.' + key);
  }
  return cond;
}

function readContent(item, label, baseDir, files) {
  const hasInline = typeof item.inline === 'string';
  const hasFile = typeof item.file === 'string' && item.file !== '';
  if (item.inline !== undefined && !hasInline) fail(label + '.inline', 'must be a string');
  if (item.file !== undefined && !hasFile) fail(label + '.file', 'must be a non-empty string');
  if (hasInline && hasFile) fail(label, 'inline and file are mutually exclusive');
  if (!hasInline && !hasFile) fail(label, 'one of inline or file is required');
  if (hasInline) return item.inline;
  const p = path.resolve(baseDir, item.file);
  files.add(p);
  try { return fs.readFileSync(p, 'utf8'); } catch (e) {
    fail(label + '.file', 'cannot read ' + p + ': ' + (e && e.message ? e.message : String(e)));
  }
}

function toMatchers(match, label) {
  if (typeof match === 'string') {
    if (match === '') fail(label, 'must not be empty');
    return [match];
  }
  if (Array.isArray(match)) {
    if (match.length === 0) fail(label, 'must not be empty');
    return match.map(function (m, i) {
      if (typeof m !== 'string' || m === '') fail(label + '[' + i + ']', 'must be a non-empty string');
      return m;
    });
  }
  fail(label, 'must be a string or an array of strings');
}

export function normalizeConfig(raw, options) {
  const configDir = options && options.configDir ? options.configDir : process.cwd();
  if (!isPlainObject(raw)) fail('$', 'top level must be a mapping');
  const warnings = [];
  for (const key of Object.keys(raw)) {
    if (TOP_KEYS.indexOf(key) < 0) warnings.push('unknown top-level key "' + key + '" ignored');
  }
  if (raw.version !== undefined && raw.version !== 1) fail('version', 'only version 1 is supported');
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') fail('enabled', 'must be a boolean');
  const files = new Set();
  const blocks = [];
  const sources = [];
  const rewriters = [];
  const rawBlocks = raw.blocks === undefined || raw.blocks === null ? [] : raw.blocks;
  if (!Array.isArray(rawBlocks)) fail('blocks', 'must be a list');
  const rawSources = raw.sources === undefined || raw.sources === null ? [] : raw.sources;
  if (!Array.isArray(rawSources)) fail('sources', 'must be a list');
  const rawRewriters = raw.rewriters === undefined || raw.rewriters === null ? [] : raw.rewriters;
  if (!Array.isArray(rawRewriters)) fail('rewriters', 'must be a list');
  const blockIds = new Set();
  const sourceIds = new Set();
  rawBlocks.forEach(function (item, i) {
    const label = 'blocks[' + i + ']';
    if (!isPlainObject(item)) fail(label, 'must be a mapping');
    checkKnownKeys(item, BLOCK_KEYS, label);
    if (typeof item.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(item.id)) fail(label + '.id', 'must match [A-Za-z0-9][A-Za-z0-9._-]*');
    if (blockIds.has(item.id)) fail(label + '.id', 'duplicate block id "' + item.id + '"');
    blockIds.add(item.id);
    const text = readContent(item, label, configDir, files);
    let order = 9500;
    if (item.order !== undefined) {
      if (typeof item.order !== 'number' || !Number.isFinite(item.order)) fail(label + '.order', 'must be a finite number');
      order = item.order;
    }
    let anchor = null;
    if (item.position !== undefined && item.position !== null) {
      if (!isPlainObject(item.position)) fail(label + '.position', 'must be a mapping');
      const keys = Object.keys(item.position);
      if (keys.length !== 1 || (keys[0] !== 'after' && keys[0] !== 'before')) fail(label + '.position', 'must have exactly one of after/before');
      if (typeof item.position[keys[0]] !== 'string' || item.position[keys[0]] === '') fail(label + '.position.' + keys[0], 'must be a non-empty section name');
      anchor = {};
      anchor[keys[0]] = item.position[keys[0]];
    }
    let interpolate = true;
    if (item.interpolate !== undefined) {
      if (typeof item.interpolate !== 'boolean') fail(label + '.interpolate', 'must be a boolean');
      interpolate = item.interpolate;
    }
    blocks.push({
      id: item.id,
      name: 'pm:' + item.id,
      text: text,
      order: order,
      anchor: anchor,
      interpolate: interpolate,
      when: validateCondition(item.when, label + '.when'),
      except: validateCondition(item.except, label + '.except'),
      description: typeof item.description === 'string' ? item.description : '',
    });
  });
  rawSources.forEach(function (item, i) {
    const label = 'sources[' + i + ']';
    if (!isPlainObject(item)) fail(label, 'must be a mapping');
    checkKnownKeys(item, SOURCE_KEYS, label);
    let id = item.id === undefined ? 'source-' + (i + 1) : item.id;
    if (typeof id !== 'string' || id === '') fail(label + '.id', 'must be a non-empty string');
    if (sourceIds.has(id)) fail(label + '.id', 'duplicate source id "' + id + '"');
    sourceIds.add(id);
    const matchers = toMatchers(item.match, label + '.match');
    if (item.action !== 'keep' && item.action !== 'drop' && item.action !== 'replace') fail(label + '.action', 'must be keep, drop or replace');
    let text = '';
    if (item.action === 'replace') text = readContent(item, label, configDir, files);
    else if (item.inline !== undefined || item.file !== undefined) fail(label, 'inline/file are only allowed with action replace');
    if (item.plugin !== undefined && typeof item.plugin !== 'string') fail(label + '.plugin', 'must be a string');
    sources.push({
      id: id,
      matchers: matchers,
      action: item.action,
      text: text,
      plugin: item.plugin || '',
      when: validateCondition(item.when, label + '.when'),
      except: validateCondition(item.except, label + '.except'),
      description: typeof item.description === 'string' ? item.description : '',
    });
  });
  rawRewriters.forEach(function (item, i) {
    const label = 'rewriters[' + i + ']';
    if (!isPlainObject(item)) fail(label, 'must be a mapping');
    checkKnownKeys(item, REWRITER_KEYS, label);
    if (typeof item.id !== 'string' || item.id === '') fail(label + '.id', 'must be a non-empty string (rewriter group, e.g. dsh-purge)');
    if (item.action !== 'keep' && item.action !== 'cancel') fail(label + '.action', 'must be keep or cancel');
    const matchers = toMatchers(item.sections, label + '.sections');
    rewriters.push({
      id: item.id,
      matchers: matchers,
      action: item.action,
      when: validateCondition(item.when, label + '.when'),
      except: validateCondition(item.except, label + '.except'),
      description: typeof item.description === 'string' ? item.description : '',
    });
  });
  return {
    version: 1,
    enabled: raw.enabled !== false,
    blocks: blocks,
    sources: sources,
    rewriters: rewriters,
    warnings: warnings,
    configDir: configDir,
    files: Array.from(files),
  };
}

export function emptyPolicy() {
  return { version: 1, enabled: true, blocks: [], sources: [], rewriters: [], warnings: [], configDir: '', files: [] };
}

export class ConfigStore {
  constructor(configPath) {
    this.configPath = configPath;
    this.policy = emptyPolicy();
    this.error = '';
    this.warnings = [];
    this.loaded = false;
    this.lastCheck = 0;
    this.checkIntervalMs = 1000;
    this.signature = '';
    this.revision = 0;
  }

  signatureOf() {
    const files = [this.configPath].concat(this.policy.files || []);
    return files.map(function (file) {
      try {
        const st = fs.statSync(file);
        return file + ':' + st.mtimeMs + ':' + st.size;
      } catch (e) {
        return file + ':missing';
      }
    }).join('|');
  }

  current() {
    const now = Date.now();
    if (!this.loaded || now - this.lastCheck >= this.checkIntervalMs) this.refresh(false);
    return { policy: this.policy, error: this.error, warnings: this.warnings, revision: this.revision };
  }

  refresh(force) {
    this.lastCheck = Date.now();
    let sig = '';
    try { sig = this.signatureOf(); } catch (e) { sig = ''; }
    if (!force && this.loaded && sig === this.signature) return false;
    this.signature = sig;
    this.loaded = true;
    return this.loadFromDisk();
  }

  loadFromDisk() {
    let text;
    try {
      text = fs.readFileSync(this.configPath, 'utf8');
    } catch (e) {
      this.error = 'cannot read config: ' + (e && e.message ? e.message : String(e));
      this.warnings = [];
      return false;
    }
    let raw;
    try {
      raw = parseConfigText(text, this.configPath);
    } catch (e) {
      this.error = 'cannot parse config: ' + (e && e.message ? e.message : String(e));
      this.warnings = [];
      return false;
    }
    try {
      const normalized = normalizeConfig(raw, { configDir: path.dirname(this.configPath) });
      this.policy = normalized;
      this.error = '';
      this.warnings = normalized.warnings || [];
      this.revision += 1;
      this.signature = this.signatureOf();
      return true;
    } catch (e) {
      this.error = 'invalid config: ' + (e && e.message ? e.message : String(e));
      this.warnings = [];
      return false;
    }
  }

  readRaw() {
    let text;
    try {
      text = fs.readFileSync(this.configPath, 'utf8');
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e), raw: null, text: '' };
    }
    try {
      const raw = parseConfigText(text, this.configPath);
      if (!isPlainObject(raw)) return { ok: false, error: 'top level must be a mapping', raw: null, text: text };
      return { ok: true, raw: raw, text: text };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e), raw: null, text: text };
    }
  }

  saveRaw(raw) {
    if (!isPlainObject(raw)) return { ok: false, error: 'config must be a mapping' };
    try {
      normalizeConfig(raw, { configDir: path.dirname(this.configPath) });
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
    let text;
    try {
      text = serializeConfig(raw, this.configPath);
    } catch (e) {
      return { ok: false, error: 'serialize failed: ' + (e && e.message ? e.message : String(e)) };
    }
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
      const tmp = this.configPath + '.tmp';
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, this.configPath);
    } catch (e) {
      return { ok: false, error: 'write failed: ' + (e && e.message ? e.message : String(e)) };
    }
    this.loaded = false;
    const ok = this.refresh(true);
    return { ok: ok, error: this.error || '', revision: this.revision };
  }

  reload() {
    this.loaded = false;
    const ok = this.refresh(true);
    return { ok: ok, error: this.error, revision: this.revision };
  }
}
