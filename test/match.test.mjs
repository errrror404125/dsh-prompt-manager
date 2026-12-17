import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTarget, globMatch, matchesCondition, ruleMatches, normalizeWorkspace } from '../lib/match.js';

function makeContext(over = {}) {
  const header = Object.assign({ id: 's-1', cwd: 'D:\\Work\\Proj\\', agentPreset: 'standard', origin: 'user', delegationDepth: 0 }, over.header || {});
  const agent = { options: over.agentOptions || {}, session: { id: header.id, header } };
  const ctx = { agent, session: { id: header.id, header } };
  if (over.provider !== undefined || over.model !== undefined) ctx.modelSelection = { provider: over.provider, model: over.model };
  return ctx;
}

test('globMatch basics', () => {
  assert.equal(globMatch('deepseek-*', 'deepseek-flash'), true);
  assert.equal(globMatch('deepseek-*', 'qwen3.8-flash'), false);
  assert.equal(globMatch('dsh-purge:*', 'dsh-purge:identity'), true);
  assert.equal(globMatch('role-*', 'role-reviewer'), true);
  assert.equal(globMatch('a.b', 'aXb'), false);
  assert.equal(globMatch('*', ''), true);
});

test('normalizeWorkspace', () => {
  assert.equal(normalizeWorkspace(' D:\\Work\\Proj\\ '), 'd:/work/proj');
  assert.equal(normalizeWorkspace('d:/work/proj///'), 'd:/work/proj');
  assert.equal(normalizeWorkspace(''), '');
  assert.equal(normalizeWorkspace(null), '');
});

test('buildTarget reads header and modelSelection', () => {
  const target = buildTarget(makeContext({ provider: 'deepseek-official', model: 'deepseek-flash' }));
  assert.equal(target.provider, 'deepseek-official');
  assert.equal(target.model, 'deepseek-flash');
  assert.equal(target.agentKind, 'main');
  assert.equal(target.preset, 'standard');
  assert.equal(target.role, '');
  assert.equal(target.workspace, 'd:/work/proj');
  assert.equal(target.session, 's-1');
  assert.equal(target.depth, 0);
});

test('buildTarget handles subagent and role presets', () => {
  const target = buildTarget(makeContext({
    provider: 'qwen', model: 'qwen3.8-flash',
    header: { origin: 'subagent', delegationDepth: 2, agentPreset: 'role-reviewer' },
  }));
  assert.equal(target.agentKind, 'subagent');
  assert.equal(target.role, 'reviewer');
  assert.equal(target.preset, 'role-reviewer');
  assert.equal(target.depth, 2);
  assert.equal(target.provider, 'qwen');
});

test('buildTarget falls back to agent options and is empty without a header', () => {
  const target = buildTarget(makeContext({ agentOptions: { provider: 'deepseek-official', model: 'deepseek-v4' } }));
  assert.equal(target.provider, 'deepseek-official');
  assert.equal(target.model, 'deepseek-v4');
  const empty = buildTarget({});
  assert.equal(empty.provider, '');
  assert.equal(empty.model, '');
  assert.equal(empty.agentKind, '');
  assert.equal(empty.preset, '');
  assert.equal(empty.role, '');
  assert.equal(empty.workspace, '');
  assert.equal(empty.session, '');
  assert.equal(empty.depth, null);
});

test('condition matching: glob, arrays, objects, numbers, workspace case', () => {
  const target = buildTarget(makeContext({ provider: 'deepseek-official', model: 'deepseek-flash' }));
  assert.equal(matchesCondition(null, target), true);
  assert.equal(matchesCondition({ provider: 'deepseek-*' }, target), true);
  assert.equal(matchesCondition({ provider: 'qwen*' }, target), false);
  assert.equal(matchesCondition({ provider: ['qwen*', 'deepseek-*'] }, target), true);
  assert.equal(matchesCondition({ model: { exact: 'deepseek-flash' } }, target), true);
  assert.equal(matchesCondition({ model: { prefix: 'deepseek' } }, target), true);
  assert.equal(matchesCondition({ model: { glob: '*-flash' } }, target), true);
  assert.equal(matchesCondition({ agentKind: 'main', depth: 0 }, target), true);
  assert.equal(matchesCondition({ depth: 1 }, target), false);
  assert.equal(matchesCondition({ workspace: 'd:/work/*' }, target), true);
  assert.equal(matchesCondition({ workspace: 'D:\\Work\\Proj' }, target), true);
  assert.equal(matchesCondition({ workspace: 'e:/other' }, target), false);
  assert.equal(matchesCondition({ provider: '*' }, buildTarget({})), false);
  assert.equal(matchesCondition({ role: '*' }, target), false);
});

test('ruleMatches applies when AND except', () => {
  const target = buildTarget(makeContext({ provider: 'deepseek-official', model: 'deepseek-flash' }));
  assert.equal(ruleMatches({ when: { agentKind: 'main' } }, target), true);
  assert.equal(ruleMatches({ when: { model: 'deepseek-*' }, except: { provider: 'qwen*' } }, target), true);
  assert.equal(ruleMatches({ when: { model: 'deepseek-*' }, except: { provider: 'deepseek-*' } }, target), false);
  assert.equal(ruleMatches({}, target), true);
});
