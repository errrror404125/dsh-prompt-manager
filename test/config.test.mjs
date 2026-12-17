import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConfigStore, normalizeConfig, parseConfigText } from '../lib/config.js';

function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'pm-config-')); }

test('normalizeConfig expands blocks, sources and rewriters', () => {
  const dir = tmpdir();
  fs.writeFileSync(path.join(dir, 'inc.txt'), 'FILE CONTENT');
  const raw = {
    version: 1,
    blocks: [{ id: 'persona', file: 'inc.txt', order: 10, position: { before: 'deployment:persona-suffix' }, when: { agentKind: 'main' } }],
    sources: [{ match: ['dsh-purge*'], action: 'drop', when: { model: ['qwen*'] } }],
    rewriters: [{ id: 'dsh-purge', sections: 'dsh-purge*', action: 'cancel', when: { model: 'qwen*' } }],
  };
  const cfg = normalizeConfig(raw, { configDir: dir });
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.blocks[0].name, 'pm:persona');
  assert.equal(cfg.blocks[0].text, 'FILE CONTENT');
  assert.deepEqual(cfg.blocks[0].anchor, { before: 'deployment:persona-suffix' });
  assert.equal(cfg.blocks[0].order, 10);
  assert.equal(cfg.sources[0].id, 'source-1');
  assert.deepEqual(cfg.sources[0].matchers, ['dsh-purge*']);
  assert.equal(cfg.sources[0].action, 'drop');
  assert.equal(cfg.rewriters[0].id, 'dsh-purge');
  assert.equal(cfg.rewriters[0].action, 'cancel');
  assert.deepEqual(cfg.rewriters[0].matchers, ['dsh-purge*']);
  assert.ok(cfg.files.some(function (f) { return f.endsWith('inc.txt'); }));
});

test('normalizeConfig rejects malformed items', () => {
  const dir = tmpdir();
  const bad = [
    [{ blocks: [{ id: 'b', inline: 'x', when: { nope: 'x' } }] }, /unknown condition field/],
    [{ blocks: [{ id: 'b' }] }, /one of inline or file is required/],
    [{ blocks: [{ id: 'b', inline: 'x', file: 'y' }] }, /mutually exclusive/],
    [{ blocks: [{ id: 'b', inline: 'x' }, { id: 'b', inline: 'y' }] }, /duplicate block id/],
    [{ blocks: [{ id: 'bad id', inline: 'x' }] }, /must match/],
    [{ blocks: [{ id: 'b', inline: 'x', wat: 1 }] }, /unknown key "wat"/],
    [{ sources: [{ match: 'a', action: 'replace' }] }, /one of inline or file is required/],
    [{ sources: [{ match: 'a', action: 'drop', inline: 'x' }] }, /only allowed with action replace/],
    [{ sources: [{ match: 'a', action: 'nope' }] }, /must be keep, drop or replace/],
    [{ sources: [{ match: '', action: 'drop' }] }, /must not be empty/],
    [{ rewriters: [{ id: 'p', sections: 'a', action: 'nope' }] }, /must be keep or cancel/],
    [{ rewriters: [{ id: 'p', sections: 'a', action: 'cancel' }], enabled: 'yes' }, /must be a boolean/],
    [{ sources: [{ match: 'a', action: 'drop', when: { provider: { weird: 'x' } } }] }, /unknown spec key/],
    [{ sources: [{ match: 'a', action: 'drop', when: { provider: [] } }] }, /array must not be empty/],
  ];
  for (const entry of bad) {
    assert.throws(function () { normalizeConfig(entry[0], { configDir: dir }); }, entry[1]);
  }
});

test('ConfigStore loads, keeps the last good config on error, and reloads', () => {
  const dir = tmpdir();
  const configPath = path.join(dir, 'config.json');
  fs.writeFileSync(configPath, JSON.stringify({ version: 1, blocks: [{ id: 'one', inline: 'ONE' }] }));
  const store = new ConfigStore(configPath);
  const first = store.current();
  assert.equal(first.error, '');
  assert.equal(first.revision, 1);
  assert.equal(first.policy.blocks.length, 1);
  assert.equal(first.policy.blocks[0].text, 'ONE');

  fs.writeFileSync(configPath, '{ not valid json');
  const bad = store.reload();
  assert.equal(bad.ok, false);
  assert.match(bad.error, /cannot parse config/);
  assert.equal(store.current().policy.blocks.length, 1);
  assert.equal(store.current().policy.blocks[0].text, 'ONE');
  assert.equal(store.current().revision, 1);

  fs.writeFileSync(configPath, JSON.stringify({ version: 1, blocks: [{ id: 'two', inline: 'TWO' }] }));
  const good = store.reload();
  assert.equal(good.ok, true);
  assert.equal(good.revision, 2);
  assert.equal(store.current().policy.blocks[0].id, 'two');
  assert.equal(store.current().policy.blocks[0].text, 'TWO');

  fs.writeFileSync(configPath, JSON.stringify({ version: 1, blocks: [{ id: 'x', inline: 'X', when: { bogus: '1' } }] }));
  const invalid = store.reload();
  assert.equal(invalid.ok, false);
  assert.match(store.current().error, /invalid config/);
  assert.equal(store.current().policy.blocks[0].id, 'two');
});

test('ConfigStore missing file is a soft no-op error', () => {
  const dir = tmpdir();
  const store = new ConfigStore(path.join(dir, 'nope.json'));
  const current = store.current();
  assert.match(current.error, /cannot read config/);
  assert.equal(current.policy.enabled, true);
  assert.equal(current.policy.blocks.length, 0);
});

test('parseConfigText supports JSON and YAML', () => {
  assert.deepEqual(parseConfigText('{"version":1,"enabled":false}', 'a.json'), { version: 1, enabled: false });
  const parsed = parseConfigText('version: 1\nenabled: false\nblocks: []\n', 'a.yaml');
  assert.deepEqual(parsed, { version: 1, enabled: false, blocks: [] });
});

test('normalizeConfig treats empty condition objects as unset', () => {
  const cfg = normalizeConfig({
    blocks: [{ id: 'b', inline: 'x', when: {}, except: {} }],
    sources: [{ id: 's', match: 'a', action: 'drop', when: {}, except: {} }],
  });
  assert.equal(cfg.blocks[0].when, null);
  assert.equal(cfg.blocks[0].except, null);
  assert.equal(cfg.sources[0].when, null);
  assert.equal(cfg.sources[0].except, null);
});

test('ConfigStore readRaw keeps raw text when the config cannot be parsed', () => {
  const dir = tmpdir();
  const file = path.join(dir, 'config.yaml');
  fs.writeFileSync(file, 'version: 1\nblocks: [broken\n', 'utf8');
  const store = new ConfigStore(file);
  store.reload();
  const raw = store.readRaw();
  assert.equal(raw.ok, false);
  assert.equal(raw.raw, null);
  assert.ok(raw.text.includes('blocks: [broken'));
});
