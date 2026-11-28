// Settle policy and in-page quiet window. Replaces the double full-length networkidle wait.
// One navigation, then a short mutation-quiet window with a hard cap, then at most one retry
// with a different wait strategy.

export const ENGINE_BUDGET_MS = { chromium: 45000, firefox: 60000, webkit: 45000 };

export function engineOf(name) {
  const n = String(name || 'chromium').toLowerCase();
  if (n.startsWith('firefox')) return 'firefox';
  if (n.startsWith('webkit') || n.startsWith('safari')) return 'webkit';
  return 'chromium';
}

/**
 * Timeouts for one open(). `explicitMs` is the user's --timeout (wins).
 * Otherwise each engine has its own budget. The retry uses the same budget once, not a second full wait stacked on success.
 */
export function settlePlan({ engine = 'chromium', explicitMs = null, settleCapMs = 4000, quietMs = 200 } = {}) {
  const key = engineOf(engine);
  const budget = explicitMs && explicitMs > 0 ? explicitMs : ENGINE_BUDGET_MS[key];
  return {
    engine: key,
    gotoTimeout: budget,
    firstWait: 'domcontentloaded',
    retryWait: 'load',
    settleCapMs,
    quietMs,
    networkQuietMs: Math.min(1500, settleCapMs),
  };
}

/** Wait until DOM mutations are quiet, or until the cap. Does not start a second navigation. */
export async function waitForSettle(page, { quietMs = 200, capMs = 4000 } = {}) {
  const t0 = Date.now();
  const result = await page.evaluate(
    ({ quietMs, capMs }) =>
      new Promise((resolve) => {
        let last = performance.now();
        const obs = new MutationObserver(() => {
          last = performance.now();
        });
        obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
        const start = performance.now();
        const tick = () => {
          const now = performance.now();
          const quiet = now - last >= quietMs;
          const capped = now - start >= capMs;
          if (quiet || capped) {
            obs.disconnect();
            resolve({ quiet, capped: capped && !quiet, elapsed: Math.round(now - start) });
          } else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { quietMs, capMs },
  );
  return { ...result, ms: Date.now() - t0 };
}
