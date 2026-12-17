#!/usr/bin/env node
// Install dsh-prompt-manager from this directory into the local DSH setup.
// Usage: node install.mjs [--dry-run] [--skip-snapshot] [--profile web]
//        [--plugin-dir D:\DSH\plugins\dsh-prompt-manager] [--home C:\Users\X\.dsh]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
function flag(name) { return argv.includes('--' + name); }
function option(name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

const home = option('home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh'));
const profile = option('profile', 'web');
const profileDir = path.join(home, 'profiles', profile);
const pluginDir = option('plugin-dir', 'D:\\DSH\\plugins\\dsh-prompt-manager');
function pluginVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).version || '0.0.0'; } catch (e) { return '0.0.0'; }
}
const dryRun = flag('dry-run');
const skipSnapshot = flag('skip-snapshot');
const snapshotScript = option('snapshot-script', 'D:\\DSH\\bin\\dsh-home-snapshot.ps1');

function log(message) { console.log('[install] ' + message); }
function exists(p) { try { return fs.existsSync(p) || fs.lstatSync(p).isSymbolicLink(); } catch (e) { return false; } }
function copyEntry(rel) {
  const src = path.join(here, rel);
  const dest = path.join(pluginDir, rel);
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!dryRun) fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) copyEntry(path.join(rel, name));
    return;
  }
  if (!dryRun) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
  log((dryRun ? 'would copy ' : 'copied ') + rel);
}

if (!fs.existsSync(profileDir)) {
  console.error('[install] profile not found: ' + profileDir);
  process.exit(1);
}

if (!skipSnapshot) {
  if (!fs.existsSync(snapshotScript)) {
    console.error('[install] snapshot script not found: ' + snapshotScript + ' (use --skip-snapshot to skip)');
    process.exit(1);
  }
  log('snapshot: ' + snapshotScript);
  if (!dryRun) {
    const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', snapshotScript, '-EventNote', 'install dsh-prompt-manager ' + pluginVersion()], { stdio: 'inherit' });
    if (r.status !== 0) {
      console.error('[install] snapshot failed with exit ' + r.status + '; aborting');
      process.exit(1);
    }
  }
}

log('plugin dir: ' + pluginDir);
if (!dryRun) fs.mkdirSync(pluginDir, { recursive: true });
for (const rel of ['package.json', 'cordis.patch.yml', 'README.md', 'LICENSE', 'config.example.yaml', 'install.mjs', 'lib', 'test']) copyEntry(rel);

const linkPath = path.join(profileDir, 'node_modules', 'dsh-prompt-manager');
log('junction: ' + linkPath + ' -> ' + pluginDir);
if (exists(linkPath)) {
  log('node_modules link already exists; left unchanged');
} else if (!dryRun) {
  fs.symlinkSync(pluginDir, linkPath, 'junction');
}

const configDir = path.join(home, 'prompt-manager');
const configPath = path.join(configDir, 'config.yaml');
if (!fs.existsSync(configPath)) {
  log('create config: ' + configPath);
  if (!dryRun) {
    fs.mkdirSync(configDir, { recursive: true });
    fs.copyFileSync(path.join(here, 'config.example.yaml'), configPath);
  }
} else {
  log('config exists, left unchanged: ' + configPath);
}

const patchPath = path.join(profileDir, 'cordis.patch.yml');
let text = '';
try {
  text = fs.readFileSync(patchPath, 'utf8');
} catch (e) {
  console.error('[install] cannot read ' + patchPath);
  process.exit(1);
}
if (text.includes('id: dsh-prompt-manager')) {
  log('profile patch already contains dsh-prompt-manager; left unchanged');
} else {
  log('append dsh-prompt-manager row to ' + patchPath);
  if (!dryRun) {
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    fs.copyFileSync(patchPath, patchPath + '.bak-' + stamp + '-prompt-manager');
    const eol = text.endsWith('\n') ? '' : '\n';
    const row = '\n# 2026-12-17: dsh-prompt-manager — manage system-prompt sections per target\n- insert:\n    - id: dsh-prompt-manager\n      name: dsh-prompt-manager\n      config:\n        enabled: true\n';
    fs.appendFileSync(patchPath, eol + row, 'utf8');
  }
}

log('done' + (dryRun ? ' (dry-run; nothing written)' : '') + '. Restart DSH (core) to load the plugin, then read ' + path.join(home, 'prompt-manager', 'trace.json'));
