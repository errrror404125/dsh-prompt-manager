import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConfigStore } from '../lib/config.js';

test('ConfigStore saveRaw validates, persists and preserves descriptions', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-cfg-'));
  const file = path.join(dir, 'config.yaml');
  fs.writeFileSync(file, 'version: 1\nenabled: true\nblocks:\n  - id: old\n    inline: OLD\n', 'utf8');
  const store = new ConfigStore(file);
  assert.equal(store.refresh(true), true);
  const rawRes = store.readRaw();
  assert.equal(rawRes.ok, true);
  assert.equal(rawRes.raw.version, 1);

  const res = store.saveRaw({
    version: 1,
    enabled: true,
    description: 'managed by test',
    blocks: [{ id: 'greet', inline: 'HELLO', description: 'block desc', when: { agentKind: 'main' } }],
    sources: [{ id: 'drop-x', match: ['x*'], action: 'drop', description: 'src desc' }],
    rewriters: [{ id: 'dsh-purge', sections: ['dsh-purge*'], action: 'keep', description: 'rw desc' }],
  });
  assert.equal(res.ok, true, res.error);
  const policy = store.current().policy;
  assert.equal(policy.blocks[0].description, 'block desc');
  assert.equal(policy.sources[0].description, 'src desc');
  assert.equal(policy.rewriters[0].description, 'rw desc');
  assert.equal(store.readRaw().raw.description, 'managed by test');
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes('managed by test'));

  const before = fs.readFileSync(file, 'utf8');
  const bad = store.saveRaw({ version: 1, blocks: [{ id: 'no-content' }] });
  assert.equal(bad.ok, false);
  assert.ok(bad.error && bad.error.length > 0);
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'invalid config leaves file untouched');
  assert.equal(store.current().policy.blocks.length, 1, 'last good config kept');
});
