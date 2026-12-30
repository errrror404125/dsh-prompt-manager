import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { apply as applyPlugin, name as pluginName, inject as pluginInject } from '../lib/index.js';
import { sessionProjectionsStub } from './helpers.mjs';

const profileDir = process.env.DSH_PROFILE_DIR || path.join(os.homedir(), '.dsh', 'profiles', 'web');
const req = createRequire(path.join(profileDir, 'package.json'));
const cordisPath = req.resolve('@deepseek-ai/cordis');
const spPath = req.resolve('@deepseek-ai/dsh-system-prompt');
const PURGE_SYMBOL = Symbol.for('dsh-purge.assembleGuard');

function installPurgeStub(ctx) {
  const prompt = ctx.systemPrompt;
  const slot = { rewrite: null };
  function install() {
    const desc = Object.getOwnPropertyDescriptor(prompt, 'assemble');
    if (desc && typeof desc.get === 'function' && desc.get[PURGE_SYMBOL]) return false;
    const original = prompt.assemble;
    if (original && original._dshPurgeWrapped) return false;
    const wrapped = async function assembleWithPurge(...args) {
      const result = await original.apply(prompt, args);
      const sections = result.sections
        .filter(function (s) { return s.name !== 'native:dropped'; })
        .concat([{ name: 'dsh-purge', text: 'PURGE' }, { name: 'dshpg-capabilities', text: 'CAP' }]);
      return Object.assign({}, result, { sections: sections });
    };
    wrapped._dshPurgeWrapped = true;
    wrapped._dshPurgeSlot = slot;
    const getter = function assembleGuard() { return wrapped; };
    getter[PURGE_SYMBOL] = slot;
    Object.defineProperty(prompt, 'assemble', {
      configurable: true,
      enumerable: false,
      get: getter,
      set: function (next) { /* purge would re-wrap */ },
    });
    return true;
  }
  install();
  return { install: install, slot: slot };
}

test('prompt-manager wraps outside a purge-like guard and cancel restores the pre-rewrite assembly', async () => {
  const { Context } = await import(pathToFileURL(cordisPath).href);
  const { SystemPrompt } = await import(pathToFileURL(spPath).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-coop-'));
  const configPath = path.join(dir, 'config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    version: 1,
    blocks: [{ id: 'extra', inline: 'EXTRA', when: { model: 'qwen*' } }],
    sources: [
      { id: 'purge-deepseek', match: ['dsh-purge*', 'dshpg-*'], action: 'keep', when: { provider: 'deepseek*' } },
      { id: 'purge-drop', match: ['dsh-purge*', 'dshpg-*'], action: 'drop', when: { provider: '*' } },
    ],
    rewriters: [
      { id: 'dsh-purge', sections: ['dsh-purge*', 'dshpg-*'], action: 'keep', when: { provider: 'deepseek*' } },
      { id: 'dsh-purge', sections: ['dsh-purge*', 'dshpg-*'], action: 'cancel', when: { provider: '*' } },
    ],
  }));
  const root = new Context();
  try {
    await root.plugin(sessionProjectionsStub());
    await root.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'PERSONA', personaSuffix: '' });
    root.systemPrompt.section({ name: 'native:dropped', order: 200, text: 'NATIVE' });
    const stub = installPurgeStub(root);
    const plugin = root.plugin({ name: pluginName, inject: pluginInject, apply: function (ctx) { return applyPlugin(ctx, { configPath: configPath, trace: false }); } });
    await plugin;

    const headerQ = { id: 'sq', cwd: 'D:/work/proj', agentPreset: 'ptc', origin: 'user', delegationDepth: 0 };
    const qwenCtx = { agent: { options: {}, session: { id: 'sq', header: headerQ } }, modelSelection: { provider: 'qwen', model: 'qwen3.8-flash' } };
    const qwen = await root.systemPrompt.assemble(qwenCtx);
    const namesQ = qwen.sections.map(function (s) { return s.name; });
    assert.ok(namesQ.includes('native:dropped'), 'cancel restored the native section dropped by the rewriter: ' + namesQ.join(','));
    assert.ok(!namesQ.some(function (n) { return n.startsWith('dsh-purge') || n.startsWith('dshpg-'); }), 'purge sections dropped for qwen');
    assert.ok(namesQ.includes('pm:extra'), 'block added for qwen');

    // Simulate the purge guard timer re-running after the manager installed.
    assert.equal(stub.install(), false, 'purge-like installer must see the shared slot on the manager getter and not re-wrap');
    const qwen2 = await root.systemPrompt.assemble(qwenCtx);
    const namesQ2 = qwen2.sections.map(function (s) { return s.name; });
    assert.ok(namesQ2.includes('native:dropped'));
    assert.ok(!namesQ2.includes('dsh-purge'));
    assert.ok(namesQ2.includes('pm:extra'));

    const headerD = { id: 'sd', cwd: 'D:/work/proj', agentPreset: 'ptc', origin: 'user', delegationDepth: 0 };
    const deep = await root.systemPrompt.assemble({ agent: { options: {}, session: { id: 'sd', header: headerD } }, modelSelection: { provider: 'deepseek-official', model: 'deepseek-flash' } });
    const namesD = deep.sections.map(function (s) { return s.name; });
    assert.ok(namesD.includes('dsh-purge'), 'deepseek keeps the purge section');
    assert.ok(!namesD.includes('native:dropped'), 'deepseek keeps the purge rewrite');
    assert.ok(!namesD.includes('pm:extra'), 'block not added for deepseek');
    await plugin.dispose();
  } finally {
    await root.fiber.dispose();
  }
});
