// Target extraction and rule condition matching for dsh-prompt-manager.

export const MATCH_FIELDS = Object.freeze(['provider', 'model', 'agentKind', 'preset', 'role', 'workspace', 'session', 'depth']);

const SPECIAL = new Set(['.', '*', '+', '?', '^', '$', '(', ')', '|', '[', ']', '{', '}', '\\']);
function escapeChar(ch) {
  return SPECIAL.has(ch) ? '\\' + ch : ch;
}

export function globMatch(pattern, value) {
  if (typeof pattern !== 'string' || typeof value !== 'string') return false;
  let source = '^';
  for (const ch of pattern) source += ch === '*' ? '.*' : escapeChar(ch);
  source += '$';
  return new RegExp(source).test(value);
}

export function normalizeWorkspace(value) {
  if (typeof value !== 'string') return '';
  let s = value.trim().replace(/\\/g, '/');
  while (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1);
  return s.toLowerCase();
}

export function buildTarget(context) {
  const agent = context && context.agent ? context.agent : null;
  const header0 = agent && agent.session && agent.session.header ? agent.session.header : null;
  const header1 = context && context.session && context.session.header ? context.session.header : null;
  const header = header0 || header1 || null;
  const sel = context && context.modelSelection ? context.modelSelection : null;
  const providerRaw = sel && sel.provider != null ? sel.provider : (agent && agent.options && agent.options.provider != null ? agent.options.provider : '');
  const modelRaw = sel && sel.model != null ? sel.model : (agent && agent.options && agent.options.model != null ? agent.options.model : '');
  const provider = String(providerRaw).trim();
  const model = String(modelRaw).trim();
  const preset = header && typeof header.agentPreset === 'string' ? header.agentPreset.trim() : '';
  let agentKind = '';
  if (header) {
    const depthN = Number(header.delegationDepth || 0);
    agentKind = header.origin === 'subagent' || depthN > 0 ? 'subagent' : 'main';
  }
  const role = preset.indexOf('role-') === 0 ? preset.slice(5) : '';
  const workspace = normalizeWorkspace(header && header.cwd);
  let session = '';
  if (header && header.id != null) session = String(header.id);
  else if (agent && agent.session && agent.session.id != null) session = String(agent.session.id);
  else if (context && context.session && context.session.id != null) session = String(context.session.id);
  session = session.trim();
  let depth = null;
  if (header && header.delegationDepth != null && Number.isFinite(Number(header.delegationDepth))) depth = Number(header.delegationDepth);
  return { provider: provider, model: model, agentKind: agentKind, preset: preset, role: role, workspace: workspace, session: session, depth: depth };
}

function lowerSpec(spec) {
  if (Array.isArray(spec)) return spec.map(lowerSpec);
  if (typeof spec === 'string') return spec.toLowerCase().replace(/\\/g, '/');
  if (spec && typeof spec === 'object') {
    const out = {};
    for (const k of Object.keys(spec)) out[k] = typeof spec[k] === 'string' ? spec[k].toLowerCase() : spec[k];
    return out;
  }
  return spec;
}

export function matchesSpec(spec, value, key) {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(spec)) return spec.some(function (s) { return matchesSpec(s, value, key); });
  const text = String(value);
  if (typeof spec === 'string') return globMatch(spec, text);
  if (typeof spec === 'number') {
    if (key === 'depth') return Number(value) === spec;
    return text === String(spec);
  }
  if (spec && typeof spec === 'object') {
    if (typeof spec.glob === 'string') return globMatch(spec.glob, text);
    if (spec.exact !== undefined) return text === String(spec.exact);
    if (typeof spec.prefix === 'string') return text.indexOf(spec.prefix) === 0;
  }
  return false;
}

export function matchesCondition(cond, target) {
  if (cond === undefined || cond === null) return true;
  if (typeof cond !== 'object' || Array.isArray(cond)) return false;
  for (const key of Object.keys(cond)) {
    if (MATCH_FIELDS.indexOf(key) < 0) return false;
    const spec = key === 'workspace' ? lowerSpec(cond[key]) : cond[key];
    if (!matchesSpec(spec, target ? target[key] : undefined, key)) return false;
  }
  return true;
}

export function ruleMatches(item, target) {
  if (!item) return false;
  const whenOk = item.when === undefined || item.when === null ? true : matchesCondition(item.when, target);
  const exceptHit = item.except === undefined || item.except === null ? false : matchesCondition(item.except, target);
  return whenOk && !exceptHit;
}
