import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPolicy, sectionNameMatches } from '../lib/policy.js';

function policy(over = {}) {
  return Object.assign({ version: 1, enabled: true, blocks: [], sources: [], rewriters: [] }, over);
}
function block(id, over = {}) {
  return Object.assign({ id, name: 'pm:' + id, text: 'block ' + id, order: 9500, anchor: null, interpolate: true, when: null, except: null }, over);
}
function source(id, matchers, action, over = {}) {
  return Object.assign({ id, matchers, action, text: '', when: null, except: null }, over);
}
const deepseekTarget = { provider: 'deepseek-official', model: 'deepseek-flash', agentKind: 'main', preset: 'standard', role: '', workspace: 'd:/work/proj', session: 's-1', depth: 0 };
const qwenTarget = { provider: 'qwen', model: 'qwen3.8-flash', agentKind: 'main', preset: 'standard', role: '', workspace: 'd:/work/proj', session: 's-1', depth: 0 };
function asm(names) {
  return { sections: names.map(function (n) { return { name: n, text: 'T:' + n }; }), contexts: [], variables: {} };
}
function names(assembly) { return assembly.sections.map(function (s) { return s.name; }); }

test('sectionNameMatches globs', () => {
  assert.equal(sectionNameMatches(['dsh-purge*'], 'dsh-purge:identity'), true);
  assert.equal(sectionNameMatches('native:*', 'native:a'), true);
  assert.equal(sectionNameMatches(['x', 'native:*'], 'native:a'), true);
  assert.equal(sectionNameMatches(['x'], 'native:a'), false);
});

test('disabled policy returns the same assembly', () => {
  const final = asm(['A']);
  const res = applyPolicy(policy({ enabled: false }), deepseekTarget, [{ name: 'A', text: 'T:A' }], final);
  assert.equal(res.assembly, final);
  assert.equal(res.trace.skipped, 'disabled');
});

test('sources: drop, replace and condition fallthrough', () => {
  const final = asm(['native:a', 'native:b', 'dsh-purge:identity']);
  const p = policy({
    sources: [
      source('drop-b', ['native:b'], 'drop'),
      source('replace-native-qwen', ['native:*'], 'replace', { text: 'Q', when: { provider: 'qwen*' } }),
      source('replace-native-any', ['native:*'], 'replace', { text: 'ALL' }),
      source('replace-purge-deepseek', ['dsh-purge*'], 'replace', { text: 'PURGED', when: { provider: 'deepseek-*' } }),
    ],
  });
  const deep = applyPolicy(p, deepseekTarget, [], final);
  assert.deepEqual(names(deep.assembly), ['native:a', 'dsh-purge:identity']);
  assert.equal(deep.assembly.sections[0].text, 'ALL');
  assert.equal(deep.assembly.sections[1].text, 'PURGED');
  const qwen = applyPolicy(p, qwenTarget, [], final);
  assert.deepEqual(names(qwen.assembly), ['native:a', 'dsh-purge:identity']);
  assert.equal(qwen.assembly.sections[0].text, 'Q');
  assert.equal(qwen.assembly.sections[1].text, 'T:dsh-purge:identity');
  assert.equal(deep.trace.replaced.length, 2);
  assert.equal(qwen.trace.replaced.length, 1);
});

test('sources: drop removes the section and records a trace entry', () => {
  const final = asm(['native:a', 'native:b']);
  const p = policy({ sources: [source('drop-b', 'native:b', 'drop')] });
  const res = applyPolicy(p, deepseekTarget, [], final);
  assert.deepEqual(names(res.assembly), ['native:a']);
  assert.deepEqual(res.trace.dropped, [{ name: 'native:b', rule: 'drop-b' }]);
});

test('blocks: unanchored sorted by order then id, anchored after/before, missing anchor appended', () => {
  const final = asm(['X', 'Y', 'X']);
  const p = policy({
    blocks: [
      block('tail-z', { order: 20 }),
      block('tail-a', { order: 10 }),
      block('after-x', { order: 5, anchor: { after: 'X' } }),
      block('before-y', { order: 6, anchor: { before: 'Y' } }),
      block('missing-anchor', { order: 7, anchor: { before: 'NOPE' } }),
    ],
  });
  const res = applyPolicy(p, deepseekTarget, [], final);
  assert.deepEqual(names(res.assembly), ['X', 'pm:before-y', 'Y', 'X', 'pm:after-x', 'pm:tail-a', 'pm:tail-z', 'pm:missing-anchor']);
  assert.deepEqual(res.trace.anchorMissing, ['missing-anchor']);
  assert.equal(res.trace.added.length, 5);
});

