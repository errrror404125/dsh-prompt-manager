import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseStackFrames, packageOfFile, createProvenance } from '../lib/provenance.js';

test('parseStackFrames and packageOfFile resolve windows file URLs', function () {
  const stack = 'Error\n    at register (file:///C:/Users/x/profiles/web/node_modules/demo-plugin/lib/index.js:12:5)\n    at C:\\work\\app.js:3:4\n    at async run (file:///C:/tmp/my%20file.js:7:1)';
  const frames = parseStackFrames(stack);
  assert.equal(frames.length, 3);
  assert.equal(frames[0].line, 12);
  assert.ok(frames[0].file.endsWith(path.join('node_modules', 'demo-plugin', 'lib', 'index.js')));
  assert.equal(frames[1].line, 3);
  assert.ok(frames[2].file.endsWith('my file.js'));
  assert.equal(packageOfFile(frames[0].file), 'demo-plugin');
});

test('createProvenance patches section() on the prototype and restores it', function () {
  function FakePrompt() {}
  FakePrompt.prototype.section = function (def) { return def.name; };
  const svc = new FakePrompt();
  const original = FakePrompt.prototype.section;
  const prov = createProvenance();
  prov.attach(svc);
  assert.notEqual(FakePrompt.prototype.section, original);
  assert.equal(svc.section({ name: 'pm:prov-test-unit' }), 'pm:prov-test-unit');
  const info = prov.resolveAll(['pm:prov-test-unit'])['pm:prov-test-unit'];
  assert.equal(info.confidence, 'registration');
  const regs = prov.listRegistrations();
  assert.ok(regs.some(function (r) { return r.name === 'pm:prov-test-unit' && r.kind === 'section'; }));
  prov.dispose();
  assert.equal(FakePrompt.prototype.section, original);
});
