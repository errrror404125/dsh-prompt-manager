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

test('web API exposes state, saves config and YAML, and rejects invalid config', async function () {
  const { Context } = await import(pathToFileURL(cordisPath).href);
  const { SystemPrompt } = await import(pathToFileURL(spPath).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-api-'));
  const configPath = path.join(dir, 'config.yaml');
  fs.writeFileSync(configPath, 'version: 1\nenabled: true\nblocks:\n  - id: b1\n    inline: BLOCK\n', 'utf8');
  const root = new Context();
  let api = null;
  try {
    await root.plugin(sessionProjectionsStub());
    await root.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'PERSONA', personaSuffix: '' });
    root.provide('connection', { fetch: { register: function (def) { api = def; return function () {}; } } });
    const plugin = root.plugin({ name: pluginName, inject: pluginInject, apply: function (ctx) { return applyPlugin(ctx, { configPath: configPath, traceFile: path.join(dir, 'trace.json'), captureFile: path.join(dir, 'capture.json') }); } });
    await plugin;
    await new Promise(function (r) { setTimeout(r, 30); });
    assert.ok(api, 'connection API registered');

    root.systemPrompt.section({ name: 'tool:api-test', order: 1500, text: 'TOOL' });
    const header = { id: 's1', cwd: 'D:/work/proj', agentPreset: 'ptc', origin: 'user', delegationDepth: 0 };
    const agent = { options: {}, session: { id: 's1', header: header } };
    await root.systemPrompt.assemble({ agent: agent, modelSelection: { provider: 'deepseek-official', model: 'deepseek-flash' } });

    const getRes = await api.fetch(new Request('http://local/api/prompt-manager'));
    const state = await getRes.json();
    assert.equal(state.ok, true);
    assert.equal(state.captures.length, 1);
    const cap = state.captures[0];
    assert.ok(cap.entries.some(function (e) { return e.name === 'pm:b1' && e.state === 'added' && e.source && e.source.plugin === 'dsh-prompt-manager'; }));
    assert.equal(state.raw.blocks[0].id, 'b1');

    const badRes = await api.fetch(new Request('http://local/api/prompt-manager', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'saveConfig', raw: { version: 1, blocks: [{ id: 'broken' }] } })
    }));
    assert.equal(badRes.status, 400);
    const bad = await badRes.json();
    assert.equal(bad.ok, false);
    assert.ok(bad.error && bad.error.length > 0);

    const yaml = 'version: 1\nenabled: true\nsources:\n  - id: s-yaml\n    match:\n      - tool:*\n    action: drop\n';
    const okRes = await api.fetch(new Request('http://local/api/prompt-manager', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'saveYaml', yaml: yaml })
    }));
    const saved = await okRes.json();
    assert.equal(saved.ok, true, saved.error);
    assert.equal(saved.status.counts.sources, 1);
    assert.equal(saved.raw.sources[0].id, 's-yaml');

    const reloadRes = await api.fetch(new Request('http://local/api/prompt-manager', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'reload' })
    }));
    const reloaded = await reloadRes.json();
    assert.equal(reloaded.ok, true);

    const ctRes = await api.fetch(new Request('http://local/api/prompt-manager', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' }));
    assert.equal(ctRes.status, 415);

    await plugin.dispose();
  } finally {
    await root.fiber.dispose();
  }
});
