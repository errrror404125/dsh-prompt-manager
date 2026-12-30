// dsh-prompt-manager — Cordis plugin entry.
// Applies blocks/sources/rewriters to each system-prompt assembly according to
// the target (provider/model/agentKind/preset/role/workspace/session/depth).
// Policy is applied inside the system-prompt/assemble waterfall (after next()),
// so injected sections are part of the transformed assembly that dsh-system-prompt
// renders into renderedSections/systemUpdates. An outer wrapper around
// systemPrompt.assemble remains as a fallback for assemblies rewritten after the
// waterfall (e.g. a complete-section collapse) and is deduplicated via a
// POLICY_APPLIED signature so the policy is not applied twice.

import fs from 'node:fs';
import path from 'node:path';
import { ConfigStore, parseConfigText, resolveDshHome } from './config.js';
import { buildTarget } from './match.js';
import { applyPolicy } from './policy.js';
import { createProvenance } from './provenance.js';
import { CaptureStore, buildCapture } from './capture.js';
import { buildState, registerWebApi } from './api.js';

export const name = 'prompt-manager';
export const inject = ['systemPrompt'];

const MANAGER_SYMBOL = Symbol.for('dsh-prompt-manager.assembleWrapper');
const PURGE_SYMBOL = Symbol.for('dsh-purge.assembleGuard');
const POLICY_APPLIED = Symbol.for('dsh-prompt-manager.policyApplied');

// Order-insensitive signature of an assembly's section names. Lets the outer
// assemble wrapper detect that the policy was already applied inside the
// waterfall and the sections survived unchanged.
function sectionsSignature(sections) {
  if (!Array.isArray(sections)) return null;
  return sections
    .map(function (s) { return s && typeof s.name === 'string' ? s.name : ''; })
    .sort()
    .join('|');
}

function readPluginVersion() {
  try {
    const pj = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return { name: pj.name || 'dsh-prompt-manager', version: pj.version || '0.0.0' };
  } catch (e) {
    return { name: 'dsh-prompt-manager', version: '0.0.0' };
  }
}

function normalizeOptions(row) {
  const source = row && typeof row === 'object' ? row : {};
  const home = resolveDshHome();
  const dataDir = path.join(home, 'prompt-manager');
  const configPath = typeof source.configPath === 'string' && source.configPath.trim() !== ''
    ? path.resolve(source.configPath)
    : path.join(dataDir, 'config.yaml');
  const traceFile = typeof source.traceFile === 'string' && source.traceFile.trim() !== ''
    ? path.resolve(source.traceFile)
    : path.join(dataDir, 'trace.json');
  const captureFile = typeof source.captureFile === 'string' && source.captureFile.trim() !== ''
    ? path.resolve(source.captureFile)
    : path.join(dataDir, 'capture.json');
  return {
    enabled: source.enabled !== false,
    configPath: configPath,
    traceFile: traceFile,
    captureFile: captureFile,
    traceEnabled: source.trace !== false,
    captureEnabled: source.capture !== false,
  };
}

function clonePresentation(input) {
  if (!input || typeof input !== 'object') return null;
  const sections = Array.isArray(input.sections)
    ? input.sections.map(function (s) { return s && typeof s === 'object' ? Object.assign({}, s) : s; })
    : [];
  return { sections: sections };
}

function errorText(error) {
  return error && error.message ? error.message : String(error);
}

