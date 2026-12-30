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

test('plugin wraps the real Cordis SystemPrompt assemble per target', async () => {
  const { Context } = await import(pathToFileURL(cordisPath).href);
  const { SystemPrompt } = await import(pathToFileURL(spPath).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-integ-'));
  const configPath = path.join(dir, 'config.json');
  const traceFile = path.join(dir, 'trace.json');
  fs.writeFileSync(configPath, JSON.stringify({
    version: 1,
    blocks: [{ id: 'main-only', inline: 'MAIN ONLY', when: { agentKind: 'main' } }],
    sources: [{ id: 'drop-sub', match: 'tool:cron', action: 'drop', when: { agentKind: 'subagent' } }],
  }));
  const root = new Context();
  try {
    await root.plugin(sessionProjectionsStub());
    await root.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'PERSONA', personaSuffix: '' });
    root.systemPrompt.section({ name: 'tool:cron', order: 1500, text: 'CRON TOOL' });
    const plugin = root.plugin({ name: pluginName, inject: pluginInject, apply: function (ctx) { return applyPlugin(ctx, { configPath: configPath, traceFile: traceFile }); } });
    await plugin;

    const mainHeader = { id: 's-main', cwd: 'D:/work/proj', agentPreset: 'standard', origin: 'user', delegationDepth: 0 };
    const mainAgent = { options: {}, session: { id: 's-main', header: mainHeader } };
    const resMain = await root.systemPrompt.assemble({ agent: mainAgent, modelSelection: { provider: 'deepseek-official', model: 'deepseek-flash' } });
    const namesMain = resMain.sections.map(function (s) { return s.name; });
    assert.ok(namesMain.includes('pm:main-only'), 'block added for main agent: ' + namesMain.join(','));
    assert.ok(namesMain.includes('tool:cron'), 'tool section kept for main agent');

    const subHeader = { id: 's-sub', cwd: 'D:/work/proj', agentPreset: 'standard', origin: 'subagent', delegationDepth: 1 };
    const subAgent = { options: {}, session: { id: 's-sub', header: subHeader } };
    const resSub = await root.systemPrompt.assemble({ agent: subAgent, modelSelection: { provider: 'deepseek-official', model: 'deepseek-flash' } });
    const namesSub = resSub.sections.map(function (s) { return s.name; });
    assert.ok(!namesSub.includes('pm:main-only'), 'block skipped for subagent: ' + namesSub.join(','));
    assert.ok(!namesSub.includes('tool:cron'), 'source drop applied for subagent');

    const svc = (typeof root.get === 'function' ? root.get('promptManager') : null) || root.promptManager;
    assert.ok(svc, 'promptManager service provided');
    const trace = svc.getLastTrace();
    assert.equal(trace.target.agentKind, 'subagent');
    assert.deepEqual(trace.dropped, [{ name: 'tool:cron', rule: 'drop-sub' }]);
    await plugin.dispose();
  } finally {
    await root.fiber.dispose();
  }
});
