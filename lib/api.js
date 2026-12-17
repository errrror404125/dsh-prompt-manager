// HTTP API for the settings UI: state snapshot + config mutations.

function serializePolicy(policy) {
  if (!policy) return { version: 1, enabled: true, blocks: [], sources: [], rewriters: [] };
  return {
    version: policy.version,
    enabled: policy.enabled !== false,
    blocks: (policy.blocks || []).map(function (b) {
      return { id: b.id, name: b.name, text: b.text, order: b.order, anchor: b.anchor || null, interpolate: b.interpolate !== false, when: b.when || null, except: b.except || null, description: b.description || '' };
    }),
    sources: (policy.sources || []).map(function (s) {
      return { id: s.id, matchers: s.matchers || [], action: s.action, text: s.text || '', plugin: s.plugin || '', when: s.when || null, except: s.except || null, description: s.description || '' };
    }),
    rewriters: (policy.rewriters || []).map(function (r) {
      return { id: r.id, matchers: r.matchers || [], action: r.action, when: r.when || null, except: r.except || null, description: r.description || '' };
    }),
  };
}

export function buildState(deps, extra) {
  const service = deps.service;
  const provenance = deps.provenance;
  const status = service.getStatus();
  const rawRes = service.getRawConfig();
  const captures = service.getCaptures();
  const names = new Set();
  for (const c of captures) {
    for (const e of (c.entries || [])) if (e && e.name) names.add(e.name);
  }
  let provMap = {};
  if (provenance && typeof provenance.resolveAll === 'function') {
    try { provMap = provenance.resolveAll(Array.from(names)); } catch (e) { provMap = {}; }
  }
  const badStatuses = new Set(['dropped']);
  const capturesOut = captures.map(function (c) {
    return Object.assign({}, c, {
      entries: (c.entries || []).map(function (e) {
        return Object.assign({}, e, { source: provMap[e.name] || { section: e.name, plugin: '', confidence: 'unknown', hits: [] } });
      }),
      badStatuses: Array.from(badStatuses),
    });
  });
  return {
    ok: true,
    at: new Date().toISOString(),
    plugin: service.pluginInfo,
    status: status,
    paths: { configPath: service.configPath, traceFile: service.traceFile, captureFile: service.captureFile },
    raw: rawRes.ok ? rawRes.raw : null,
    rawText: rawRes.text || '',
    rawError: rawRes.ok ? null : rawRes.error,
    policy: serializePolicy(service.getPolicy()),
    captures: capturesOut,
    provenance: provMap,
    registrations: provenance && typeof provenance.listRegistrations === 'function' ? provenance.listRegistrations() : [],
    hints: extra && typeof extra === 'object' ? extra : { presets: [] },
  };
}

function reply(value, status) {
  return new Response(JSON.stringify(value), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function registerWebApi(ctx, deps) {
  const service = deps.service;
  ctx.inject(['connection'], function (scoped) {
    try {
      scoped.connection.fetch.register({
        path: '/api/prompt-manager',
        methods: ['GET', 'POST'],
        requestBody: 'buffered',
        async fetch(request) {
          try {
            async function fullState() {
              let extra = null;
              try {
                if (typeof service.getOptionHints === 'function') extra = await service.getOptionHints();
              } catch (e) { extra = null; }
              return buildState(deps, extra);
            }
            if (request.method === 'GET') return reply(await fullState());
            const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
            if (ct !== 'application/json') return reply({ ok: false, error: '需要 application/json 请求体' }, 415);
            let data;
            try { data = await request.json(); } catch (e) { return reply({ ok: false, error: 'JSON 解析失败: ' + (e && e.message ? e.message : String(e)) }, 400); }
            const action = data && data.action;
            if (action === 'reload') {
              const r = service.reload();
              if (!r.ok) return reply({ ok: false, error: r.error || '重载失败' }, 400);
              return reply(await fullState());
            }
            if (action === 'saveConfig') {
              const r = service.saveConfig(data.raw);
              if (!r.ok) return reply({ ok: false, error: r.error || '保存失败' }, 400);
              return reply(await fullState());
            }
            if (action === 'saveYaml') {
              const r = service.saveYaml(typeof data.yaml === 'string' ? data.yaml : '');
              if (!r.ok) return reply({ ok: false, error: r.error || '保存失败' }, 400);
              return reply(await fullState());
            }
            return reply({ ok: false, error: '未知操作: ' + String(action) }, 400);
          } catch (err) {
            return reply({ ok: false, error: err && err.message ? err.message : String(err) }, 500);
          }
        },
      });
    } catch (e) {
      if (typeof service.recordError === 'function') service.recordError('web api: ' + (e && e.message ? e.message : String(e)));
    }
  });
}
