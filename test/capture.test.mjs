import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CaptureStore, buildCapture } from '../lib/capture.js';

test('buildCapture classifies kept/added/replaced/dropped sections and keeps dropped text', function () {
  const raw = { sections: [{ name: 'a', text: 'A' }, { name: 'b', text: 'B' }, { name: 'c', text: 'C' }] };
  const out = { sections: [{ name: 'a', text: 'A2' }, { name: 'pm:x', text: 'X' }, { name: 'd', text: 'D' }] };
  const trace = {
    at: '2026-01-01T00:00:00.000Z', target: { provider: 'p', model: 'm', agentKind: 'main' }, base: 'final', revision: 2,
    sectionsIn: 3, dropped: [{ name: 'b', rule: 'r1' }, { name: 'c', rule: 'r2' }],
    replaced: [{ name: 'a', rule: 'r3' }], added: [{ name: 'pm:x', rule: 'block' }], output: [{ name: 'a', bytes: 2 }]
  };
  const capture = buildCapture({ rawAssembly: raw, outAssembly: out, incoming: raw.sections, trace: trace, revision: 2 });
  const by = {};
  for (const e of capture.entries) by[e.name] = e;
  assert.equal(by.a.state, 'replaced');
  assert.equal(by.a.rule, 'r3');
  assert.equal(by['pm:x'].state, 'added');
  assert.equal(by.d.state, 'kept');
  assert.equal(by.b.state, 'dropped');
  assert.equal(by.b.text, 'B');
  assert.equal(by.b.rule, 'r1');
  assert.equal(capture.counts.dropped, 2);
  assert.equal(capture.counts.added, 1);
  assert.equal(capture.counts.replaced, 1);
  assert.equal(capture.trace.output, undefined);
  assert.equal(capture.totalBytes, Buffer.byteLength('A2') + Buffer.byteLength('X') + Buffer.byteLength('D'));
});

test('CaptureStore dedupes by target, caps entries, and persists to disk', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-cap-'));
  const file = path.join(dir, 'capture.json');
  const store = new CaptureStore(file, { max: 2 });
  const mk = function (model) { return { target: { provider: 'p', model: model, agentKind: 'main' }, entries: [{ name: 's', state: 'kept', text: 't', bytes: 1 }], at: new Date().toISOString() }; };
  const first = store.push(mk('m1'));
  const second = store.push(mk('m1'));
  assert.equal(store.list().length, 1);
  assert.notEqual(first.id, second.id);
  store.push(mk('m2'));
  store.push(mk('m3'));
  assert.equal(store.list().length, 2);
  assert.equal(store.list()[0].target.model, 'm3');
  store.dispose();
  const reloaded = new CaptureStore(file, { max: 2 });
  assert.equal(reloaded.list().length, 2);
  assert.equal(reloaded.list()[0].target.model, 'm3');
});
