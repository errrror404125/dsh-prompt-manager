// Shared helpers for the test suite. Not a test file itself (the runner globs
// test/*.test.mjs), so it may export plain functions.

/**
 * dsh-system-prompt declares `static inject = ["sessionProjections"]`, so the
 * real service never initializes inside a bare Cordis context. Tests that only
 * exercise `systemPrompt.assemble()` register this in-memory stand-in first.
 * The stub covers the surface the service touches while assembling without a
 * Session: `register()` resolves to an admission that reports empty state.
 */
export function sessionProjectionsStub() {
  return {
    name: 'session-projections-stub',
    apply(ctx) {
      ctx.provide('sessionProjections', {
        async register() {
          return {
            stateOf() {
              return { sections: [], complete: false, needsRebuild: false };
            },
          };
        },
      });
    },
  };
}

/**
 * Mirror of the harness' lossless-JSON rule (dsh-util-values walkJsonValue):
 * `undefined`, functions, symbols, bigints, non-finite numbers, `-0`, cyclic
 * references and non-plain prototypes are all rejected. The session store
 * throws `... carries non-JSON-serializable data` for any of them, which fails
 * the whole turn, so plugin output must stay inside this subset.
 */
export function isJsonLossless(value) {
  const ancestors = new Set();
  const walk = function (current) {
    if (current === null) return true;
    const type = typeof current;
    if (type === 'boolean' || type === 'string') return true;
    if (type === 'number') return Number.isFinite(current) && !Object.is(current, -0);
    if (type !== 'object') return false;
    if (ancestors.has(current)) return false;
    ancestors.add(current);
    try {
      if (Array.isArray(current)) {
        if (Object.getPrototypeOf(current) !== Array.prototype) return false;
        if (Reflect.ownKeys(current).length !== current.length + 1) return false;
        return current.every(walk);
      }
      const proto = Object.getPrototypeOf(current);
      if (proto !== Object.prototype && proto !== null) return false;
      return Reflect.ownKeys(current).every(function (key) {
        return typeof key === 'string' && walk(current[key]);
      });
    } finally {
      ancestors.delete(current);
    }
  };
  return walk(value);
}
