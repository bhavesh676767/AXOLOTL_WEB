// In-memory diagnostics only. Query labels are static feature names; IDs,
// responses, tokens, and payment details are never recorded.
export function installPerformanceDiagnostics(queryClient) {
  if (!import.meta.env.DEV || typeof window === 'undefined') return;
  const features = new Map();
  const started = new Map();
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return;
    const query = event.query;
    const label = String(query.queryKey[0] || 'other');
    const record = features.get(label) || { requests: 0, errors: 0, lastMs: 0 };
    if (event.action.type === 'fetch') {
      record.requests++;
      started.set(query.queryHash, performance.now());
    } else if (event.action.type === 'success' || event.action.type === 'error') {
      if (event.action.type === 'error') record.errors++;
      if (started.has(query.queryHash)) record.lastMs = Math.round(performance.now() - started.get(query.queryHash));
      started.delete(query.queryHash);
    }
    features.set(label, record);
  });
  window.__axolotlPerformance = {
    snapshot: () => Object.fromEntries([...features].map(([label, values]) => [label, { ...values }])),
    reset: () => features.clear(),
    stop: () => { unsubscribe(); delete window.__axolotlPerformance; },
  };
}