export function apply(ctx, rowConfig) {
  const options = normalizeOptions(rowConfig);
  const store = new ConfigStore(options.configPath);
  const provenance = createProvenance();
  const captures = new CaptureStore(options.captureFile, { max: 8 });
  const pluginInfo = readPluginVersion();
  let lastTrace = null;
  let lastError = null;
  const traces = [];
  let disposed = false;
  let installedSvc = null;
  let savedDesc = null;
  let writeTimer = null;
  let pendingTrace = null;
  const snapshotsByContext = new WeakMap();
  const snapshotsByAgent = new WeakMap();

  function writePendingTrace() {
    if (!pendingTrace) return;
    try {
      fs.mkdirSync(path.dirname(options.traceFile), { recursive: true });
      const tmp = options.traceFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(pendingTrace, null, 2), 'utf8');
      fs.renameSync(tmp, options.traceFile);
    } catch (e) { /* trace is best-effort */ }
  }

  function scheduleTraceWrite() {
    if (!options.traceEnabled || !options.traceFile) return;
    pendingTrace = {
      updatedAt: new Date().toISOString(),
      plugin: 'dsh-prompt-manager',
      configPath: options.configPath,
      lastError: lastError,
      last: lastTrace,
    };
    if (writeTimer) return;
    writeTimer = setTimeout(function () {
      writeTimer = null;
      writePendingTrace();
    }, 250);
    if (writeTimer && typeof writeTimer.unref === 'function') writeTimer.unref();
  }

  function rememberSnapshot(assembly, context) {
    const snap = clonePresentation(assembly);
    if (!snap) return;
    if (context && typeof context === 'object') snapshotsByContext.set(context, snap);
    const agent = context && context.agent;
    if (agent && typeof agent === 'object') snapshotsByAgent.set(agent, snap);
  }

  function currentTarget(context, assembly) {
    const target = buildTarget(context);
    const vars = assembly && assembly.variables;
    if (!target.provider && vars && vars.provider != null) target.provider = String(vars.provider);
    if (!target.model && vars && vars.model != null) target.model = String(vars.model);
    return target;
  }

  function lookupIncoming(context) {
    if (context && typeof context === 'object') {
      const snap = snapshotsByContext.get(context);
      if (snap) return snap.sections;
    }
    const agent = context && context.agent;
    if (agent && typeof agent === 'object') {
      const snap = snapshotsByAgent.get(agent);
      if (snap) return snap.sections;
    }
    return [];
  }

  function applyToAssembly(assembly, context) {
    const current = store.current();
    const target = currentTarget(context, assembly);
    const incoming = lookupIncoming(context);
    const result = applyPolicy(current.policy, target, incoming, assembly);
    const trace = result.trace || {};
    trace.configError = current.error || null;
    trace.warnings = current.warnings || [];
    trace.revision = current.revision;
    if (lastError) trace.lastError = lastError;
    lastTrace = trace;
    traces.push(trace);
    while (traces.length > 20) traces.shift();
    if (options.captureEnabled && result.trace && result.trace.skipped !== 'no-assembly') {
      try {
        const capture = buildCapture({
          rawAssembly: assembly,
          outAssembly: result.assembly,
          incoming: incoming,
          trace: trace,
          revision: current.revision,
        });
        captures.push(capture);
      } catch (e) { /* capture is best-effort */ }
    }
    scheduleTraceWrite();
    const out = result.assembly;
    if (out && typeof out === 'object' && Array.isArray(out.sections)) {
      try { out[POLICY_APPLIED] = sectionsSignature(out.sections); } catch (e) { /* marker is best-effort */ }
    }
    return out;
  }

  function installWrapper() {
    if (disposed || !options.enabled) return;
    let svc;
    try { svc = ctx.systemPrompt; } catch (e) { svc = null; }
    if (!svc) return;
    let desc;
    try { desc = Object.getOwnPropertyDescriptor(svc, 'assemble'); } catch (e) { return; }
    if (desc && typeof desc.get === 'function' && desc.get[MANAGER_SYMBOL] === true) return;
    let current;
    try { current = svc.assemble; } catch (e) { return; }
    if (typeof current !== 'function') return;
    const purgeSlot = (desc && typeof desc.get === 'function' && desc.get[PURGE_SYMBOL]) || svc[PURGE_SYMBOL] || null;
    let inner = current;
    const outer = async function assembleWithPromptManager(...args) {
      const result = await Reflect.apply(inner, svc, args);
      try {
        if (result && typeof result === 'object' && Array.isArray(result.sections) &&
            result[POLICY_APPLIED] === sectionsSignature(result.sections)) {
          return result; // policy already applied in the waterfall; sections unchanged since
        }
        return applyToAssembly(result, args[0]);
      } catch (error) {
        lastError = errorText(error);
        return result;
      }
    };
    outer[MANAGER_SYMBOL] = true;
    const getter = function promptManagerAssembleGetter() { return outer; };
    getter[MANAGER_SYMBOL] = true;
    if (purgeSlot) getter[PURGE_SYMBOL] = purgeSlot;
    try {
      Object.defineProperty(svc, 'assemble', {
        configurable: true,
        enumerable: desc ? desc.enumerable !== false : false,
        get: getter,
        set: function (next) { if (typeof next === 'function') inner = next; },
      });
      if (!installedSvc) {
        installedSvc = svc;
        savedDesc = desc || null;
      }
    } catch (e) { /* retry on next tick */ }
  }

  const timer = setInterval(installWrapper, 500);
  if (timer && typeof timer.unref === 'function') timer.unref();

  if (options.enabled) {
    try {
      ctx.on('system-prompt/assemble', async function (assembly, context, next) {
        try { rememberSnapshot(assembly, context); } catch (e) { /* ignore */ }
        const result = typeof next === 'function' ? await next() : assembly;
        if (!result || typeof result !== 'object' || !Array.isArray(result.sections)) return result;
        for (const section of result.sections) {
          if (section && section.complete === true) {
            // A complete section collapses presentation.sections after the
            // waterfall, which would discard anything applied here; leave the
            // assembly unmarked so the outer wrapper fallback applies the policy.
            return result;
          }
        }
        try {
          return applyToAssembly(result, context);
        } catch (error) {
          lastError = errorText(error);
          return result;
        }
      }, { global: true, prepend: true });
    } catch (e) {
      lastError = 'assemble listener: ' + errorText(e);
    }
    try { provenance.attach(ctx.systemPrompt); } catch (e) { /* optional diagnostics */ }
    try { ctx.on('session/created', installWrapper, { global: true }); } catch (e) { /* optional */ }
    try { ctx.on('agent-preset/selected', installWrapper, { global: true }); } catch (e) { /* optional */ }
    installWrapper();
  }

  let hintsCache = null;
  let hintsCachedAt = 0;
  let hintsPending = null;
  function getOptionHints() {
    const now = Date.now();
    if (hintsCache && now - hintsCachedAt < 30000) return Promise.resolve(hintsCache);
    if (hintsPending) return hintsPending;
    hintsPending = (async function collectHints() {
      const presets = [];
      try {
        const registry = typeof ctx.get === 'function' ? ctx.get('agentPresets') : null;
        if (registry && typeof registry.list === 'function') {
          const list = await registry.list();
          for (const row of (Array.isArray(list) ? list : [])) {
            if (row && row.id != null) presets.push(String(row.id));
          }
        }
      } catch (e) { /* optional */ }
      const roles = [];
      for (const id of presets) {
        if (id.indexOf('role-') === 0 && id.length > 5 && roles.indexOf(id.slice(5)) < 0) roles.push(id.slice(5));
      }
      const result = { presets: presets, roles: roles };
      hintsCache = result;
      hintsCachedAt = Date.now();
      return result;
    })();
    const pending = hintsPending;
    return pending.then(function (value) {
      if (hintsPending === pending) hintsPending = null;
      return value;
    }, function (error) {
      if (hintsPending === pending) hintsPending = null;
      throw error;
    });
  }

  const service = {
    pluginInfo: pluginInfo,
    getOptionHints: getOptionHints,
    configPath: options.configPath,
    traceFile: options.traceFile,
    captureFile: options.captureFile,
    getStatus: function () {
      const c = store.current();
      return {
        enabled: options.enabled && c.policy.enabled !== false,
        rowEnabled: options.enabled,
        configEnabled: c.policy.enabled !== false,
        configPath: options.configPath,
        traceFile: options.traceFile,
        captureFile: options.captureFile,
        configError: c.error || null,
        warnings: c.warnings || [],
        revision: c.revision,
        counts: {
          blocks: (c.policy.blocks || []).length,
          sources: (c.policy.sources || []).length,
          rewriters: (c.policy.rewriters || []).length,
        },
        lastTrace: lastTrace ? {
          at: lastTrace.at,
          target: lastTrace.target || null,
          base: lastTrace.base || null,
          sectionsOut: lastTrace.sectionsOut,
          dropped: (lastTrace.dropped || []).length,
          skipped: lastTrace.skipped || null,
        } : null,
        captures: captures.list().length,
        lastError: lastError,
      };
    },
    getLastTrace: function () { return lastTrace; },
    getTraces: function () { return traces.slice(); },
    reload: function () { return store.reload(); },
    getPolicy: function () { return store.current().policy; },
    getRawConfig: function () { return store.readRaw(); },
    saveConfig: function (raw) {
      const res = store.saveRaw(raw);
      if (res.ok) {
        lastError = null;
        try { ctx.emit('system-prompt/change'); } catch (e) { /* optional */ }
      }
      return res;
    },
    saveYaml: function (yamlText) {
      if (typeof yamlText !== 'string') return { ok: false, error: 'YAML 文本必须是字符串' };
      let raw;
      try {
        raw = parseConfigText(yamlText, options.configPath);
      } catch (e) {
        return { ok: false, error: 'YAML 解析失败: ' + errorText(e) };
      }
      return service.saveConfig(raw);
    },
    getCaptures: function () { return captures.list(); },
    getState: function () { return buildState({ service: service, provenance: provenance }); },
    resolveProvenance: function (names) { return provenance.resolveAll(names); },
    recordError: function (message) { lastError = String(message || ''); },
  };
  try { ctx.provide('promptManager', service); } catch (e) { lastError = 'provide: ' + errorText(e); }

  registerWebApi(ctx, { service: service, provenance: provenance });

  function formatStatus() {
    const status = service.getStatus();
    const lines = [];
    lines.push('prompt-manager: ' + (status.enabled ? 'active' : (status.rowEnabled ? 'disabled by config' : 'disabled by plugin row')));
    lines.push('config: ' + status.configPath + ' (revision ' + status.revision + ')');
    lines.push('rules: blocks=' + status.counts.blocks + ' sources=' + status.counts.sources + ' rewriters=' + status.counts.rewriters + ' captures=' + status.captures);
    lines.push('ui: Settings -> 提示词管理 (or GET /api/prompt-manager)');
    if (status.configError) lines.push('config error: ' + status.configError);
    for (const w of status.warnings) lines.push('warning: ' + w);
    if (status.lastError) lines.push('last error: ' + status.lastError);
    if (status.lastTrace) lines.push('last assembly: ' + JSON.stringify(status.lastTrace));
    else lines.push('last assembly: (none yet)');
    return lines.join('\n');
  }

  function formatRules() {
    const policy = store.current().policy;
    const lines = [];
    lines.push('blocks:');
    for (const b of (policy.blocks || [])) {
      const cond = [];
      if (b.when) cond.push('when=' + JSON.stringify(b.when));
      if (b.except) cond.push('except=' + JSON.stringify(b.except));
      const anchor = b.anchor ? (' position=' + JSON.stringify(b.anchor)) : '';
      lines.push('  - ' + b.name + ' (id=' + b.id + ', order=' + b.order + anchor + (cond.length ? ', ' + cond.join(', ') : '') + ')');
    }
    lines.push('sources:');
    for (const s of (policy.sources || [])) {
      lines.push('  - ' + s.id + ': ' + s.action + ' ' + JSON.stringify(s.matchers) + (s.when ? ', when=' + JSON.stringify(s.when) : '') + (s.except ? ', except=' + JSON.stringify(s.except) : ''));
    }
    lines.push('rewriters:');
    for (const r of (policy.rewriters || [])) {
      lines.push('  - ' + r.id + ': ' + r.action + ' ' + JSON.stringify(r.matchers) + (r.when ? ', when=' + JSON.stringify(r.when) : '') + (r.except ? ', except=' + JSON.stringify(r.except) : ''));
    }
    return lines.join('\n');
  }

  function formatCapture() {
    const list = captures.list();
    if (list.length === 0) return 'prompt-manager: no capture recorded yet (send a message, then retry)';
    const c = list[0];
    const lines = [];
    lines.push('capture: ' + c.at + ' (revision ' + c.revision + ')');
    if (c.target) lines.push('target: ' + JSON.stringify(c.target));
    lines.push('sections: out=' + c.counts.sectionsOut + ' dropped=' + c.counts.dropped + ' replaced=' + c.counts.replaced + ' added=' + c.counts.added + ' bytes=' + c.totalBytes);
    for (const e of c.entries) {
      const mark = e.state === 'kept' ? ' ' : e.state === 'added' ? '+' : e.state === 'dropped' ? '-' : '~';
      lines.push('  ' + mark + ' ' + e.name + ' (' + e.bytes + 'B)');
    }
    return lines.join('\n');
  }

  function formatInspect(sectionName) {
    const list = captures.list();
    if (list.length === 0) return 'prompt-manager: no capture recorded yet';
    const c = list[0];
    const entry = c.entries.find(function (e) { return e.name === sectionName; });
    if (!entry) return 'prompt-manager: section "' + sectionName + '" not found in the latest capture (' + c.entries.length + ' entries)';
    const prov = provenance.resolveAll([sectionName])[sectionName] || {};
    const lines = [];
    lines.push('section: ' + entry.name + ' (' + entry.state + ', ' + entry.bytes + 'B)');
    lines.push('source: ' + (prov.plugin || 'unknown') + (prov.confidence ? ' [' + prov.confidence + ']' : '') + (prov.file ? ' @ ' + prov.file + ':' + (prov.line || 0) : ''));
    lines.push('--- text ---');
    lines.push(typeof entry.text === 'string' ? entry.text : '');
    return lines.join('\n');
  }

  const commandDef = {
    name: 'prompt-manager',
    description: 'Inspect and manage system-prompt injection (status | capture | inspect <section> | rules | reload)',
    input: { hint: 'status | capture | inspect <section> | rules | reload' },
    recordInput: false,
    async handler(request) {
      const raw = request && request.rawInput ? String(request.rawInput) : '';
      const parts = raw.trim().split(/\s+/).filter(Boolean);
      const sub = parts[0] || 'status';
      if (sub === 'reload') {
        const res = store.reload();
        return { kind: 'success', text: res.ok ? 'prompt-manager: config reloaded (revision ' + res.revision + ')' : 'prompt-manager: reload failed: ' + res.error };
      }
      if (sub === 'last') {
        if (!lastTrace) return { kind: 'success', text: 'prompt-manager: no assembly recorded yet' };
        return { kind: 'success', text: JSON.stringify(lastTrace, null, 2) };
      }
      if (sub === 'rules') return { kind: 'success', text: formatRules() };
      if (sub === 'capture') return { kind: 'success', text: formatCapture() };
      if (sub === 'inspect') {
        if (!parts[1]) return { kind: 'success', text: 'Usage: /prompt-manager inspect <section-name>' };
        return { kind: 'success', text: formatInspect(parts[1]) };
      }
      if (sub === 'status') return { kind: 'success', text: formatStatus() };
      return { kind: 'success', text: 'Usage: /prompt-manager status | capture | inspect <section> | rules | last | reload' };
    },
  };
  try {
    ctx.inject(['commands'], function (cmdCtx) {
      try { cmdCtx.commands.register(commandDef); } catch (e) { /* diagnostics only */ }
    });
  } catch (e) { /* commands unavailable */ }

  ctx.effect(function () {
    return function disposePromptManager() {
      disposed = true;
      clearInterval(timer);
      if (writeTimer) {
        clearTimeout(writeTimer);
        writeTimer = null;
        writePendingTrace();
      }
      try { provenance.dispose(); } catch (e) { /* ignore */ }
      try { captures.dispose(); } catch (e) { /* ignore */ }
      if (installedSvc) {
        try {
          const d = Object.getOwnPropertyDescriptor(installedSvc, 'assemble');
          if (d && typeof d.get === 'function' && d.get[MANAGER_SYMBOL] === true) {
            if (savedDesc) Object.defineProperty(installedSvc, 'assemble', savedDesc);
            else delete installedSvc.assemble;
          }
        } catch (e) { /* ignore */ }
      }
    };
  });
}
