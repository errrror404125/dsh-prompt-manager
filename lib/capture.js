// Capture store: keeps the latest N distinct system-prompt assemblies (full section text)
// so the UI / API can inspect what was injected for each target without poking the live agent.

import fs from 'node:fs';
import path from 'node:path';

function targetKey(target) {
  if (!target) return 'unknown';
  return [target.provider || '', target.model || '', target.agentKind || '', target.preset || '', target.workspace || '', target.session || '', target.depth == null ? '' : target.depth].join('|');
}

export class CaptureStore {
  constructor(filePath, options) {
    const opts = options && typeof options === 'object' ? options : {};
    this.filePath = filePath || '';
    this.max = typeof opts.max === 'number' && opts.max > 0 ? opts.max : 8;
    this.captures = [];
    this.writeTimer = null;
    this.pending = false;
    this.load();
  }

  load() {
    if (!this.filePath) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      const list = raw && Array.isArray(raw.captures) ? raw.captures : [];
      this.captures = list.filter(function (c) { return c && typeof c === 'object' && Array.isArray(c.entries); }).slice(0, this.max);
    } catch (e) { /* first run or unreadable */ }
  }

  push(capture) {
    if (!capture || typeof capture !== 'object') return null;
    const key = targetKey(capture.target);
    const record = Object.assign({}, capture, { id: capture.id || (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)), key: key });
    this.captures = this.captures.filter(function (c) { return c.key !== key; });
    this.captures.unshift(record);
    if (this.captures.length > this.max) this.captures.length = this.max;
    this.scheduleWrite();
    return record;
  }

  list() {
    return this.captures.slice();
  }

  scheduleWrite() {
    if (!this.filePath) return;
    this.pending = true;
    if (this.writeTimer) return;
    const self = this;
    this.writeTimer = setTimeout(function () {
      self.writeTimer = null;
      self.flush();
    }, 700);
    if (this.writeTimer && typeof this.writeTimer.unref === 'function') this.writeTimer.unref();
  }

  flush() {
    if (!this.filePath || !this.pending) return;
    this.pending = false;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = this.filePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), captures: this.captures }), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch (e) { /* capture persistence is best-effort */ }
  }

  dispose() {
    if (this.writeTimer) {
      clearTimeout(this.writeTimer);
      this.writeTimer = null;
    }
    this.flush();
  }
}

export function buildCapture(options) {
  const raw = options && options.rawAssembly ? options.rawAssembly : null;
  const out = options && options.outAssembly ? options.outAssembly : null;
  const incoming = options && Array.isArray(options.incoming) ? options.incoming : [];
  const trace = options && options.trace ? options.trace : {};
  const rawSections = raw && Array.isArray(raw.sections) ? raw.sections : [];
  const outSections = out && Array.isArray(out.sections) ? out.sections : [];
  const droppedList = Array.isArray(trace.dropped) ? trace.dropped : [];
  const replacedList = Array.isArray(trace.replaced) ? trace.replaced : [];
  const addedList = Array.isArray(trace.added) ? trace.added : [];
  const droppedNames = new Set(droppedList.map(function (d) { return d && d.name; }));
  const replacedRules = new Map();
  for (const d of replacedList) if (d && d.name) replacedRules.set(d.name, d.rule || '');
  const addedNames = new Set(addedList.map(function (d) { return d && d.name; }));
  const byteLength = function (text) { return typeof text === 'string' ? Buffer.byteLength(text, 'utf8') : 0; };

  const entries = [];
  const seen = new Set();
  for (const section of outSections) {
    if (!section || typeof section !== 'object') continue;
    const name = typeof section.name === 'string' ? section.name : '';
    let state = 'kept';
    let rule = '';
    if (addedNames.has(name) || name.indexOf('pm:') === 0) state = 'added';
    else if (replacedRules.has(name)) { state = 'replaced'; rule = replacedRules.get(name); }
    if (name) seen.add(name);
    entries.push({ name: name, text: typeof section.text === 'string' ? section.text : '', bytes: byteLength(section.text), state: state, source: null, rule: rule });
  }
  const pool = rawSections.concat(incoming);
  for (const item of droppedList) {
    if (!item || !item.name || seen.has(item.name)) continue;
    const found = pool.find(function (s) { return s && s.name === item.name; });
    seen.add(item.name);
    entries.push({ name: item.name, text: found && typeof found.text === 'string' ? found.text : '', bytes: found ? byteLength(found.text) : 0, state: 'dropped', source: null, rule: item.rule || '' });
  }
  let totalBytes = 0;
  for (const e of entries) if (e.state !== 'dropped') totalBytes += e.bytes;
  const traceView = Object.assign({}, trace);
  delete traceView.output;
  return {
    id: '',
    at: trace.at || new Date().toISOString(),
    target: trace.target || null,
    base: trace.base || 'final',
    rewriter: trace.rewriter || null,
    completeLocked: !!trace.completeLocked,
    counts: {
      sectionsIn: trace.sectionsIn != null ? trace.sectionsIn : rawSections.length,
      sectionsOut: outSections.length,
      dropped: droppedList.length,
      replaced: replacedList.length,
      added: addedList.length,
      entries: entries.length,
    },
    totalBytes: totalBytes,
    entries: entries,
    trace: traceView,
    revision: options && options.revision != null ? options.revision : null,
  };
}