test('blocks: duplicate pm: names are skipped and interpolate false is preserved', () => {
  const final = asm(['pm:dup']);
  const p = policy({
    blocks: [
      block('dup'),
      block('no-interp', { interpolate: false }),
    ],
  });
  const res = applyPolicy(p, deepseekTarget, [], final);
  assert.deepEqual(names(res.assembly), ['pm:dup', 'pm:no-interp']);
  assert.equal(res.assembly.sections[1].interpolate, false);
  assert.equal('interpolate' in res.assembly.sections[0], false);
  assert.deepEqual(res.trace.skipped, [{ id: 'dup', reason: 'duplicate' }]);
});

test('blocks respect when/except', () => {
  const final = asm(['A']);
  const p = policy({
    blocks: [
      block('deep-only', { when: { model: 'deepseek-*' } }),
      block('main-only', { when: { agentKind: 'main' }, except: { provider: 'qwen*' } }),
    ],
  });
  const deep = applyPolicy(p, deepseekTarget, [], final);
  assert.ok(names(deep.assembly).includes('pm:deep-only'));
  assert.ok(names(deep.assembly).includes('pm:main-only'));
  const qwen = applyPolicy(p, qwenTarget, [], final);
  assert.ok(!names(qwen.assembly).includes('pm:deep-only'));
  assert.ok(!names(qwen.assembly).includes('pm:main-only'));
});

test('rewriter cancel restores the incoming snapshot for matching targets', () => {
  const final = asm(['native:a', 'dsh-purge:identity']);
  const incoming = [
    { name: 'native:a', text: 'T:native:a' },
    { name: 'deployment:persona-prefix', text: 'PERSONA' },
  ];
  const p = policy({
    rewriters: [{ id: 'dsh-purge', matchers: ['dsh-purge*'], action: 'cancel', when: { model: 'qwen*' } }],
  });
  const qwen = applyPolicy(p, qwenTarget, incoming, final);
  assert.equal(qwen.trace.base, 'snapshot');
  assert.equal(qwen.trace.rewriter, 'dsh-purge');
  assert.deepEqual(names(qwen.assembly), ['native:a', 'deployment:persona-prefix']);
  assert.deepEqual(qwen.assembly.contexts, final.contexts);
  const deep = applyPolicy(p, deepseekTarget, incoming, final);
  assert.equal(deep.trace.base, 'final');
  assert.deepEqual(names(deep.assembly), ['native:a', 'dsh-purge:identity']);
});

test('rewriter cancel without matching sections in final keeps the final base', () => {
  const final = asm(['native:a']);
  const incoming = [{ name: 'native:a', text: 'T:native:a' }, { name: 'x', text: 'X' }];
  const p = policy({ rewriters: [{ id: 'dsh-purge', matchers: ['dsh-purge*'], action: 'cancel' }] });
  const res = applyPolicy(p, qwenTarget, incoming, final);
  assert.equal(res.trace.base, 'final');
  assert.equal(res.trace.rewriter, null);
  assert.deepEqual(names(res.assembly), ['native:a']);
});

test('rewriter cancel is refused when complete enforcement collapsed the assembly', () => {
  const final = asm(['complete-only']);
  const incoming = asm(['a', 'b']);
  const p = policy({ rewriters: [{ id: 'dsh-purge', matchers: ['complete*'], action: 'cancel' }] });
  const res = applyPolicy(p, qwenTarget, incoming.sections, final);
  assert.equal(res.trace.completeLocked, true);
  assert.equal(res.trace.base, 'final');
  assert.deepEqual(names(res.assembly), ['complete-only']);
});

test('applyPolicy does not mutate its inputs', () => {
  const final = asm(['A', 'B']);
  final.sections[0].text = 'T:A';
  const incoming = [{ name: 'A', text: 'T:A' }, { name: 'C', text: 'T:C' }];
  const snapshot = JSON.stringify({ final, incoming });
  const p = policy({
    sources: [{ id: 'r', matchers: ['A'], action: 'replace', text: 'NEW', when: null, except: null }],
    blocks: [block('b1')],
    rewriters: [{ id: 'dsh-purge', matchers: ['C'], action: 'cancel', when: null, except: null }],
  });
  const res = applyPolicy(p, deepseekTarget, incoming, final);
  assert.notEqual(res.assembly, final);
  assert.equal(JSON.stringify({ final, incoming }), snapshot);
  assert.deepEqual(names(final), ['A', 'B']);
});

test('blocks anchored after the same section keep ascending order', () => {
  const final = asm(['A', 'B']);
  const p = policy({
    blocks: [
      block('c', { order: 3, anchor: { after: 'A' } }),
      block('b', { order: 2, anchor: { after: 'A' } }),
      block('d', { order: 4, anchor: { after: 'pm:b' } }),
    ],
  });
  const res = applyPolicy(p, deepseekTarget, [], final);
  assert.deepEqual(names(res.assembly), ['A', 'pm:b', 'pm:d', 'pm:c', 'B']);
});
