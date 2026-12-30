import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { apply as applyPlugin, name as pluginName, inject as pluginInject } from '../lib/index.js';
import { applyPolicy, DEFAULT_BLOCK_ORDER } from '../lib/policy.js';
import { isJsonLossless, sessionProjectionsStub } from './helpers.mjs';

const profileDir = process.env.DSH_PROFILE_DIR || path.join(os.homedir(), '.dsh', 'profiles', 'web');
const req = createRequire(path.join(profileDir, 'package.json'));
const cordisPath = req.resolve('@deepseek-ai/cordis');
const spPath = req.resolve('@deepseek-ai/dsh-system-prompt');

const target = { provider: 'deepseek-official', model: 'deepseek-flash', agentKind: 'main' };

/**
 * dsh-system-prompt renders each assembly section into exactly this entry of
 * the `system/message` session event (`appendSection`). Anything outside the
 * lossless-JSON subset here fails the session with "carries
 * non-JSON-serializable data".
 */
function systemMessagePayload(sections) {
  const result = { content: [], sections: [] };
  for (const section of sections) {
    const contentIndex = result.content.length;
    result.content.push({ type: 'text', text: String(section.text).trim() });
    result.sections.push({ name: section.name, order: section.order, state: 'active', contentIndex: contentIndex });
  }
  return { role: 'system', content: result.content, source: { kind: 'system-prompt', sections: result.sections } };
}

test('applyPolicy emits sections whose order survives the session log', function () {
  const policy = {
    enabled: true,
    blocks: [
      // explicit order
      { id: 'with-order', name: 'pm:with-order', text: 'A', order: 1500, anchor: null, interpolate: true },
      // default order from config.js
      { id: 'default-order', name: 'pm:default-order', text: 'B', order: 9500, anchor: null, interpolate: true },
      // hand-written policy without any order (older configs, tests, tooling)
      { id: 'no-order', name: 'pm:no-order', text: 'C', anchor: null, interpolate: false },
      // non-finite order must not reach the session log either
      { id: 'nan-order', name: 'pm:nan-order', text: 'D', order: NaN, anchor: null, interpolate: true },
    ],
  };
  const assembly = {
    sections: [
      { name: 'harness:identity', order: -1000, text: 'ID' },
      { name: 'tool:pwsh', order: 1500, text: 'PWSH' },
      // a section another plugin injected without an order
      { name: 'foreign:no-order', text: 'FOREIGN' },
    ],
    contexts: [],
    variables: {},
  };
  const { assembly: out, trace } = applyPolicy(policy, target, [], assembly);

  for (const section of out.sections) {
    assert.equal(typeof section.name, 'string', 'section keeps its name');
    assert.ok(Number.isFinite(section.order), 'section "' + section.name + '" carries a finite order, got ' + String(section.order));
  }
  const byName = new Map(out.sections.map(function (s) { return [s.name, s]; }));
  assert.equal(byName.get('pm:with-order').order, 1500, 'explicit order is preserved verbatim');
  assert.equal(byName.get('pm:default-order').order, DEFAULT_BLOCK_ORDER, 'configured default order is preserved');
  assert.equal(byName.get('pm:no-order').order, DEFAULT_BLOCK_ORDER, 'missing order falls back to the default');
  assert.equal(byName.get('pm:no-order').interpolate, false, 'interpolate:false still applied');
  assert.equal(byName.get('pm:nan-order').order, DEFAULT_BLOCK_ORDER, 'non-finite order falls back to the default');
  assert.equal(byName.get('foreign:no-order').order, DEFAULT_BLOCK_ORDER, 'a foreign section without an order is normalized');

  assert.equal(trace.sectionsOut, out.sections.length);
  assert.ok(isJsonLossless(out.sections), 'every emitted section is lossless JSON');
  assert.ok(isJsonLossless(systemMessagePayload(out.sections)), 'system/message payload is lossless JSON');
});

test('anchored blocks keep a finite order and stay JSON-serializable', function () {
  const policy = {
    enabled: true,
    blocks: [
      { id: 'anchored', name: 'pm:anchored', text: 'AFTER', order: 9500, anchor: { after: 'tool:pwsh' }, interpolate: true },
    ],
  };
  const assembly = {
    sections: [{ name: 'tool:pwsh', order: 1500, text: 'PWSH' }],
    contexts: [],
    variables: {},
  };
  const { assembly: out, trace } = applyPolicy(policy, target, [], assembly);
  const injected = out.sections.find(function (s) { return s.name === 'pm:anchored'; });
  assert.ok(injected, 'anchored block injected');
  assert.ok(Number.isFinite(injected.order), 'anchored block carries a finite order');
  assert.deepEqual(trace.anchorMissing, [], 'anchor resolved');
  assert.ok(isJsonLossless(systemMessagePayload(out.sections)), 'system/message payload is lossless JSON');
});

test('the assembled system/message payload from the real service is lossless JSON', async function () {
  const { Context } = await import(pathToFileURL(cordisPath).href);
  const { SystemPrompt } = await import(pathToFileURL(spPath).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-json-'));
  const configPath = path.join(dir, 'config.yaml');
  fs.writeFileSync(configPath, [
    'version: 1',
    'enabled: true',
    'blocks:',
    '  - id: injected',
    '    inline: |',
    '      INJECTED BLOCK',
    '    when:',
    '      agentKind: main',
  ].join('\n'), 'utf8');

  const root = new Context();
  try {
    await root.plugin(sessionProjectionsStub());
    await root.plugin(SystemPrompt, { includeHarnessIdentity: false, personaPrefix: 'PERSONA', personaSuffix: '' });
    root.systemPrompt.section({ name: 'tool:cron', order: 1500, text: 'CRON TOOL' });
    const plugin = root.plugin({
      name: pluginName,
      inject: pluginInject,
      apply: function (ctx) {
        return applyPlugin(ctx, { configPath: configPath, traceFile: path.join(dir, 'trace.json') });
      },
    });
    await plugin;

    const header = { id: 's-json', cwd: 'D:/work/proj', agentPreset: 'ptc', origin: 'user', delegationDepth: 0 };
    const agent = { options: {}, session: { id: 's-json', header: header } };
    const res = await root.systemPrompt.assemble({
      agent: agent,
      modelSelection: { provider: 'deepseek-official', model: 'deepseek-flash' },
    });

    const injected = res.sections.find(function (s) { return s.name === 'pm:injected'; });
    assert.ok(injected, 'block injected into the real assembly');
    assert.ok(Number.isFinite(injected.order), 'injected section carries a finite order: ' + String(injected.order));

    const payload = systemMessagePayload(res.sections);
    assert.ok(isJsonLossless(payload), 'system/message payload is lossless JSON');
    // The harness snapshots with a real JSON round trip; undefined-valued keys vanish there.
    assert.deepEqual(JSON.parse(JSON.stringify(payload)), payload, 'payload survives a JSON round trip unchanged');
    await plugin.dispose();
  } finally {
    await root.fiber.dispose();
  }
});
