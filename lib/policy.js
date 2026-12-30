// Pure policy application for dsh-prompt-manager.
// applyPolicy never mutates its inputs; it returns a new assembly object.

import crypto from 'node:crypto';
import { globMatch, ruleMatches } from './match.js';

export const MANAGED_PREFIX = 'pm:';
// Matches the default `order` in config.js. dsh-system-prompt records each
// rendered section's `order` into the `system/message` session event, and the
// session store rejects payloads that are not losslessly JSON-serializable —
// a section without a finite `order` (i.e. `order: undefined`) fails the whole
// turn with `session event "system/message" carries non-JSON-serializable data`.
export const DEFAULT_BLOCK_ORDER = 9500;

function finiteOrder(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Copy a section that lacks a finite order so it can enter the session log. */
function withFiniteOrder(section) {
  if (!section || typeof section !== 'object') return section;
  if (typeof section.order === 'number' && Number.isFinite(section.order)) return section;
  return Object.assign({}, section, { order: DEFAULT_BLOCK_ORDER });
}

export function sectionNameMatches(matchers, name) {
  if (typeof name !== 'string') return false;
  const list = Array.isArray(matchers) ? matchers : [matchers];
  for (const pattern of list) {
    if (typeof pattern === 'string' && globMatch(pattern, name)) return true;
  }
  return false;
}

function byteLength(text) {
  return typeof text === 'string' ? Buffer.byteLength(text, 'utf8') : 0;
}

function rewriterDecision(policy, target, finalSections) {
  const groups = new Map();
  for (const rule of (policy.rewriters || [])) {
    if (!groups.has(rule.id)) groups.set(rule.id, []);
    groups.get(rule.id).push(rule);
  }
  for (const entry of groups) {
    const rules = entry[1];
    let chosen = null;
    for (const rule of rules) {
      if (ruleMatches(rule, target)) { chosen = rule; break; }
    }
    if (!chosen || chosen.action !== 'cancel') continue;
    const present = finalSections.some(function (s) { return s && sectionNameMatches(chosen.matchers, s.name); });
    if (present) return { id: entry[0], rule: chosen };
  }
  return null;
}

export function applyPolicy(policy, target, incomingSections, finalAssembly) {
  if (!finalAssembly || typeof finalAssembly !== 'object' || !Array.isArray(finalAssembly.sections)) {
    return { assembly: finalAssembly, trace: { skipped: 'no-assembly' } };
  }
  const finalSections = finalAssembly.sections;
  if (!policy || policy.enabled === false) {
    return { assembly: finalAssembly, trace: { at: new Date().toISOString(), skipped: 'disabled', sectionsIn: finalSections.length } };
  }
  const drop = [];
  const replaced = [];
  const added = [];
  const skippedBlocks = [];
  const anchorMissing = [];
  let baseSections = finalSections;
  let baseLabel = 'final';
  let completeLocked = false;
  let rewriter = null;
  const decision = rewriterDecision(policy, target, finalSections);
  if (decision) {
    rewriter = decision.id;
    if (Array.isArray(incomingSections) && incomingSections.length > 0) {
      if (finalSections.length === 1 && incomingSections.length > 1) {
        completeLocked = true;
      } else {
        baseSections = incomingSections;
        baseLabel = 'snapshot';
      }
    }
  }
  const out = [];
  for (const section of baseSections) {
    if (!section || typeof section !== 'object' || typeof section.name !== 'string') { out.push(section); continue; }
    let rule = null;
    for (const candidate of (policy.sources || [])) {
      if (!sectionNameMatches(candidate.matchers, section.name)) continue;
      if (!ruleMatches(candidate, target)) continue;
      rule = candidate;
      break;
    }
    if (!rule || rule.action === 'keep') { out.push(section); continue; }
    if (rule.action === 'drop') { drop.push({ name: section.name, rule: rule.id }); continue; }
    if (rule.action === 'replace') {
      out.push(Object.assign({}, section, { text: rule.text }));
      replaced.push({ name: section.name, rule: rule.id });
    } else {
      out.push(section);
    }
  }
  const matchingBlocks = (policy.blocks || []).filter(function (b) { return ruleMatches(b, target); });
  function sortBlocks(a, b) {
    if (a.order !== b.order) return a.order - b.order;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }
  function makeSection(b) {
    const section = {
      name: b.name,
      order: finiteOrder(b.order, DEFAULT_BLOCK_ORDER),
      text: b.text,
    };
    if (b.interpolate === false) section.interpolate = false;
    return section;
  }
  function hasName(name) { return out.some(function (s) { return s && s.name === name; }); }
  const insertedAfter = new Map();
  const tailBlocks = matchingBlocks.filter(function (b) { return !b.anchor; }).slice().sort(sortBlocks);
  for (const b of tailBlocks) {
    if (hasName(b.name)) { skippedBlocks.push({ id: b.id, reason: 'duplicate' }); continue; }
    out.push(makeSection(b));
    added.push({ id: b.id, name: b.name });
  }
  const anchoredBlocks = matchingBlocks.filter(function (b) { return !!b.anchor; }).slice().sort(sortBlocks);
  for (const b of anchoredBlocks) {
    if (hasName(b.name)) { skippedBlocks.push({ id: b.id, reason: 'duplicate' }); continue; }
    let index = -1;
    if (b.anchor.after) {
      for (let i = out.length - 1; i >= 0; i--) {
        if (out[i] && out[i].name === b.anchor.after) { index = i + 1; break; }
      }
      if (index >= 0) {
        const group = insertedAfter.get(b.anchor.after);
        while (group && index < out.length && group.has(out[index])) index += 1;
      }
    } else if (b.anchor.before) {
      index = out.findIndex(function (s) { return s && s.name === b.anchor.before; });
    }
    if (index < 0) {
      index = out.length;
      anchorMissing.push(b.id);
    }
    const section = makeSection(b);
    out.splice(index, 0, section);
    if (b.anchor.after) {
      let group = insertedAfter.get(b.anchor.after);
      if (!group) { group = new Set(); insertedAfter.set(b.anchor.after, group); }
      group.add(section);
    }
    added.push({ id: b.id, name: b.name });
  }
  // Sections inherited from other plugins can also arrive without a finite
  // order (anchor-based rewriters replace whole entries). Normalize before the
  // assembly leaves the plugin: an undefined order makes the later
  // system/message event non-JSON-serializable and kills the session turn.
  for (let i = 0; i < out.length; i++) out[i] = withFiniteOrder(out[i]);
  const hash = crypto.createHash('sha1');
  for (const s of out) {
    hash.update(String(s && s.name));
    hash.update('\n');
    hash.update(typeof (s && s.text) === 'string' ? s.text : '');
    hash.update('\n');
  }
  const trace = {
    at: new Date().toISOString(),
    target: target ? {
      provider: target.provider,
      model: target.model,
      agentKind: target.agentKind,
      preset: target.preset,
      role: target.role,
      workspace: target.workspace,
      session: target.session,
      depth: target.depth,
    } : null,
    base: baseLabel,
    rewriter: rewriter,
    completeLocked: completeLocked,
    sectionsIn: finalSections.length,
    baseSections: baseSections.length,
    sectionsOut: out.length,
    dropped: drop,
    replaced: replaced,
    added: added,
    skipped: skippedBlocks,
    anchorMissing: anchorMissing,
    output: out.map(function (s) { return { name: s && s.name ? s.name : '', bytes: byteLength(s && s.text) }; }),
    hash: hash.digest('hex'),
  };
  return { assembly: Object.assign({}, finalAssembly, { sections: out }), trace: trace };
}
