// The optional progress callback observes persisted work, never the agent input.
export async function drain(controller, notify = () => {}) {
  for (;;) {
    const job = controller.dispatchNext({
      recoverStaleAfterMs: 2500,
      workerId: 'reviewer-' + process.pid,
    });
    let fired = false;
    const tick = setInterval(async () => {
      try {
        const active = await controller.store.list('running');
        if (!fired && active.length) {
          fired = true;
          notify(active[0].metadata.id.slice(0, 10));
        }
      } catch {
        /* Observability must never interfere with the worker. */
      }
    }, 80);
    try {
      if (!(await job)) break;
    } finally {
      clearInterval(tick);
    }
  }
}
