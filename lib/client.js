// dsh-prompt-manager settings UI (hand-written client bundle, no build step).
window.__ModuleLoader__.load({
  id: 'dsh-prompt-manager',
  factory: function (require) {
    var React = require('react');
    var useState = React.useState, useEffect = React.useEffect, useMemo = React.useMemo, useRef = React.useRef, useCallback = React.useCallback;
    var h = React.createElement;

    var ICONS = {
      layers: 'M12 2L2 7l10 5 10-5-10-5zm0 13l-8-4-2 1 10 5 10-5-2-1-8 4z',
      refresh: 'M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67',
      copy: 'M9 9h11v11a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
      check: 'M20 6L9 17l-5-5',
      plus: 'M12 5v14M5 12h14',
      trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6',
      chevron: 'M6 9l6 6 6-6',
      search: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.35-4.35',
      file: 'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7',
      save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
      shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
      sparkles: 'M12 3l1.9 4.8L18.7 9.7l-4.8 1.9L12 16.4l-1.9-4.8L5.3 9.7l4.8-1.9L12 3zm7 13l.9 2.3L22.2 19l-2.3.9L19 22.2l-.9-2.3L15.8 19l2.3-.9L19 16zM4.5 16l.6 1.6L6.7 18l-1.6.6L4.5 20.2l-.6-1.6L2.3 18l1.6-.6L4.5 16z',
      alert: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
      x: 'M18 6L6 18M6 6l12 12',
      edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
      book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'
    };

    function Icon(props) {
      var name = props.name || 'sparkles';
      var size = props.size || 16;
      var d = ICONS[name] || ICONS.sparkles;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: (name === 'sparkles' || name === 'layers') ? 1.7 : 2, strokeLinecap: 'round', strokeLinejoin: 'round',
        className: props.className || 'pm-icon', 'aria-hidden': 'true'
      }, h('path', { d: d }));
    }

    function PromptManagerIcon(props) {
      var size = props && props.size ? props.size : 16;
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: props && props.active ? 2 : 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: ICONS.layers })
      );
    }

    var FIELD_OPTIONS = ['provider', 'model', 'agentKind', 'preset', 'role', 'workspace', 'session', 'depth'];
    var FIELD_LABEL = { provider: '模型商 provider', model: '模型 model', agentKind: '代理类型 agentKind', preset: '预设 preset', role: '角色 role', workspace: '工作区 workspace', session: '会话 session', depth: '深度 depth' };
    var FILTERS = [
      { id: 'all', label: '全部' },
      { id: 'kept', label: '保留' },
      { id: 'added', label: '新增' },
      { id: 'replaced', label: '替换' },
      { id: 'dropped', label: '丢弃' }
    ];
    var STATE_LABEL = { kept: '保留', added: '新增', replaced: '替换', dropped: '丢弃' };
    var CONF_LABEL = { registration: '注册', scanned: '扫描', inferred: '推断', manager: '本插件', unknown: '未识别' };

    // ---------- styles ----------
    var STYLES = [
      '.pm-root { --pm-accent: var(--dsw-alias-brand-primary, #3b6ef6); --pm-cyan: #26c6da; --pm-text: var(--dsw-alias-label-primary, #1f2328); --pm-text-2: var(--dsw-alias-label-secondary, #5b6572); --pm-text-3: var(--dsw-alias-label-tertiary, #838d99); --pm-card: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1, rgba(255,255,255,.78))); --pm-stroke: var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2, rgba(31,35,40,.10))); --pm-inset: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.08)); --pm-ease: cubic-bezier(.16,1,.3,1); --pm-spring: cubic-bezier(.3,1.45,.5,1); --pm-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Cascadia Code", monospace; color: var(--pm-text); font-family: var(--dsw-font-family, inherit); font-size: 13px; line-height: 1.5; }',
      '.pm-container { position: relative; box-sizing: border-box; max-width: 1040px; margin: 0 auto; padding: 18px 22px 120px; }',
      '.pm-hero { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; padding: 16px 18px; margin-bottom: 14px; border-radius: 16px; border: 1px solid var(--pm-stroke); background: linear-gradient(135deg, rgba(38,198,218,.12), rgba(38,198,218,0) 44%), var(--pm-card); backdrop-filter: blur(14px) saturate(1.12); -webkit-backdrop-filter: blur(14px) saturate(1.12); box-shadow: inset 0 1px 0 rgba(255,255,255,.25), 0 14px 34px -26px rgba(15,23,42,.45); }',
      '.pm-hero-main { display: flex; align-items: center; gap: 12px; min-width: 0; }',
      '.pm-logo { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #fff; flex: none; background: linear-gradient(135deg, #26c6da, var(--pm-accent)); box-shadow: 0 8px 18px -10px rgba(38,198,218,.75); }',
      '.pm-title { font-size: 17px; font-weight: 650; letter-spacing: .01em; }',
      '.pm-subtitle { font-size: 12px; color: var(--pm-text-2); margin-top: 1px; }',
      '.pm-hero-side { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.pm-pill { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--pm-stroke); background: var(--pm-card); color: var(--pm-text-2); font-size: 12px; white-space: nowrap; }',
      '.pm-pill-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--pm-text-3); }',
      '.pm-pill.on .pm-pill-dot { background: var(--dsw-alias-state-success-primary, #12b76a); box-shadow: 0 0 0 3px rgba(18,183,106,.16); }',
      '.pm-pill.off .pm-pill-dot { background: var(--dsw-alias-state-error-primary, #f04438); }',
      '.pm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--pm-stroke); background: var(--pm-card); color: var(--pm-text); font: inherit; font-size: 12.5px; cursor: pointer; transition: transform .3s var(--pm-ease), background-color .2s ease, border-color .2s ease, box-shadow .2s ease; white-space: nowrap; }',
      '.pm-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }',
      '.pm-btn:active { transform: scale(.97); transition-duration: .3s; }',
      '.pm-btn:focus-visible { outline: 2px solid var(--pm-cyan); outline-offset: 2px; }',
      '.pm-btn[disabled] { opacity: .55; cursor: default; pointer-events: none; }',
      '.pm-btn.primary { border-color: transparent; color: #fff; background: linear-gradient(135deg, #26c6da, var(--pm-accent)); box-shadow: 0 8px 18px -12px rgba(38,198,218,.8); }',
      '.pm-btn.primary:hover { filter: brightness(1.05); }',
      '.pm-btn.danger { color: var(--dsw-alias-state-error-primary, #d92d20); }',
      '.pm-btn.ghost { background: transparent; border-color: transparent; }',
      '.pm-btn.ghost:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }',
      '.pm-btn.icon { width: 32px; padding: 0; flex: none; }',
      '.pm-btn.sm { height: 27px; padding: 0 9px; font-size: 12px; border-radius: 8px; }',
      '.pm-banner { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; margin-bottom: 12px; border-radius: 11px; font-size: 12.5px; border: 1px solid var(--pm-stroke); background: var(--pm-card); }',
      '.pm-banner.err { border-color: rgba(240,68,56,.35); color: var(--dsw-alias-state-error-primary, #b42318); background: rgba(240,68,56,.07); }',
      '.pm-banner.warn { border-color: rgba(245,158,11,.35); color: var(--dsw-alias-state-warn-primary, #b54708); background: rgba(245,158,11,.08); }',
      '.pm-banner .pm-banner-text { flex: 1; min-width: 0; word-break: break-word; }',
      '.pm-tabs-wrap { position: sticky; top: 0; z-index: 5; padding: 6px 0 10px; background: linear-gradient(var(--dsw-alias-bg-base, transparent) 70%, rgba(0,0,0,0)); }',
      '.pm-tabs { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); padding: 4px; border-radius: 12px; border: 1px solid var(--pm-stroke); background: var(--pm-card); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }',
      '.pm-tab-indicator { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / 5); border-radius: 9px; background: var(--dsw-alias-bg-base, #fff); box-shadow: 0 1px 2px rgba(15,23,42,.08), 0 4px 12px -8px rgba(15,23,42,.35), inset 0 0 0 1px rgba(38,198,218,.28); transition: transform .45s var(--pm-spring); pointer-events: none; }',
      '.pm-tab { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; border: 0; background: transparent; color: var(--pm-text-2); font: inherit; font-size: 12.5px; cursor: pointer; border-radius: 9px; transition: color .25s ease; }',
      '.pm-tab:hover { color: var(--pm-text); }',
      '.pm-tab.active { color: var(--pm-text); font-weight: 600; }',
      '.pm-tab-count { font-size: 10.5px; font-weight: 500; color: var(--pm-text-3); background: var(--pm-inset); border-radius: 999px; padding: 1px 6px; }',
      '.pm-panel { animation: pm-rise .42s var(--pm-ease) both; }',
      '.pm-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin: 12px 0 10px; flex-wrap: wrap; }',
      '.pm-section-title { font-size: 13.5px; font-weight: 600; margin: 0; }',
      '.pm-hint { font-size: 12px; color: var(--pm-text-3); }',
      '.pm-label { display: block; font-size: 12px; color: var(--pm-text-2); margin-bottom: 4px; }',
      '.pm-field { margin-bottom: 10px; min-width: 0; }',
      '.pm-input, .pm-textarea, .pm-select { box-sizing: border-box; width: 100%; border-radius: 9px; border: 1px solid var(--pm-stroke); background: var(--dsw-alias-bg-base, var(--pm-card)); color: var(--pm-text); font: inherit; font-size: 12.5px; padding: 7px 10px; transition: border-color .2s ease, box-shadow .2s ease; }',
      '.pm-input { height: 32px; }',
      '.pm-select { height: 32px; padding-right: 6px; cursor: pointer; }',
      '.pm-textarea { resize: vertical; min-height: 58px; line-height: 1.5; }',
      '.pm-input:focus, .pm-textarea:focus, .pm-select:focus { outline: none; border-color: var(--pm-cyan); box-shadow: 0 0 0 3px rgba(38,198,218,.16); }',
      '.pm-mono { font-family: var(--pm-mono); font-size: 12px; }',
      '.pm-card { box-sizing: border-box; border-radius: 14px; border: 1px solid var(--pm-stroke); background: var(--pm-card); backdrop-filter: blur(12px) saturate(1.1); -webkit-backdrop-filter: blur(12px) saturate(1.1); padding: 14px 16px; margin-bottom: 12px; box-shadow: inset 0 1px 0 rgba(255,255,255,.2); }',
      '.pm-rule-card { transition: border-color .25s ease, transform .3s var(--pm-ease), box-shadow .25s ease; }',
      '.pm-rule-card:hover { border-color: rgba(38,198,218,.32); }',
      '.pm-rule-card.flash { animation: pm-flash 1.6s var(--pm-ease) both; }',
      '.pm-rule-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }',
      '.pm-rule-title { display: flex; align-items: center; gap: 8px; min-width: 0; }',
      '.pm-rule-kind { font-size: 11px; font-weight: 600; letter-spacing: .04em; color: var(--pm-cyan); background: rgba(38,198,218,.10); border: 1px solid rgba(38,198,218,.22); padding: 2px 7px; border-radius: 999px; flex: none; }',
      '.pm-rule-id { font-family: var(--pm-mono); font-size: 12px; color: var(--pm-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.pm-rule-tools { display: flex; align-items: flex-end; gap: 8px; }',
      '.pm-inline-field { display: flex; align-items: center; gap: 6px; margin-bottom: 0; }',
      '.pm-inline-field .pm-label { margin-bottom: 0; white-space: nowrap; }',
      '.pm-inline-field .pm-select { width: auto; min-width: 118px; }',
      '.pm-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; }',
      '.pm-grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px 12px; }',
      '.pm-check-row { display: flex; align-items: center; gap: 10px; margin: 2px 0 10px; flex-wrap: wrap; }',
      '.pm-switch { display: inline-flex; align-items: center; gap: 8px; border: 0; background: transparent; color: var(--pm-text); font: inherit; font-size: 12.5px; padding: 0; cursor: pointer; }',
      '.pm-switch-track { position: relative; width: 34px; height: 20px; border-radius: 999px; background: var(--pm-inset); border: 1px solid var(--pm-stroke); transition: background-color .25s ease, border-color .25s ease; flex: none; }',
      '.pm-switch-knob { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(15,23,42,.25); transition: transform .35s var(--pm-spring); }',
      '.pm-switch.on .pm-switch-track { background: linear-gradient(135deg, #26c6da, var(--pm-accent)); border-color: transparent; }',
      '.pm-switch.on .pm-switch-knob { transform: translateX(14px); }',
      '.pm-cond { margin-bottom: 10px; }',
      '.pm-cond-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }',
      '.pm-cond-head .pm-label { margin-bottom: 0; }',
      '.pm-cond-rows { display: flex; flex-direction: column; gap: 6px; }',
      '.pm-cond-row { display: grid; grid-template-columns: 118px 1fr 32px; gap: 6px; align-items: center; animation: pm-rise .3s var(--pm-ease) both; }',
      '.pm-cond-item { border: 1px solid var(--pm-stroke); border-radius: 10px; padding: 8px 10px; background: var(--pm-inset); display: flex; flex-direction: column; gap: 8px; transition: opacity .2s ease; }',
      '.pm-cond-item.off { opacity: .62; }',
      '.pm-cond-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.pm-cond-line .pm-select { width: auto; min-width: 132px; flex: 1 1 132px; height: 30px; }',
      '.pm-cond-line .pm-btn.icon { width: 28px; height: 28px; }',
      '.pm-cond-values { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.pm-token { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; padding: 3px 4px 3px 9px; border-radius: 999px; background: rgba(38,198,218,.12); border: 1px solid rgba(38,198,218,.28); color: var(--pm-text); font-family: var(--pm-mono); font-size: 11px; line-height: 1.4; }',
      '.pm-token > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; }',
      '.pm-token-x { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; border: 0; background: transparent; color: inherit; cursor: pointer; opacity: .6; padding: 0; flex: none; transition: opacity .2s ease, background-color .2s ease; }',
      '.pm-token-x:hover { opacity: 1; background: rgba(127,127,127,.22); }',
      '.pm-token.add { background: transparent; border-style: dashed; border-color: var(--pm-stroke); color: var(--pm-text-2); cursor: pointer; padding: 3px 10px; font-family: inherit; font-size: 11.5px; }',
      '.pm-token.add:hover { color: var(--pm-text); border-color: rgba(38,198,218,.45); background: rgba(38,198,218,.06); }',
      '.pm-value-picker { border: 1px solid var(--pm-stroke); border-radius: 9px; padding: 8px 10px; background: var(--pm-card); display: flex; flex-direction: column; gap: 7px; animation: pm-rise .22s var(--pm-ease) both; }',
      '.pm-value-list { display: flex; flex-direction: column; gap: 1px; max-height: 170px; overflow: auto; }',
      '.pm-value-opt { display: flex; align-items: center; gap: 7px; padding: 4px 6px; border-radius: 7px; cursor: pointer; font-size: 12px; color: var(--pm-text); }',
      '.pm-value-opt:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }',
      '.pm-value-opt input { accent-color: #26c6da; width: 13px; height: 13px; margin: 0; flex: none; }',
      '.pm-value-custom { display: flex; align-items: center; gap: 6px; }',
      '.pm-value-custom .pm-input { height: 28px; font-size: 12px; }',
      '.pm-cond-sem { font-size: 11px; color: var(--pm-text-3); line-height: 1.45; margin-top: 6px; }',
      '.pm-stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 12px; }',
      '.pm-stat { border-radius: 12px; border: 1px solid var(--pm-stroke); background: var(--pm-card); padding: 10px 12px; }',
      '.pm-stat-value { font-size: 19px; font-weight: 650; letter-spacing: -.01em; font-variant-numeric: tabular-nums; line-height: 1.2; }',
      '.pm-stat-label { font-size: 11.5px; color: var(--pm-text-3); margin-top: 2px; }',
      '.pm-stat.cyan .pm-stat-value { color: #0e9fb0; }',
      '.pm-stat.green .pm-stat-value { color: var(--dsw-alias-state-success-primary, #0f9d63); }',
      '.pm-stat.amber .pm-stat-value { color: var(--dsw-alias-state-warn-primary, #c26a08); }',
      '.pm-stat.red .pm-stat-value { color: var(--dsw-alias-state-error-primary, #d92d20); }',
      '.pm-stat.purple .pm-stat-value { color: #7c5cfc; }',
      '.pm-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }',
      '.pm-toolbar .pm-select { width: auto; max-width: 100%; }',
      '.pm-search { position: relative; flex: 1 1 180px; min-width: 150px; }',
      '.pm-search .pm-icon { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); color: var(--pm-text-3); pointer-events: none; }',
      '.pm-search .pm-input { padding-left: 30px; }',
      '.pm-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }',
      '.pm-chip { display: inline-flex; align-items: center; gap: 5px; height: 25px; padding: 0 9px; border-radius: 999px; border: 1px solid var(--pm-stroke); background: transparent; color: var(--pm-text-2); font: inherit; font-size: 11.5px; cursor: pointer; transition: background-color .2s ease, border-color .2s ease, color .2s ease; }',
      '.pm-chip:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12)); }',
      '.pm-chip.active { color: #0b7f8c; border-color: rgba(38,198,218,.45); background: rgba(38,198,218,.12); }',
      '.pm-chip-count { color: var(--pm-text-3); font-variant-numeric: tabular-nums; }',
      '.pm-section-list { display: flex; flex-direction: column; gap: 8px; }',
      '.pm-section-card { border-radius: 12px; border: 1px solid var(--pm-stroke); background: var(--pm-card); overflow: hidden; transition: border-color .25s ease, box-shadow .25s ease; }',
      '.pm-section-card:hover { border-color: rgba(38,198,218,.32); box-shadow: 0 10px 26px -22px rgba(15,23,42,.4); }',
      '.pm-section-header { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 12px; border: 0; background: transparent; color: var(--pm-text); font: inherit; text-align: left; cursor: pointer; }',
      '.pm-section-header:focus-visible { outline: 2px solid var(--pm-cyan); outline-offset: -2px; border-radius: 12px; }',
      '.pm-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--pm-text-3); }',
      '.pm-dot.kept { background: var(--dsw-alias-state-success-primary, #12b76a); }',
      '.pm-dot.added { background: var(--pm-cyan); box-shadow: 0 0 0 3px rgba(38,198,218,.18); }',
      '.pm-dot.replaced { background: var(--dsw-alias-state-warn-primary, #f59e0b); }',
      '.pm-dot.dropped { background: transparent; border: 1.5px solid var(--dsw-alias-state-error-primary, #f04438); }',
      '.pm-section-name { font-family: var(--pm-mono); font-size: 12px; font-weight: 600; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.pm-section-card.is-dropped .pm-section-name { text-decoration: line-through; text-decoration-color: rgba(217,45,32,.5); color: var(--pm-text-2); }',
      '.pm-state-badge { font-size: 10.5px; line-height: 1; padding: 3px 6px; border-radius: 999px; flex: none; }',
      '.pm-state-badge.kept { color: var(--dsw-alias-state-success-primary, #0f9d63); background: rgba(18,183,106,.10); }',
      '.pm-state-badge.added { color: #0b7f8c; background: rgba(38,198,218,.14); }',
      '.pm-state-badge.replaced { color: var(--dsw-alias-state-warn-primary, #b54708); background: rgba(245,158,11,.13); }',
      '.pm-state-badge.dropped { color: var(--dsw-alias-state-error-primary, #b42318); background: rgba(240,68,56,.10); }',
      '.pm-source-badge { font-size: 10.5px; color: var(--pm-text-2); background: var(--pm-inset); padding: 3px 7px; border-radius: 999px; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: none; }',
      '.pm-section-bytes { font-size: 11px; color: var(--pm-text-3); font-variant-numeric: tabular-nums; flex: none; }',
      '.pm-chevron { display: inline-flex; color: var(--pm-text-3); transition: transform .35s var(--pm-ease); flex: none; }',
      '.pm-chevron.open { transform: rotate(180deg); }',
      '.pm-section-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .38s var(--pm-ease); }',
      '.pm-section-body.open { grid-template-rows: 1fr; }',
      '.pm-section-body-inner { overflow: hidden; min-height: 0; }',
      '.pm-section-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 0 12px 8px; font-size: 11.5px; color: var(--pm-text-3); }',
      '.pm-meta-path { font-family: var(--pm-mono); font-size: 11px; word-break: break-all; }',
      '.pm-section-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 0 12px 8px; }',
      '.pm-section-text { margin: 0 12px 12px; padding: 10px 12px; max-height: 380px; overflow: auto; border-radius: 9px; border: 1px solid var(--pm-stroke); background: var(--pm-inset); font-family: var(--pm-mono); font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; color: var(--pm-text); }',
      '.pm-copy-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 27px; height: 27px; border-radius: 8px; border: 1px solid var(--pm-stroke); background: var(--pm-card); color: var(--pm-text-2); cursor: pointer; overflow: hidden; transition: transform .3s var(--pm-ease), color .2s ease, border-color .2s ease; }',
      '.pm-copy-btn:hover { color: var(--pm-text); border-color: rgba(38,198,218,.4); }',
      '.pm-copy-btn:active { transform: scale(.94); }',
      '.pm-copy-icons { position: relative; width: 14px; height: 14px; }',
      '.pm-copy-icon, .pm-copy-check { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; transition: opacity .25s ease, transform .35s var(--pm-spring); }',
      '.pm-copy-check { opacity: 0; transform: scale(.35); color: var(--dsw-alias-state-success-primary, #12b76a); }',
      '.pm-copy-check path { stroke-dasharray: 24; stroke-dashoffset: 24; transition: stroke-dashoffset .35s var(--pm-ease) .06s; }',
      '.pm-copy-btn.is-copied .pm-copy-icon { opacity: 0; transform: scale(.35); }',
      '.pm-copy-btn.is-copied .pm-copy-check { opacity: 1; transform: scale(1); }',
      '.pm-copy-btn.is-copied .pm-copy-check path { stroke-dashoffset: 0; }',
      '.pm-empty { text-align: center; padding: 42px 18px; border-radius: 14px; border: 1px dashed var(--pm-stroke); color: var(--pm-text-2); background: var(--pm-card); }',
      '.pm-empty-icon { width: 42px; height: 42px; margin: 0 auto 10px; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: var(--pm-cyan); background: rgba(38,198,218,.10); }',
      '.pm-empty-title { font-size: 13px; font-weight: 600; color: var(--pm-text); margin-bottom: 3px; }',
      '.pm-savebar { position: sticky; bottom: 12px; z-index: 6; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 14px; padding: 10px 14px; border-radius: 13px; border: 1px solid rgba(38,198,218,.35); background: var(--pm-card); backdrop-filter: blur(14px) saturate(1.15); -webkit-backdrop-filter: blur(14px) saturate(1.15); box-shadow: 0 16px 34px -20px rgba(15,23,42,.45); animation: pm-rise .32s var(--pm-ease) both; }',
      '.pm-savebar-text { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--pm-text-2); }',
      '.pm-savebar-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--pm-cyan); box-shadow: 0 0 0 3px rgba(38,198,218,.18); }',
      '.pm-toast { position: fixed; right: 24px; bottom: 24px; z-index: 9999; display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--pm-stroke); background: var(--pm-card); color: var(--pm-text); font-size: 12.5px; box-shadow: 0 16px 34px -18px rgba(15,23,42,.5); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); animation: pm-toast-in .42s var(--pm-spring) both; }',
      '.pm-toast.ok .pm-toast-icon { color: var(--dsw-alias-state-success-primary, #12b76a); } .pm-toast.err .pm-toast-icon { color: var(--dsw-alias-state-error-primary, #f04438); }',
      '.pm-spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-top-color: transparent; animation: pm-spin .8s linear infinite; }',
      '.pm-status-list { display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 10px; }',
      '.pm-status-item { min-width: 0; } .pm-status-item .pm-label { margin-bottom: 2px; } .pm-status-value { font-family: var(--pm-mono); font-size: 11px; word-break: break-all; color: var(--pm-text-2); }',
      '.pm-yaml { min-height: 360px; height: 46vh; max-height: 620px; resize: vertical; line-height: 1.55; tab-size: 2; }',
      '.pm-actions-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.pm-note { font-size: 12px; color: var(--pm-text-2); line-height: 1.55; margin: 0 0 10px; }',
      '.pm-footer-note { margin-top: 14px; font-size: 11.5px; color: var(--pm-text-3); text-align: center; }',
      '@keyframes pm-rise { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: translateY(0); } }',
      '@keyframes pm-flash { 0% { box-shadow: 0 0 0 0 rgba(38,198,218,.45); border-color: rgba(38,198,218,.8); } 100% { box-shadow: 0 0 0 10px rgba(38,198,218,0); } }',
      '@keyframes pm-toast-in { from { opacity: 0; transform: translateY(10px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }',
      '@keyframes pm-spin { to { transform: rotate(360deg); } }',
      '@media (max-width: 760px) { .pm-container { padding: 12px 12px 110px; } .pm-stats { grid-template-columns: repeat(2, 1fr); } .pm-grid-2, .pm-grid-3 { grid-template-columns: 1fr; } .pm-tab { font-size: 12px; } .pm-tab-count { display: none; } .pm-cond-row { grid-template-columns: 100px 1fr 32px; } }',
      '@media (prefers-reduced-motion: reduce) { .pm-root *, .pm-root *::before, .pm-root *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; } .pm-tab-indicator { transition: none; } }',
      '.pm-root ::-webkit-scrollbar { width: 8px; height: 8px; } .pm-root ::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-thumb, rgba(127,127,127,.35)); border-radius: 8px; } .pm-root ::-webkit-scrollbar-track { background: transparent; }'
    ].join('\n');

    var stylesInjected = false;
    function ensureStyles() {
      if (typeof document === 'undefined') return;
      var existing = document.getElementById('dsh-prompt-manager-style');
      if (existing) {
        if (existing.getAttribute('data-pm-v') !== '1') { existing.textContent = STYLES; existing.setAttribute('data-pm-v', '1'); }
        stylesInjected = true;
        return;
      }
      if (stylesInjected) return;
      stylesInjected = true;
      var style = document.createElement('style');
      style.id = 'dsh-prompt-manager-style';
      style.setAttribute('data-pm-v', '1');
      style.textContent = STYLES;
      document.head.appendChild(style);
    }

    // ---------- helpers ----------
    var keySeq = 0;
    function nextKey() { keySeq += 1; return 'k' + keySeq; }
    function withKeys(items) {
      return (Array.isArray(items) ? items : []).map(function (it) {
        var copy = it && typeof it === 'object' ? JSON.parse(JSON.stringify(it)) : {};
        copy.__key = copy.__key || nextKey();
        return copy;
      });
    }
    function makeDraft(raw) {
      var r = raw && typeof raw === 'object' ? raw : {};
      return {
        version: r.version || 1,
        enabled: r.enabled !== false,
        description: typeof r.description === 'string' ? r.description : '',
        blocks: withKeys(r.blocks),
        sources: withKeys(r.sources),
        rewriters: withKeys(r.rewriters)
      };
    }
    function splitList(text) {
      var out = [];
      String(text == null ? '' : text).split(/[\n,]+/).forEach(function (part) {
        var t = part.trim();
        if (t) out.push(t);
      });
      return out;
    }
    function listText(value) { return Array.isArray(value) ? value.join('\n') : (value ? String(value) : ''); }
    function formatBytes(n) {
      n = Number(n) || 0;
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
      return (n / 1024 / 1024).toFixed(2) + ' MB';
    }
    function formatTime(iso) {
      try { return new Date(iso).toLocaleTimeString(); } catch (e) { return String(iso || ''); }
    }
    function shortPlugin(name) {
      if (!name) return '';
      if (name.charAt(0) === '@' && name.indexOf('/') > 0) return name.slice(name.indexOf('/') + 1);
      return name;
    }
    function valueKey(v) {
      return typeof v + ':' + (v && typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    function coerceConditionValue(text, key) {
      var t = String(text == null ? '' : text).trim();
      if (t === '') return undefined;
      if (t.charAt(0) === '{') {
        try {
          var o = JSON.parse(t);
          if (o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === 1) return o;
        } catch (e) { /* plain value */ }
      }
      if (key === 'depth' && /^-?\d+$/.test(t)) return Number(t);
      return t;
    }
    function rowsFromCondition(cond) {
      if (!cond || typeof cond !== 'object' || Array.isArray(cond)) return [];
      return Object.keys(cond).map(function (k) {
        var spec = cond[k];
        var values = Array.isArray(spec) ? spec.slice() : [spec];
        values = values.filter(function (v) { return v !== undefined && v !== null; });
        return { key: k, enabled: true, values: values };
      });
    }
    function conditionFromRows(rows) {
      var out = {};
      var any = false;
      (rows || []).forEach(function (row) {
        if (!row || !row.enabled || !row.key || !Array.isArray(row.values) || row.values.length === 0) return;
        var seen = {};
        var vals = [];
        row.values.forEach(function (v) {
          if (v === undefined || v === null || v === '') return;
          var k = valueKey(v);
          if (seen[k]) return;
          seen[k] = 1;
          vals.push(v);
        });
        if (vals.length === 0) return;
        out[row.key] = vals.length === 1 ? vals[0] : vals;
        any = true;
      });
      return any ? out : null;
    }
    function addHintValue(map, key, value) {
      if (!map[key]) map[key] = [];
      if (value === undefined || value === null || value === '') return;
      if (typeof value === 'object') return;
      var s = String(value);
      if (map[key].indexOf(s) < 0) map[key].push(s);
    }
    function buildOptionHints(state) {
      var map = { provider: [], model: [], agentKind: ['main', 'subagent'], preset: [], role: [], workspace: [], session: [], depth: ['0', '1', '2'] };
      function addSpec(key, spec) {
        if (Array.isArray(spec)) { spec.forEach(function (x) { addSpec(key, x); }); return; }
        if (spec && typeof spec === 'object') {
          if (spec.exact !== undefined && spec.exact !== null) addHintValue(map, key, spec.exact);
          else if (typeof spec.glob === 'string') addHintValue(map, key, spec.glob);
          else if (typeof spec.prefix === 'string') addHintValue(map, key, spec.prefix + '*');
          return;
        }
        addHintValue(map, key, spec);
      }
      if (!state) return map;
      (state.captures || []).forEach(function (c) {
        var t = c && c.target ? c.target : {};
        FIELD_OPTIONS.forEach(function (k) { addHintValue(map, k, t[k]); });
      });
      var items = [];
      if (state.policy) items = items.concat(state.policy.blocks || [], state.policy.sources || [], state.policy.rewriters || []);
      items.forEach(function (item) {
        ['when', 'except'].forEach(function (ck) {
          var c = item && item[ck];
          if (c && typeof c === 'object' && !Array.isArray(c)) Object.keys(c).forEach(function (k) { addSpec(k, c[k]); });
        });
      });
      if (state.hints && Array.isArray(state.hints.presets)) state.hints.presets.forEach(function (p) { addHintValue(map, 'preset', p); });
      if (state.hints && Array.isArray(state.hints.roles)) state.hints.roles.forEach(function (r) { addHintValue(map, 'role', r); });
      return map;
    }
    function cleanRaw(draft) {
      var out = { version: 1, enabled: !!draft.enabled };
      if (draft.description) out.description = String(draft.description);
      out.blocks = [];
      (draft.blocks || []).forEach(function (b) {
        var o = { id: String(b.id || '').trim() };
        if (typeof b.inline === 'string' && (b.inline !== '' || !b.file)) o.inline = b.inline;
        else if (b.file) o.file = b.file;
        if (b.order !== undefined && b.order !== null && b.order !== '') o.order = Number(b.order);
        if (b.position) {
          var p = {};
          if (b.position.after) p.after = String(b.position.after);
          if (b.position.before) p.before = String(b.position.before);
          if (p.after || p.before) o.position = p;
        }
        if (b.interpolate === false) o.interpolate = false;
        if (b.when && typeof b.when === 'object' && Object.keys(b.when).length) o.when = b.when;
        if (b.except && typeof b.except === 'object' && Object.keys(b.except).length) o.except = b.except;
        if (b.description) o.description = String(b.description);
        out.blocks.push(o);
      });
      out.sources = [];
      (draft.sources || []).forEach(function (s) {
        var o = { id: String(s.id || '').trim() };
        var m = splitList(listText(s.match));
        if (m.length) o.match = m;
        o.action = s.action || 'drop';
        if (o.action === 'replace') {
          if (typeof s.inline === 'string' && (s.inline !== '' || !s.file)) o.inline = s.inline;
          else if (s.file) o.file = s.file;
        }
        if (s.when && typeof s.when === 'object' && Object.keys(s.when).length) o.when = s.when;
        if (s.except && typeof s.except === 'object' && Object.keys(s.except).length) o.except = s.except;
        if (s.plugin) o.plugin = String(s.plugin);
        if (s.description) o.description = String(s.description);
        out.sources.push(o);
      });
      out.rewriters = [];
      (draft.rewriters || []).forEach(function (r) {
        var o = { id: String(r.id || '').trim() };
        var secs = splitList(listText(r.sections));
        if (secs.length) o.sections = secs;
        o.action = r.action || 'keep';
        if (r.when && typeof r.when === 'object' && Object.keys(r.when).length) o.when = r.when;
        if (r.except && typeof r.except === 'object' && Object.keys(r.except).length) o.except = r.except;
        if (r.description) o.description = String(r.description);
        out.rewriters.push(o);
      });
      return out;
    }
    function findPolicy(policy, kind, id) {
      if (!policy || !id) return null;
      var list = policy[kind] || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
    function copyText(text) {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
      return new Promise(function (resolve, reject) {
        try {
          var ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          if (ok) resolve(); else reject(new Error('copy failed'));
        } catch (e) { reject(e); }
      });
    }
    async function apiGet() {
      var res = await fetch('/api/prompt-manager', { method: 'GET', headers: { accept: 'application/json' }, cache: 'no-store' });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!data) throw new Error('服务返回了无法解析的内容（HTTP ' + res.status + '）');
      if (!data.ok) throw new Error(data.error || ('请求失败（HTTP ' + res.status + '）'));
      return data;
    }
    async function apiPost(payload) {
      var res = await fetch('/api/prompt-manager', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(payload) });
      var data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!data) throw new Error('服务返回了无法解析的内容（HTTP ' + res.status + '）');
      if (!data.ok) throw new Error(data.error || ('请求失败（HTTP ' + res.status + '）'));
      return data;
    }

    // ---------- small components ----------
    function Switch(props) {
      var on = !!props.checked;
      return h('button', {
        type: 'button', className: 'pm-switch' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on,
        title: props.title || undefined,
        onClick: function () { if (props.onChange) props.onChange(!on); }
      },
        h('span', { className: 'pm-switch-track' }, h('span', { className: 'pm-switch-knob' })),
        props.label ? h('span', null, props.label) : null
      );
    }

    function CopyButton(props) {
      var a = useState(false), copied = a[0], setCopied = a[1];
      var timer = useRef(null);
      useEffect(function () { return function () { if (timer.current) clearTimeout(timer.current); }; }, []);
      function onClick() {
        copyText(String(props.text || '')).then(function () {
          setCopied(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(function () { setCopied(false); }, 1500);
        }).catch(function () {});
      }
      return h('button', {
        type: 'button', className: 'pm-copy-btn' + (copied ? ' is-copied' : ''), title: copied ? '已复制' : '复制全文',
        'aria-label': copied ? '已复制' : '复制全文', onClick: onClick
      },
        h('span', { className: 'pm-copy-icons' },
          h('span', { className: 'pm-copy-icon' }, h(Icon, { name: 'copy', size: 13 })),
          h('span', { className: 'pm-copy-check' }, h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: ICONS.check })))
        )
      );
    }

    function ConditionEditor(props) {
      var a = useState(function () { return rowsFromCondition(props.value); }), rows = a[0], setRows = a[1];
      var op = useState(-1), openIndex = op[0], setOpenIndex = op[1];
      var cs = useState(''), customText = cs[0], setCustomText = cs[1];
      var sig = JSON.stringify(props.value || null);
      var lastSig = useRef(sig);
      useEffect(function () {
        if (lastSig.current === sig) return;
        lastSig.current = sig;
        setRows(rowsFromCondition(props.value));
        setOpenIndex(-1);
      }, [sig]);
      function commit(next) {
        setRows(next);
        var cleaned = conditionFromRows(next);
        lastSig.current = JSON.stringify(cleaned || null);
        if (props.onChange) props.onChange(cleaned);
      }
      function update(index, patch) {
        commit(rows.map(function (r, i) { return i === index ? Object.assign({}, r, patch) : r; }));
      }
      function removeRow(index) {
        setOpenIndex(-1);
        commit(rows.filter(function (_, i) { return i !== index; }));
      }
      function addRow() {
        var next = rows.concat([{ key: '', enabled: true, values: [] }]);
        commit(next);
        setOpenIndex(next.length - 1);
        setCustomText('');
      }
      function addValue(index, value) {
        var row = rows[index];
        if (!row || value === undefined || value === null || value === '') return;
        var k = valueKey(value);
        if (row.values.some(function (v) { return valueKey(v) === k; })) return;
        update(index, { values: row.values.concat([value]) });
      }
      function toggleValue(index, value) {
        var row = rows[index];
        if (!row) return;
        var k = valueKey(value);
        var exists = row.values.some(function (v) { return valueKey(v) === k; });
        var nextValues = exists ? row.values.filter(function (v) { return valueKey(v) !== k; }) : row.values.concat([value]);
        update(index, { values: nextValues });
      }
      function removeValue(index, value) {
        var row = rows[index];
        if (!row) return;
        var k = valueKey(value);
        update(index, { values: row.values.filter(function (v) { return valueKey(v) !== k; }) });
      }
      function addCustom(index) {
        var row = rows[index];
        if (!row) return;
        var val = coerceConditionValue(customText, row.key);
        if (val === undefined) return;
        addValue(index, val);
        setCustomText('');
      }
      function optionList(row) {
        var base = (props.options && props.options[row.key]) ? props.options[row.key].slice() : [];
        var list = base.slice();
        row.values.forEach(function (v) {
          if (v && typeof v === 'object') return;
          var s = String(v);
          if (list.indexOf(s) < 0) list.push(s);
        });
        return list;
      }
      return h('div', { className: 'pm-cond' },
        h('div', { className: 'pm-cond-head' },
          h('span', { className: 'pm-label' }, props.label),
          h('button', { type: 'button', className: 'pm-btn sm ghost', onClick: addRow }, h(Icon, { name: 'plus', size: 12 }), '添加条件')
        ),
        rows.length === 0 ? h('div', { className: 'pm-hint' }, props.emptyHint || '不限制') : h('div', { className: 'pm-cond-rows' }, rows.map(function (row, index) {
          var open = openIndex === index;
          var opts = optionList(row);
          return h('div', { className: 'pm-cond-item' + (row.enabled ? '' : ' off'), key: index },
            h('div', { className: 'pm-cond-line' },
              h(Switch, { checked: row.enabled !== false, title: row.enabled !== false ? '已启用，点击停用' : '已停用，点击启用', onChange: function (v) { update(index, { enabled: v }); } }),
              h('select', {
                className: 'pm-select', value: row.key, 'aria-label': '条件维度',
                onChange: function (e) { update(index, { key: e.target.value, values: [] }); setOpenIndex(index); setCustomText(''); }
              },
                h('option', { value: '' }, '选择维度…'),
                FIELD_OPTIONS.map(function (f) {
                  var usedByOther = rows.some(function (r, i) { return i !== index && r && r.key === f; });
                  return h('option', { key: f, value: f, disabled: usedByOther }, FIELD_LABEL[f] || f);
                })
              ),
              h('button', { type: 'button', className: 'pm-btn icon ghost', title: '移除这个条件', 'aria-label': '移除这个条件', onClick: function () { removeRow(index); } }, h(Icon, { name: 'x', size: 13 }))
            ),
            h('div', { className: 'pm-cond-values' },
              row.values.length === 0 ? h('span', { className: 'pm-hint' }, row.key ? '还没有选择值' : '先选择维度，再选择值') :
                row.values.map(function (v) {
                  var label = (v && typeof v === 'object') ? JSON.stringify(v) : String(v);
                  return h('span', { className: 'pm-token', key: valueKey(v) },
                    h('span', { title: label }, label),
                    h('button', { type: 'button', className: 'pm-token-x', title: '移除这个值', 'aria-label': '移除这个值', onClick: function () { removeValue(index, v); } }, h(Icon, { name: 'x', size: 10 }))
                  );
                }),
              row.key ? h('button', { type: 'button', className: 'pm-token add', onClick: function () { setOpenIndex(open ? -1 : index); setCustomText(''); } }, open ? '收起' : '选择值') : null
            ),
            open && row.key ? h('div', { className: 'pm-value-picker' },
              opts.length === 0 ? h('div', { className: 'pm-hint' }, '暂无候选值，可在下方自定义添加') :
                h('div', { className: 'pm-value-list' }, opts.map(function (opt) {
                  var val = coerceConditionValue(opt, row.key);
                  var checked = row.values.some(function (v) { return valueKey(v) === valueKey(val); });
                  return h('label', { className: 'pm-value-opt', key: opt },
                    h('input', { type: 'checkbox', checked: checked, onChange: function () { toggleValue(index, val); } }),
                    h('span', { className: 'pm-mono' }, opt)
                  );
                })),
              h('div', { className: 'pm-value-custom' },
                h('input', {
                  className: 'pm-input', value: customText, placeholder: '自定义值（支持 * 通配，如 deepseek*）',
                  onChange: function (e) { setCustomText(e.target.value); },
                  onKeyDown: function (e) { if (e.key === 'Enter') { e.preventDefault(); addCustom(index); } }
                }),
                h('button', { type: 'button', className: 'pm-btn sm', onClick: function () { addCustom(index); } }, '添加')
              )
            ) : null
          );
        })),
        h('div', { className: 'pm-cond-sem' }, props.hintText || '多个条件同时满足才命中；同一个条件可多选，多选值为「或」关系。')
      );
    }

    function SourceCard(props) {
      var item = props.item;
      function set(patch) { props.onChange(Object.assign({}, item, patch)); }
      var normalized = findPolicy(props.policy, 'sources', item.id);
      var isFile = !!item.file && typeof item.inline !== 'string';
      var content = typeof item.inline === 'string' ? item.inline : (isFile && normalized ? normalized.text : '');
      var action = item.action || 'drop';
      return h('div', { className: 'pm-card pm-rule-card' + (props.flash ? ' flash' : '') },
        h('div', { className: 'pm-rule-head' },
          h('div', { className: 'pm-rule-title' }, h('span', { className: 'pm-rule-kind' }, '来源规则'), h('span', { className: 'pm-rule-id' }, item.id || '(未命名)')),
          h('div', { className: 'pm-rule-tools' },
            h('div', { className: 'pm-inline-field' },
              h('span', { className: 'pm-label' }, '动作'),
              h('select', { className: 'pm-select', value: action, onChange: function (e) { set({ action: e.target.value }); } },
                h('option', { value: 'drop' }, '丢弃 drop'),
                h('option', { value: 'keep' }, '保留 keep'),
                h('option', { value: 'replace' }, '替换 replace')
              )
            ),
            h('button', { type: 'button', className: 'pm-btn icon danger', title: '删除规则', 'aria-label': '删除规则', onClick: props.onRemove }, h(Icon, { name: 'trash', size: 15 }))
          )
        ),
        h('div', { className: 'pm-grid-2' },
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '规则 ID'), h('input', { className: 'pm-input pm-mono', value: item.id || '', placeholder: '如 purge-deepseek-keep', onChange: function (e) { set({ id: e.target.value }); } })),
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '说明（可选）'), h('input', { className: 'pm-input', value: item.description || '', placeholder: '这条规则的用途', onChange: function (e) { set({ description: e.target.value }); } }))
        ),
        h('div', { className: 'pm-field' },
          h('label', { className: 'pm-label' }, '匹配段落名（glob，每行一个）'),
          h('textarea', { className: 'pm-textarea pm-mono', rows: 2, value: listText(item.match), placeholder: '如 persona-*\ntool:cron', onChange: function (e) { set({ match: splitList(e.target.value) }); } })
        ),
        action === 'replace' ? h('div', { className: 'pm-field' },
          h('label', { className: 'pm-label' }, isFile ? '替换文本（当前来自文件 ' + item.file + '，编辑后改为内联）' : '替换文本'),
          h('textarea', { className: 'pm-textarea', rows: 4, value: content, placeholder: '替换后的提示词文本…', onChange: function (e) { set({ inline: e.target.value, file: undefined }); } })
        ) : null,
        h(ConditionEditor, { label: 'when（命中条件）', value: item.when, options: props.hints, hintText: '启用的条件同时满足才命中；同一个条件里选多个值为「或」关系。', onChange: function (w) { set({ when: w }); } }),
        h(ConditionEditor, { label: 'except（例外条件）', value: item.except, options: props.hints, hintText: '启用的条件同时满足时排除；同一个条件里选多个值为「或」关系。', onChange: function (x) { set({ except: x }); } })
      );
    }

    function BlockCard(props) {
      var item = props.item;
      function set(patch) { props.onChange(Object.assign({}, item, patch)); }
      var normalized = findPolicy(props.policy, 'blocks', item.id);
      var isFile = !!item.file && typeof item.inline !== 'string';
      var text = typeof item.inline === 'string' ? item.inline : (isFile && normalized ? normalized.text : '');
      var pos = item.position || {};
      var posMode = pos.after ? 'after' : pos.before ? 'before' : '';
      var anchor = pos.after || pos.before || '';
      function setPos(mode, value) {
        var v = String(value || '').trim();
        if (!mode || !v) { set({ position: undefined }); return; }
        var p = {}; p[mode] = v; set({ position: p });
      }
      return h('div', { className: 'pm-card pm-rule-card' + (props.flash ? ' flash' : '') },
        h('div', { className: 'pm-rule-head' },
          h('div', { className: 'pm-rule-title' }, h('span', { className: 'pm-rule-kind' }, '注入块'), h('span', { className: 'pm-rule-id' }, item.id ? 'pm:' + item.id : '(未命名)')),
          h('button', { type: 'button', className: 'pm-btn icon danger', title: '删除注入块', 'aria-label': '删除注入块', onClick: props.onRemove }, h(Icon, { name: 'trash', size: 15 }))
        ),
        h('div', { className: 'pm-grid-2' },
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '块 ID（段名 pm:<id>）'), h('input', { className: 'pm-input pm-mono', value: item.id || '', placeholder: '如 yuyu-persona', onChange: function (e) { set({ id: e.target.value }); } })),
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '排序 order（默认 9500）'), h('input', { className: 'pm-input', type: 'number', value: item.order !== undefined && item.order !== null ? String(item.order) : '', placeholder: '9500', onChange: function (e) { set({ order: e.target.value === '' ? undefined : Number(e.target.value) }); } }))
        ),
        h('div', { className: 'pm-grid-2' },
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '锚点位置'),
            h('select', { className: 'pm-select', value: posMode, onChange: function (e) { setPos(e.target.value, anchor); } },
              h('option', { value: '' }, '默认（按 order 排序）'),
              h('option', { value: 'after' }, '插在某段之后 after'),
              h('option', { value: 'before' }, '插在某段之前 before')
            )),
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '锚点段名'), h('input', { className: 'pm-input pm-mono', value: anchor, disabled: !posMode, placeholder: posMode ? '如 dsh-default-prompt:base' : '先选择 after / before', onChange: function (e) { setPos(posMode, e.target.value); } }))
        ),
        h('div', { className: 'pm-field' },
          h('label', { className: 'pm-label' }, isFile ? '注入文本（当前来自文件 ' + item.file + '，编辑后转为内联）' : '注入文本'),
          h('textarea', { className: 'pm-textarea', rows: 6, value: text, placeholder: '这段提示词会作为独立段落注入，可使用变量占位。', onChange: function (e) { set({ inline: e.target.value, file: undefined }); } })
        ),
        h('div', { className: 'pm-check-row' },
          h(Switch, { checked: item.interpolate !== false, label: '变量插值 interpolate', onChange: function (v) { set({ interpolate: v ? undefined : false }); } }),
          h('div', { style: { flex: '1 1 180px' } }, h('input', { className: 'pm-input', value: item.description || '', placeholder: '说明（可选）', onChange: function (e) { set({ description: e.target.value }); } }))
        ),
        h(ConditionEditor, { label: 'when（命中条件）', value: item.when, options: props.hints, hintText: '启用的条件同时满足才命中；同一个条件里选多个值为「或」关系。', onChange: function (w) { set({ when: w }); } }),
        h(ConditionEditor, { label: 'except（例外条件）', value: item.except, options: props.hints, hintText: '启用的条件同时满足时排除；同一个条件里选多个值为「或」关系。', onChange: function (x) { set({ except: x }); } })
      );
    }

    function RewriterCard(props) {
      var item = props.item;
      function set(patch) { props.onChange(Object.assign({}, item, patch)); }
      return h('div', { className: 'pm-card pm-rule-card' + (props.flash ? ' flash' : '') },
        h('div', { className: 'pm-rule-head' },
          h('div', { className: 'pm-rule-title' }, h('span', { className: 'pm-rule-kind' }, '改写器'), h('span', { className: 'pm-rule-id' }, item.id || '(未命名)')),
          h('div', { className: 'pm-rule-tools' },
            h('div', { className: 'pm-inline-field' },
              h('span', { className: 'pm-label' }, '动作'),
              h('select', { className: 'pm-select', value: item.action || 'keep', onChange: function (e) { set({ action: e.target.value }); } },
                h('option', { value: 'keep' }, '保留改写结果 keep'),
                h('option', { value: 'cancel' }, '取消改写 cancel')
              )
            ),
            h('button', { type: 'button', className: 'pm-btn icon danger', title: '删除改写器', 'aria-label': '删除改写器', onClick: props.onRemove }, h(Icon, { name: 'trash', size: 15 }))
          )
        ),
        h('div', { className: 'pm-grid-2' },
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '改写器 ID（匹配 dsh-purge 等 guard 的 id）'), h('input', { className: 'pm-input pm-mono', value: item.id || '', placeholder: '如 dsh-purge', onChange: function (e) { set({ id: e.target.value }); } })),
          h('div', { className: 'pm-field' }, h('label', { className: 'pm-label' }, '说明（可选）'), h('input', { className: 'pm-input', value: item.description || '', placeholder: '这条改写规则的用途', onChange: function (e) { set({ description: e.target.value }); } }))
        ),
        h('div', { className: 'pm-field' },
          h('label', { className: 'pm-label' }, '涉及段落名（glob，每行一个）'),
          h('textarea', { className: 'pm-textarea pm-mono', rows: 2, value: listText(item.sections), placeholder: '如 dsh-purge*\ndshpg-*', onChange: function (e) { set({ sections: splitList(e.target.value) }); } })
        ),
        h(ConditionEditor, { label: 'when（命中条件）', value: item.when, options: props.hints, hintText: '启用的条件同时满足才命中；同一个条件里选多个值为「或」关系。', onChange: function (w) { set({ when: w }); } }),
        h(ConditionEditor, { label: 'except（例外条件）', value: item.except, options: props.hints, hintText: '启用的条件同时满足时排除；同一个条件里选多个值为「或」关系。', onChange: function (x) { set({ except: x }); } })
      );
    }

    // ---------- shared bits ----------
    function EmptyState(props) {
      return h('div', { className: 'pm-empty' },
        h('div', { className: 'pm-empty-icon' }, h(Icon, { name: props.icon || 'file', size: 20 })),
        h('div', { className: 'pm-empty-title' }, props.title),
        props.hint ? h('div', { className: 'pm-hint' }, props.hint) : null,
        props.action || null
      );
    }

    function Banner(props) {
      return h('div', { className: 'pm-banner ' + (props.tone || '') },
        h('span', { style: { marginTop: 1 } }, h(Icon, { name: props.tone === 'warn' ? 'shield' : 'alert', size: 15 })),
        h('div', { className: 'pm-banner-text' }, props.text),
        props.onClose ? h('button', { type: 'button', className: 'pm-btn icon ghost', title: '关闭', 'aria-label': '关闭提示', onClick: props.onClose }, h(Icon, { name: 'x', size: 13 })) : null
      );
    }

    function Stat(props) {
      return h('div', { className: 'pm-stat ' + (props.tone || '') },
        h('div', { className: 'pm-stat-value' }, props.value),
        h('div', { className: 'pm-stat-label' }, props.label)
      );
    }

    function captureLabel(c) {
      var t = c && c.target ? c.target : {};
      var parts = [];
      if (t.provider) parts.push(t.provider);
      if (t.model) parts.push(t.model);
      if (t.agentKind) parts.push(t.agentKind);
      if (t.preset) parts.push(t.preset);
      var when = c && c.at ? formatTime(c.at) : '';
      return (parts.join(' · ') || 'unknown') + (when ? '  ·  ' + when : '');
    }

    function captureKey(c) {
      if (c && c.key) return c.key;
      var t = c && c.target ? c.target : {};
      return [t.provider || '', t.model || '', t.agentKind || '', t.preset || '', t.workspace || '', t.session || '', t.depth == null ? '' : t.depth].join('|');
    }

    // ---------- capture tab ----------
    function CapturePanel(props) {
      var captures = props.captures || [];
      if (captures.length === 0) {
        return h(EmptyState, { icon: 'search', title: '还没有捕获记录', hint: '发送一条消息后，下一次系统提示词装配会自动抓取注入文本与来源，随后在这里出现。' });
      }
      var active = null;
      for (var i = 0; i < captures.length; i++) if (captures[i].id === props.activeId) { active = captures[i]; break; }
      if (!active) active = captures[0];
      return h('div', { className: 'pm-panel' },
        h('div', { className: 'pm-toolbar' },
          h('span', { className: 'pm-label', style: { marginBottom: 0, whiteSpace: 'nowrap' } }, '捕获目标'),
          h('select', { className: 'pm-select', value: active.id, onChange: function (e) { props.onSelect(e.target.value); } },
            captures.map(function (c) { return h('option', { key: c.id, value: c.id }, captureLabel(c)); })
          )
        ),
        h(CaptureDetail, {
          key: captureKey(active),
          capture: active,
          onDropSection: props.onDropSection,
          onEditBlock: props.onEditBlock,
          onShowRule: props.onShowRule
        })
      );
    }

    function CaptureDetail(props) {
      var capture = props.capture;
      var a = useState(''), search = a[0], setSearch = a[1];
      var b = useState('all'), stateFilter = b[0], setStateFilter = b[1];
      var c = useState(''), pluginFilter = c[0], setPluginFilter = c[1];
      var d = useState({}), expanded = d[0], setExpanded = d[1];

      var counts = capture.counts || {};
      var entries = capture.entries || [];
      var groups = useMemo(function () {
        var map = {};
        entries.forEach(function (e) {
          var plugin = e.source && e.source.plugin ? e.source.plugin : '__unknown';
          if (!map[plugin]) map[plugin] = { plugin: plugin, count: 0, bytes: 0 };
          map[plugin].count += 1;
          map[plugin].bytes += Number(e.bytes) || 0;
        });
        return Object.keys(map).map(function (k) { return map[k]; }).sort(function (x, y) { return y.bytes - x.bytes; });
      }, [entries]);

      var q = search.trim().toLowerCase();
      var visible = entries.filter(function (e) {
        if (stateFilter !== 'all' && e.state !== stateFilter) return false;
        if (pluginFilter === '__unknown') {
          if (e.source && e.source.plugin) return false;
        } else if (pluginFilter) {
          if (!e.source || e.source.plugin !== pluginFilter) return false;
        }
        if (q && String(e.name).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });

      function toggle(name) {
        setExpanded(function (prev) {
          var next = Object.assign({}, prev);
          next[name] = !prev[name];
          return next;
        });
      }

      return h('div', null,
        h('div', { className: 'pm-stats' },
          h(Stat, { label: '输出段落', value: String(counts.sectionsOut != null ? counts.sectionsOut : entries.length), tone: 'cyan' }),
          h(Stat, { label: '注入字节', value: formatBytes(capture.totalBytes), tone: '' }),
          h(Stat, { label: '保留', value: String(entries.filter(function (e) { return e.state === 'kept'; }).length), tone: 'green' }),
          h(Stat, { label: '新增 / 替换', value: String((counts.added || 0)) + ' / ' + String((counts.replaced || 0)), tone: 'purple' }),
          h(Stat, { label: '丢弃', value: String((counts.dropped || 0)), tone: 'red' })
        ),
        h('div', { className: 'pm-hint', style: { marginBottom: 8 } }, '抓取于 ' + (capture.at || '') + ' · revision ' + (capture.revision != null ? capture.revision : '–') + ' · base ' + (capture.base || 'final')),
        h('div', { className: 'pm-toolbar' },
          h('div', { className: 'pm-search' },
            h(Icon, { name: 'search', size: 14 }),
            h('input', { className: 'pm-input', value: search, placeholder: '搜索段落名…', 'aria-label': '搜索段落名', onChange: function (e) { setSearch(e.target.value); } })
          ),
          h('select', { className: 'pm-select', value: stateFilter, 'aria-label': '按状态筛选', onChange: function (e) { setStateFilter(e.target.value); } },
            FILTERS.map(function (f) { return h('option', { key: f.id, value: f.id }, f.label + '（' + (f.id === 'all' ? entries.length : entries.filter(function (e) { return e.state === f.id; }).length) + '）'); })
          )
        ),
        h('div', { className: 'pm-chips' },
          h('button', { type: 'button', className: 'pm-chip' + (pluginFilter === '' ? ' active' : ''), onClick: function () { setPluginFilter(''); } }, '全部来源', h('span', { className: 'pm-chip-count' }, String(entries.length))),
          groups.map(function (g) {
            var label = g.plugin === '__unknown' ? '未识别来源' : shortPlugin(g.plugin);
            return h('button', { key: g.plugin, type: 'button', title: g.plugin === '__unknown' ? '没有归属信息的段落' : g.plugin, className: 'pm-chip' + (pluginFilter === g.plugin ? ' active' : ''), onClick: function () { setPluginFilter(pluginFilter === g.plugin ? '' : g.plugin); } },
              h('span', null, label),
              h('span', { className: 'pm-chip-count' }, String(g.count) + ' · ' + formatBytes(g.bytes))
            );
          })
        ),
        visible.length === 0 ? h('div', { className: 'pm-empty' }, h('div', { className: 'pm-empty-title' }, '没有匹配的段落'), h('div', { className: 'pm-hint' }, '调整搜索或筛选条件试试。')) :
          h('div', { className: 'pm-section-list' }, visible.map(function (e, index) {
            var open = !!expanded[e.name];
            var src = e.source || {};
            var provText = src.plugin ? '来源：' + src.plugin : '来源：未识别';
            if (src.confidence) provText += ' · ' + (CONF_LABEL[src.confidence] || src.confidence);
            if (src.file) provText += ' · ' + src.file + (src.line ? ':' + src.line : '');
            var isOwn = String(e.name || '').indexOf('pm:') === 0;
            return h('div', { className: 'pm-section-card pm-rise' + (e.state === 'dropped' ? ' is-dropped' : ''), key: e.name, style: { animationDelay: Math.min(index, 12) * 18 + 'ms' } },
              h('button', { type: 'button', className: 'pm-section-header', 'aria-expanded': open, onClick: function () { toggle(e.name); } },
                h('span', { className: 'pm-dot ' + e.state }),
                h('span', { className: 'pm-section-name', title: e.name }, e.name),
                h('span', { className: 'pm-state-badge ' + e.state }, STATE_LABEL[e.state] || e.state),
                src.plugin ? h('span', { className: 'pm-source-badge', title: (src.plugin || '') + (src.confidence ? ' [' + (CONF_LABEL[src.confidence] || src.confidence) + ']' : '') }, shortPlugin(src.plugin)) : null,
                h('span', { className: 'pm-section-bytes' }, formatBytes(e.bytes)),
                h('span', { className: 'pm-chevron' + (open ? ' open' : '') }, h(Icon, { name: 'chevron', size: 14 }))
              ),
              h('div', { className: 'pm-section-body' + (open ? ' open' : '') },
                h('div', { className: 'pm-section-body-inner' },
                  h('div', { className: 'pm-section-meta' },
                    h('span', { className: 'pm-meta-path' }, provText),
                    e.rule ? h('span', null, '规则：' + e.rule) : null
                  ),
                  h('div', { className: 'pm-section-actions' },
                    h(CopyButton, { text: e.text || '' }),
                    isOwn ? h('button', { type: 'button', className: 'pm-btn sm', onClick: function () { props.onEditBlock(String(e.name).slice(3)); } }, h(Icon, { name: 'edit', size: 12 }), '编辑注入块') : null,
                    !isOwn && e.state !== 'dropped' ? h('button', { type: 'button', className: 'pm-btn sm', onClick: function () { props.onDropSection(e); } }, h(Icon, { name: 'plus', size: 12 }), '丢弃此段') : null,
                    e.rule ? h('button', { type: 'button', className: 'pm-btn sm ghost', onClick: function () { props.onShowRule(e.rule); } }, '查看规则') : null
                  ),
                  h('pre', { className: 'pm-section-text' }, (typeof e.text === 'string' && e.text !== '') ? e.text : (e.bytes === 0 ? '（空文本）' : '（正文未捕获）'))
                )
              )
            );
          }))
      );
    }

    // ---------- rule panels ----------
    function SourcesPanel(props) {
      var list = props.draft.sources || [];
      return h('div', { className: 'pm-panel' },
        h('div', { className: 'pm-section-head' },
          h('div', null,
            h('div', { className: 'pm-section-title' }, '来源规则'),
            h('div', { className: 'pm-hint' }, '按段落名 glob 匹配注入来源，按顺序执行，先命中先生效。')
          ),
          h('button', { type: 'button', className: 'pm-btn primary', onClick: props.onAdd }, h(Icon, { name: 'plus', size: 14 }), '新建规则')
        ),
        list.length === 0 ? h(EmptyState, { icon: 'shield', title: '还没有来源规则', hint: '可以在「捕获」页对某一段一键创建丢弃规则，或点这里新建。' }) :
          list.map(function (item, index) {
            return h(SourceCard, {
              key: item.__key || index, item: item, policy: props.policy, hints: props.hints, flash: props.flashId === item.id,
              onChange: function (next) { props.onChange(index, next); },
              onRemove: function () { props.onRemove(index); }
            });
          })
      );
    }

    function BlocksPanel(props) {
      var list = props.draft.blocks || [];
      return h('div', { className: 'pm-panel' },
        h('div', { className: 'pm-section-head' },
          h('div', null,
            h('div', { className: 'pm-section-title' }, '注入块'),
            h('div', { className: 'pm-hint' }, '注入块是 prompt-manager 自己的段落（段名 pm:<id>），装配后按 order 与锚点插入。')
          ),
          h('button', { type: 'button', className: 'pm-btn primary', onClick: props.onAdd }, h(Icon, { name: 'plus', size: 14 }), '新建注入块')
        ),
        list.length === 0 ? h(EmptyState, { icon: 'sparkles', title: '还没有注入块', hint: '例如给人设写一段只对主 agent 生效的提示词。' }) :
          list.map(function (item, index) {
            return h(BlockCard, {
              key: item.__key || index, item: item, policy: props.policy, hints: props.hints, flash: props.flashId === ('block:' + item.id),
              onChange: function (next) { props.onChange(index, next); },
              onRemove: function () { props.onRemove(index); }
            });
          })
      );
    }

    function RewritersPanel(props) {
      var list = props.draft.rewriters || [];
      return h('div', { className: 'pm-panel' },
        h('div', { className: 'pm-section-head' },
          h('div', null,
            h('div', { className: 'pm-section-title' }, '改写器'),
            h('div', { className: 'pm-hint' }, '对其他插件（如 dsh-purge）的改写器做 keep / cancel；cancel 会恢复改写前的原始段落。')
          ),
          h('button', { type: 'button', className: 'pm-btn primary', onClick: props.onAdd }, h(Icon, { name: 'plus', size: 14 }), '新建改写器')
        ),
        list.length === 0 ? h(EmptyState, { icon: 'edit', title: '还没有改写器规则', hint: '需要让某个 provider 取消 dsh-purge 的改写时，在这里添加。' }) :
          list.map(function (item, index) {
            return h(RewriterCard, {
              key: item.__key || index, item: item, policy: props.policy, hints: props.hints, flash: props.flashId === item.id,
              onChange: function (next) { props.onChange(index, next); },
              onRemove: function () { props.onRemove(index); }
            });
          })
      );
    }

    function YamlPanel(props) {
      var status = props.state.status || {};
      var paths = props.state.paths || {};
      return h('div', { className: 'pm-panel' },
        h('div', { className: 'pm-card' },
          h('div', { className: 'pm-check-row', style: { marginBottom: 12, justifyContent: 'space-between' } },
            h('div', null,
              h('div', { className: 'pm-section-title' }, '全局设置'),
              h('div', { className: 'pm-hint' }, 'enabled 关闭后不再应用任何注入、丢弃与改写规则。')
            ),
            h(Switch, { checked: props.draft.enabled !== false, label: props.draft.enabled !== false ? '已启用' : '已停用', onChange: props.onToggleEnabled })
          ),
          h('div', { className: 'pm-status-list' },
            h('div', { className: 'pm-status-item' }, h('div', { className: 'pm-label' }, '配置文件'), h('div', { className: 'pm-status-value' }, paths.configPath || '–')),
            h('div', { className: 'pm-status-item' }, h('div', { className: 'pm-label' }, '追踪文件'), h('div', { className: 'pm-status-value' }, paths.traceFile || '–')),
            h('div', { className: 'pm-status-item' }, h('div', { className: 'pm-label' }, '捕获存储'), h('div', { className: 'pm-status-value' }, paths.captureFile || '–'))
          ),
          h('div', { className: 'pm-hint' }, 'revision ' + (status.revision != null ? status.revision : '–') + ' · 最近装配：' + (status.lastTrace && status.lastTrace.at ? status.lastTrace.at + ' · ' + (status.lastTrace.target ? [status.lastTrace.target.provider, status.lastTrace.target.model, status.lastTrace.target.agentKind].filter(Boolean).join(' / ') : '') : '（暂无）'))
        ),
        h('div', { className: 'pm-card' },
          h('div', { className: 'pm-section-head', style: { marginTop: 0 } },
            h('div', null,
              h('div', { className: 'pm-section-title' }, '原始配置（YAML）'),
              h('div', { className: 'pm-hint' }, '直接编辑并在保存时校验 + 热重载；保存会覆盖其他页签中未保存的表单改动。')
            ),
            h('button', { type: 'button', className: 'pm-btn', onClick: props.onReload, disabled: props.saving }, h(Icon, { name: 'refresh', size: 14 }), '从磁盘重新加载')
          ),
          h('textarea', {
            className: 'pm-textarea pm-mono pm-yaml', spellCheck: false, value: props.yamlDraft,
            'aria-label': '原始 YAML 配置', onChange: props.onYamlChange
          }),
          h('div', { className: 'pm-actions-row', style: { marginTop: 10, justifyContent: 'space-between' } },
            h('span', { className: 'pm-hint' }, props.yamlDirty ? '有未保存的 YAML 更改' : '与磁盘一致'),
            h('button', { type: 'button', className: 'pm-btn primary', onClick: props.onSaveYaml, disabled: props.saving || !props.yamlDirty },
              props.saving ? h('span', { className: 'pm-spinner' }) : h(Icon, { name: props.justSaved ? 'check' : 'save', size: 14 }),
              props.saving ? '保存中…' : (props.justSaved ? '已保存' : '保存 YAML')
            )
          )
        )
      );
    }

    // ---------- main view ----------
    var TABS = [
      { id: 'capture', label: '捕获', icon: 'search' },
      { id: 'sources', label: '来源', icon: 'shield' },
      { id: 'blocks', label: '注入块', icon: 'sparkles' },
      { id: 'rewriters', label: '改写器', icon: 'edit' },
      { id: 'config', label: '配置', icon: 'file' }
    ];

    function uniqueId(base, list) {
      var name = base;
      var n = 2;
      while ((list || []).some(function (x) { return x && x.id === name; })) { name = base + '-' + n; n += 1; }
      return name;
    }

    function PromptManagerView() {
      ensureStyles();
      var st = useState(null), state = st[0], setState = st[1];
      var ld = useState(true), loading = ld[0], setLoading = ld[1];
      var er = useState(''), error = er[0], setError = er[1];
      var tb = useState('capture'), tab = tb[0], setTab = tb[1];
      var dr = useState(null), draft = dr[0], setDraft = dr[1];
      var dt = useState(false), dirty = dt[0], setDirty = dt[1];
      var yd = useState(''), yamlDraft = yd[0], setYamlDraft = yd[1];
      var ydt = useState(false), yamlDirty = ydt[0], setYamlDirty = ydt[1];
      var sv = useState(false), saving = sv[0], setSaving = sv[1];
      var jsv = useState(false), justSaved = jsv[0], setJustSaved = jsv[1];
      var ts = useState(null), toast = ts[0], setToast = ts[1];
      var ac = useState(''), activeCaptureId = ac[0], setActiveCaptureId = ac[1];
      var fl = useState(''), flashId = fl[0], setFlashId = fl[1];

      var dirtyRef = useRef(false);
      var yamlDirtyRef = useRef(false);
      var rawSigRef = useRef('');
      var yamlSigRef = useRef('');
      var toastTimer = useRef(null);
      var flashTimer = useRef(null);
      var savedTimer = useRef(null);

      var applyState = useCallback(function (data, resetDrafts) {
        setState(data);
        var rawSig = JSON.stringify(data.raw == null ? null : data.raw);
        if (resetDrafts || (!dirtyRef.current && rawSig !== rawSigRef.current)) {
          setDraft(makeDraft(data.raw));
          setDirty(false);
          dirtyRef.current = false;
          rawSigRef.current = rawSig;
        }
        var yamlText = data.rawText || '';
        if (resetDrafts || (!yamlDirtyRef.current && yamlText !== yamlSigRef.current)) {
          setYamlDraft(yamlText);
          setYamlDirty(false);
          yamlDirtyRef.current = false;
          yamlSigRef.current = yamlText;
        }
        if (data.rawError) setError('配置加载错误：' + data.rawError);
      }, []);

      useEffect(function () {
        var alive = true;
        setLoading(true);
        apiGet().then(function (data) {
          if (!alive) return;
          applyState(data, true);
          setError(data.rawError ? ('配置加载错误：' + data.rawError) : '');
        }).catch(function (e) {
          if (alive) setError(String(e && e.message ? e.message : e));
        }).then(function () { if (alive) setLoading(false); });
        return function () {
          alive = false;
          if (toastTimer.current) clearTimeout(toastTimer.current);
          if (flashTimer.current) clearTimeout(flashTimer.current);
          if (savedTimer.current) clearTimeout(savedTimer.current);
        };
      }, [applyState]);

      useEffect(function () {
        var id = setInterval(function () {
          if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
          apiGet().then(function (data) { applyState(data, false); }).catch(function () {});
        }, 8000);
        return function () { clearInterval(id); };
      }, [applyState]);

      useEffect(function () {
        function onBeforeUnload(e) {
          if (dirtyRef.current || yamlDirtyRef.current) { e.preventDefault(); e.returnValue = ''; }
        }
        window.addEventListener('beforeunload', onBeforeUnload);
        return function () { window.removeEventListener('beforeunload', onBeforeUnload); };
      }, []);

      var captures = state && Array.isArray(state.captures) ? state.captures : [];
      useEffect(function () {
        if (captures.length === 0) return;
        var found = false;
        for (var i = 0; i < captures.length; i++) if (captures[i].id === activeCaptureId) { found = true; break; }
        if (!found) setActiveCaptureId(captures[0].id);
      }, [state && state.captures, activeCaptureId]);

      function showToast(message, tone) {
        setToast({ message: message, tone: tone || 'ok' });
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(function () { setToast(null); }, 2400);
      }

      function flash(key) {
        setFlashId(key);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(function () { setFlashId(''); }, 1700);
      }

      function refresh(showLoader) {
        if (showLoader) setLoading(true);
        apiGet().then(function (data) {
          applyState(data, false);
          if (showLoader) setError(data.rawError ? ('配置加载错误：' + data.rawError) : '');
        }).catch(function (e) {
          if (showLoader) setError(String(e && e.message ? e.message : e));
        }).then(function () { if (showLoader) setLoading(false); });
      }

      function updateDraft(next) {
        setDraft(next);
        setDirty(true);
        dirtyRef.current = true;
      }

      function toggleEnabled(v) {
        if (!draft) return;
        updateDraft(Object.assign({}, draft, { enabled: !!v }));
      }

      function onYamlChange(e) {
        setYamlDraft(e.target.value);
        setYamlDirty(true);
        yamlDirtyRef.current = true;
      }

      function updateItem(kind, index, next) {
        if (!draft) return;
        var arr = (draft[kind] || []).slice();
        arr[index] = next;
        var patch = {};
        patch[kind] = arr;
        updateDraft(Object.assign({}, draft, patch));
      }

      function removeItem(kind, index) {
        if (!draft) return;
        var arr = (draft[kind] || []).filter(function (_, i) { return i !== index; });
        var patch = {};
        patch[kind] = arr;
        updateDraft(Object.assign({}, draft, patch));
      }

      function addSource() {
        if (!draft) return;
        var item = { __key: nextKey(), id: uniqueId('rule', draft.sources || []), match: [], action: 'drop' };
        updateDraft(Object.assign({}, draft, { sources: (draft.sources || []).concat([item]) }));
        flash(item.id);
      }

      function addBlock() {
        if (!draft) return;
        var item = { __key: nextKey(), id: uniqueId('block', draft.blocks || []), inline: '', order: 9500 };
        updateDraft(Object.assign({}, draft, { blocks: (draft.blocks || []).concat([item]) }));
        flash('block:' + item.id);
      }

      function addRewriter() {
        if (!draft) return;
        var item = { __key: nextKey(), id: uniqueId('rewriter', draft.rewriters || []), sections: [], action: 'keep' };
        updateDraft(Object.assign({}, draft, { rewriters: (draft.rewriters || []).concat([item]) }));
        flash(item.id);
      }

      function handleDropSection(entry) {
        if (!draft) return;
        var base = ('drop-' + String(entry.name || 'section')).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'drop-section';
        var id = uniqueId(base, draft.sources || []);
        var rule = {
          __key: nextKey(), id: id, match: [entry.name], action: 'drop',
          plugin: entry.source && entry.source.plugin ? entry.source.plugin : '',
          description: '从捕获新建：丢弃 ' + entry.name
        };
        updateDraft(Object.assign({}, draft, { sources: (draft.sources || []).concat([rule]) }));
        setTab('sources');
        flash(id);
        showToast('已把规则加入草稿，保存后生效', 'ok');
      }

      function handleEditBlock(blockId) {
        setTab('blocks');
        flash('block:' + blockId);
      }

      function handleShowRule(ruleId) {
        if (!ruleId) return;
        setTab('sources');
        flash(ruleId);
      }

      function discardDrafts() {
        if (!state) return;
        setDraft(makeDraft(state.raw));
        setDirty(false);
        dirtyRef.current = false;
        rawSigRef.current = JSON.stringify(state.raw == null ? null : state.raw);
        setYamlDraft(state.rawText || '');
        setYamlDirty(false);
        yamlDirtyRef.current = false;
        yamlSigRef.current = state.rawText || '';
        setError(state.rawError ? ('配置加载错误：' + state.rawError) : '');
        showToast('已放弃未保存的更改', 'ok');
      }

      function markSaved() {
        setJustSaved(true);
        if (savedTimer.current) clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(function () { setJustSaved(false); }, 1600);
      }

      function saveDraft() {
        if (!draft || saving) return;
        setSaving(true);
        setError('');
        apiPost({ action: 'saveConfig', raw: cleanRaw(draft) }).then(function (data) {
          dirtyRef.current = false;
          yamlDirtyRef.current = false;
          applyState(data, true);
          markSaved();
          showToast('已保存并热生效', 'ok');
        }).catch(function (e) {
          setError(String(e && e.message ? e.message : e));
          showToast('保存失败', 'err');
        }).then(function () { setSaving(false); });
      }

      function saveYaml() {
        if (saving) return;
        setSaving(true);
        setError('');
        apiPost({ action: 'saveYaml', yaml: yamlDraft }).then(function (data) {
          dirtyRef.current = false;
          yamlDirtyRef.current = false;
          applyState(data, true);
          markSaved();
          showToast('YAML 已保存并热生效', 'ok');
        }).catch(function (e) {
          setError(String(e && e.message ? e.message : e));
          showToast('保存失败', 'err');
        }).then(function () { setSaving(false); });
      }

      function reloadConfig() {
        if (saving) return;
        if ((dirty || yamlDirty) && typeof window !== 'undefined' && typeof window.confirm === 'function') {
          if (!window.confirm('重新加载配置会丢弃未保存的更改，继续吗？')) return;
        }
        setSaving(true);
        setError('');
        apiPost({ action: 'reload' }).then(function (data) {
          dirtyRef.current = false;
          yamlDirtyRef.current = false;
          applyState(data, true);
          setError(data.rawError ? ('配置加载错误：' + data.rawError) : '');
          showToast('已从磁盘重新加载', 'ok');
        }).catch(function (e) {
          setError(String(e && e.message ? e.message : e));
          showToast('重载失败', 'err');
        }).then(function () { setSaving(false); });
      }

      var status = state && state.status ? state.status : null;
      var tabIndex = 0;
      for (var ti = 0; ti < TABS.length; ti++) if (TABS[ti].id === tab) tabIndex = ti;

      var optionHints = buildOptionHints(state);
      var content = null;
      if (!state) {
        content = h('div', { className: 'pm-empty' },
          loading ? h('span', { className: 'pm-spinner', style: { margin: '0 auto 8px', display: 'block' } }) : null,
          h('div', { className: 'pm-empty-title' }, loading ? '正在读取提示词管理状态…' : '无法加载'),
          !loading && error ? h('div', { className: 'pm-hint' }, error) : null
        );
      } else if (draft) {
        if (tab === 'capture') content = h(CapturePanel, { captures: state.captures || [], activeId: activeCaptureId, onSelect: setActiveCaptureId, onDropSection: handleDropSection, onEditBlock: handleEditBlock, onShowRule: handleShowRule });
        else if (tab === 'sources') content = h(SourcesPanel, { draft: draft, policy: state.policy, hints: optionHints, flashId: flashId, onChange: function (i, next) { updateItem('sources', i, next); }, onRemove: function (i) { removeItem('sources', i); }, onAdd: addSource });
        else if (tab === 'blocks') content = h(BlocksPanel, { draft: draft, policy: state.policy, hints: optionHints, flashId: flashId, onChange: function (i, next) { updateItem('blocks', i, next); }, onRemove: function (i) { removeItem('blocks', i); }, onAdd: addBlock });
        else if (tab === 'rewriters') content = h(RewritersPanel, { draft: draft, policy: state.policy, hints: optionHints, flashId: flashId, onChange: function (i, next) { updateItem('rewriters', i, next); }, onRemove: function (i) { removeItem('rewriters', i); }, onAdd: addRewriter });
        else if (tab === 'config') content = h(YamlPanel, { state: state, draft: draft, yamlDraft: yamlDraft, yamlDirty: yamlDirty, saving: saving, justSaved: justSaved, onToggleEnabled: toggleEnabled, onYamlChange: onYamlChange, onSaveYaml: saveYaml, onReload: reloadConfig });
      }

      var showSaveBar = !!(draft && (dirty || yamlDirty));
      var barIsYaml = tab === 'config' && yamlDirty;
      var barSavingNow = saving;

      return h('div', { className: 'pm-root' },
        h('div', { className: 'pm-container' },
          h('div', { className: 'pm-hero' },
            h('div', { className: 'pm-hero-main' },
              h('div', { className: 'pm-logo' }, h(Icon, { name: 'layers', size: 20 })),
              h('div', null,
                h('div', { className: 'pm-title' }, '系统提示词管理'),
                h('div', { className: 'pm-subtitle' }, '捕获注入文本 · 追溯注入来源 · 按目标编排提示词')
              )
            ),
            h('div', { className: 'pm-hero-side' },
              draft ? h(Switch, { checked: draft.enabled !== false, label: '启用', onChange: toggleEnabled }) : null,
              status ? h('span', { className: 'pm-pill ' + (status.enabled ? 'on' : 'off') }, h('span', { className: 'pm-pill-dot' }), status.enabled ? '生效中' : '已停用') : null,
              status ? h('span', { className: 'pm-pill' }, 'rev ' + status.revision) : null,
              state && state.plugin ? h('span', { className: 'pm-pill' }, 'v' + state.plugin.version) : null,
              h('button', { type: 'button', className: 'pm-btn icon', title: '刷新状态', 'aria-label': '刷新状态', onClick: function () { refresh(true); }, disabled: loading },
                loading ? h('span', { className: 'pm-spinner' }) : h(Icon, { name: 'refresh', size: 15 })
              )
            )
          ),
          error ? h(Banner, { tone: 'err', text: error, onClose: function () { setError(''); } }) : null,
          status && status.rowEnabled === false ? h(Banner, { tone: 'warn', text: '插件行在 profile cordis.patch.yml 中被禁用，当前页面更改不会生效；启用插件行后重启内核即可。' }) : null,
          status && status.configError && !error ? h(Banner, { tone: 'warn', text: '配置加载错误（保留上次有效配置）：' + status.configError }) : null,
          status && status.warnings && status.warnings.length ? h(Banner, { tone: 'warn', text: status.warnings.join('；') }) : null,
          state ? h('div', { className: 'pm-tabs-wrap' },
            h('div', { className: 'pm-tabs', role: 'tablist' },
              h('div', { className: 'pm-tab-indicator', style: { transform: 'translateX(' + (tabIndex * 100) + '%)' } }),
              TABS.map(function (t) {
                var count = null;
                if (draft && t.id === 'sources') count = (draft.sources || []).length;
                else if (draft && t.id === 'blocks') count = (draft.blocks || []).length;
                else if (draft && t.id === 'rewriters') count = (draft.rewriters || []).length;
                else if (t.id === 'capture' && state) count = (state.captures || []).length;
                return h('button', { key: t.id, type: 'button', role: 'tab', 'aria-selected': tab === t.id, className: 'pm-tab' + (tab === t.id ? ' active' : ''), onClick: function () { setTab(t.id); } },
                  h(Icon, { name: t.icon, size: 13 }),
                  h('span', null, t.label),
                  count !== null ? h('span', { className: 'pm-tab-count' }, String(count)) : null
                );
              })
            )
          ) : null,
          content ? h('div', { className: 'pm-panel', key: tab }, content) : null,
          showSaveBar ? h('div', { className: 'pm-savebar' },
            h('div', { className: 'pm-savebar-text' },
              h('span', { className: 'pm-savebar-dot' }),
              barIsYaml ? ((dirty ? '表单与 YAML 都有未保存的更改；保存 YAML 会覆盖表单草稿' : 'YAML 有未保存的更改')) : ((yamlDirty ? '表单与 YAML 都有未保存的更改；保存表单会覆盖 YAML 草稿' : '表单有未保存的更改'))
            ),
            h('div', { className: 'pm-actions-row' },
              h('button', { type: 'button', className: 'pm-btn', onClick: discardDrafts, disabled: saving }, '放弃'),
              h('button', { type: 'button', className: 'pm-btn primary', onClick: barIsYaml ? saveYaml : saveDraft, disabled: saving },
                saving ? h('span', { className: 'pm-spinner' }) : (justSaved ? h(Icon, { name: 'check', size: 14 }) : h(Icon, { name: 'save', size: 14 })),
                saving ? '保存中…' : (justSaved ? '已保存' : (barIsYaml ? '保存 YAML' : '保存更改'))
              )
            )
          ) : null,
          h('div', { className: 'pm-footer-note' }, '捕获来自最近一次系统提示词装配；保存后立即对后续装配生效。')
        ),
        toast ? h('div', { className: 'pm-toast ' + (toast.tone || 'ok'), role: 'status' },
          h('span', { className: 'pm-toast-icon' }, h(Icon, { name: toast.tone === 'err' ? 'alert' : 'check', size: 15 })),
          h('span', null, toast.message)
        ) : null
      );
    }

    function applySettings(ctx) {
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({ name: 'settings.section', id: 'prompt-manager', order: 13, label: function () { return '提示词管理'; } }, PromptManagerView);
      });
      ctx.slots.inject('settings.section.icon', function () {
        return ctx.slots.register({ name: 'settings.section.icon', id: 'prompt-manager' }, PromptManagerIcon);
      });
    }

    return { inject: ['slots'], apply: applySettings };
  }
});
